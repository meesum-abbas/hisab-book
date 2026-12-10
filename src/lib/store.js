// All data lives in one JSON file inside the app's private storage on the phone.
// Nothing is sent to any server. Protection against losing it:
//  - Android's own Google backup copies this file (allowBackup in app.json).
//  - Deleted accounts/entries go to "Recently deleted" for TRASH_DAYS days.
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { newId, todayYMD } from './format';

export { compareEntries, ledgerStats } from './ledger';

const FILE_NAME = 'hisaab-data.json';
const EMPTY = {
  version: 1,
  ledgers: [],
  entries: [],
  nextSeq: 1,
  lastExportAt: null,
  trash: [], // [{ id, kind: 'entry' | 'ledger' | 'replaced', deletedAt, ledgers, entries }]
};
export const TRASH_DAYS = 60;

// The spare copy lives in the cache folder so Google backup (25 MB limit) only
// carries one copy of the data.
const prevFile = () => new File(Paths.cache, FILE_NAME + '.prev');

// A whole replaced data set is big, so it is kept for less time.
const REPLACED_DAYS = 14;

function cleanTrash(d) {
  const day = 86400000;
  const trash = (d.trash || []).filter(
    (t) => Date.now() - t.deletedAt < (t.kind === 'replaced' ? REPLACED_DAYS : TRASH_DAYS) * day
  );
  return trash.length === (d.trash || []).length ? d : { ...d, trash };
}

const isWeb = Platform.OS === 'web';

async function loadData() {
  if (isWeb) {
    try {
      return { ...EMPTY, ...JSON.parse(globalThis.localStorage?.getItem(FILE_NAME) || '{}') };
    } catch {
      return { ...EMPTY };
    }
  }
  try {
    const f = new File(Paths.document, FILE_NAME);
    if (!f.exists) return { ...EMPTY };
    const parsed = JSON.parse(await f.text());
    return cleanTrash({ ...EMPTY, ...parsed });
  } catch {
    // If the main file is damaged, fall back to the previous copy.
    for (const prev of [prevFile(), new File(Paths.document, FILE_NAME + '.prev')]) {
      try {
        if (prev.exists) return cleanTrash({ ...EMPTY, ...JSON.parse(await prev.text()) });
      } catch {}
    }
    return { ...EMPTY };
  }
}

let writeChain = Promise.resolve();
function saveData(data) {
  const text = JSON.stringify(data);
  if (isWeb) {
    try {
      globalThis.localStorage?.setItem(FILE_NAME, text);
    } catch {}
    return Promise.resolve();
  }
  writeChain = writeChain
    .then(async () => {
      const main = new File(Paths.document, FILE_NAME);
      const prev = prevFile();
      if (main.exists) {
        if (prev.exists) prev.delete();
        await main.copy(prev);
      }
      const old = new File(Paths.document, FILE_NAME + '.prev'); // older app versions kept it here
      if (old.exists) old.delete();
      await new File(Paths.document, FILE_NAME).write(text);
    })
    .catch((e) => console.warn('Save failed', e));
  return writeChain;
}

const Ctx = createContext(null);

export function DataProvider({ children }) {
  const [data, setData] = useState(null);
  const loaded = useRef(false);
  useEffect(() => {
    loadData().then((d) => {
      loaded.current = true;
      setData(d);
    });
  }, []);

  useEffect(() => {
    if (data && loaded.current) saveData(data);
  }, [data]);

  const api = useMemo(() => {
    // Every change by the user goes through here and is saved at once.
    const update = (fn) => setData((d) => fn(d));
    const toTrash = (d, item) => ({ ...d, trash: [{ id: newId(), deletedAt: Date.now(), ...item }, ...(d.trash || [])] });
    return {
      data,
      addLedger(fields) {
        const id = newId();
        update((d) => ({
          ...d,
          ledgers: [...d.ledgers, { id, name: '', phone: '', note: '', createdAt: Date.now(), ...fields }],
        }));
        return id;
      },
      updateLedger(id, fields) {
        update((d) => ({ ...d, ledgers: d.ledgers.map((l) => (l.id === id ? { ...l, ...fields } : l)) }));
      },
      deleteLedger(id) {
        update((d) => {
          const ledger = d.ledgers.find((l) => l.id === id);
          if (!ledger) return d;
          return toTrash(
            {
              ...d,
              ledgers: d.ledgers.filter((l) => l.id !== id),
              entries: d.entries.filter((e) => e.ledgerId !== id),
            },
            { kind: 'ledger', ledgers: [ledger], entries: d.entries.filter((e) => e.ledgerId === id) }
          );
        });
      },
      addEntry(fields) {
        update((d) => ({
          ...d,
          nextSeq: d.nextSeq + 1,
          entries: [
            ...d.entries,
            {
              id: newId(),
              seq: d.nextSeq,
              date: todayYMD(),
              particulars: '',
              billNo: '',
              note: '',
              income: 0,
              expense: 0,
              createdAt: Date.now(),
              ...fields,
            },
          ],
        }));
      },
      updateEntry(id, fields) {
        update((d) => ({ ...d, entries: d.entries.map((e) => (e.id === id ? { ...e, ...fields } : e)) }));
      },
      deleteEntry(id) {
        update((d) => {
          const entry = d.entries.find((e) => e.id === id);
          if (!entry) return d;
          const ledger = d.ledgers.find((l) => l.id === entry.ledgerId);
          return toTrash(
            { ...d, entries: d.entries.filter((e) => e.id !== id) },
            { kind: 'entry', ledgers: ledger ? [ledger] : [], entries: [entry] }
          );
        });
      },
      // Puts a deleted item back. An entry whose account is gone brings the account back too.
      restoreFromTrash(trashId) {
        update((d) => {
          const item = (d.trash || []).find((t) => t.id === trashId);
          if (!item) return d;
          const trash = d.trash.filter((t) => t.id !== trashId);
          const ledgers = [...d.ledgers];
          const names = new Set(ledgers.map((l) => l.name.toLowerCase()));
          for (const l of item.ledgers) {
            if (ledgers.some((x) => x.id === l.id)) continue;
            let name = l.name;
            if (names.has(name.toLowerCase())) {
              let n = 2;
              while (names.has(`${l.name} (${n})`.toLowerCase())) n++;
              name = `${l.name} (${n})`;
            }
            names.add(name.toLowerCase());
            ledgers.push({ ...l, name });
          }
          const have = new Set(d.entries.map((e) => e.id));
          const entries = [...d.entries, ...item.entries.filter((e) => !have.has(e.id))];
          return { ...d, ledgers, entries, trash };
        });
      },
      // ledgers: [{ name, phone, note, entries: [{date, particulars, billNo, income, expense, note}] }]
      importLedgers(imported, replaceAll) {
        update((d) => {
          // "Replace all" keeps the old data in Recently deleted, so it can be brought back.
          const base = replaceAll
            ? toTrash(
                {
                  ...d,
                  ledgers: [],
                  entries: [],
                },
                { kind: 'replaced', ledgers: d.ledgers, entries: d.entries }
              )
            : d;
          const names = new Set(base.ledgers.map((l) => l.name.toLowerCase()));
          let seq = base.nextSeq;
          const ledgers = [...base.ledgers];
          const entries = [...base.entries];
          for (const imp of imported) {
            let name = imp.name || 'Imported';
            if (names.has(name.toLowerCase())) {
              let n = 2;
              while (names.has(`${name} (${n})`.toLowerCase())) n++;
              name = `${name} (${n})`;
            }
            names.add(name.toLowerCase());
            const id = newId();
            ledgers.push({ id, name, phone: imp.phone || '', note: imp.note || '', createdAt: Date.now() });
            for (const e of imp.entries) {
              entries.push({
                id: newId(),
                seq: seq++,
                ledgerId: id,
                date: e.date || '',
                particulars: e.particulars || '',
                billNo: e.billNo || '',
                note: e.note || '',
                income: e.income || 0,
                expense: e.expense || 0,
                createdAt: Date.now(),
              });
            }
          }
          return { ...base, ledgers, entries, nextSeq: seq };
        });
      },
      markExported() {
        update((d) => ({ ...d, lastExportAt: Date.now() }));
      },
    };
  }, [data]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useData() {
  return useContext(Ctx);
}
