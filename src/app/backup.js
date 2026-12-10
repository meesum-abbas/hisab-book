// Save everything to Excel (and share it), or bring in accounts from an Excel file.
import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData } from '../lib/store';
import { pickExcelFile, readSheets, shareExcel } from '../lib/excel';
import { money, showDate, toYMD } from '../lib/format';
import { BigButton, C, Card } from '../components/ui';

export default function Backup() {
  const { data, importLedgers, markExported } = useData();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState('');
  const [found, setFound] = useState(null); // { fileName, ledgers }
  const [chosen, setChosen] = useState({});
  const [open, setOpen] = useState({}); // sheets whose accounts are shown
  const [file, setFile] = useState(null); // picked workbook, before its sheets are read
  const [sheetSel, setSheetSel] = useState({}); // sheets ticked on the "Which sheets?" screen

  const exportAll = async () => {
    setBusy('Making Excel file…');
    try {
      await shareExcel(data.ledgers, data.entries, 'Hisaab Book');
      markExported();
    } catch (e) {
      Alert.alert('Could not make Excel file', String(e.message || e));
    } finally {
      setBusy('');
    }
  };

  // Reads the chosen sheets and shows the accounts found on them.
  const readChosen = async (f, names) => {
    try {
      const res = await readSheets(f, names, setBusy);
      if (!res.ledgers.length) {
        Alert.alert(
          'Nothing found',
          names.length === 1
            ? `No accounts were found on the sheet "${names[0]}". A sheet needs columns like DATE, PARTICULARS, INCOME and EXPENSES (or CREDIT and DEBIT).`
            : 'No accounts were found on these sheets. A sheet needs columns like DATE, PARTICULARS, INCOME and EXPENSES (or CREDIT and DEBIT).'
        );
        return;
      }
      const sel = {};
      res.ledgers.forEach((l, i) => (sel[i] = true));
      setChosen(sel);
      const withData = new Set(res.ledgers.map((l) => l.sheet));
      setOpen(withData.size === 1 ? { [[...withData][0]]: true } : {});
      setFound(res);
    } catch (e) {
      Alert.alert('Could not read file', String(e.message || e));
    } finally {
      setBusy('');
    }
  };

  const openFile = async () => {
    setBusy('Opening file…');
    let f;
    try {
      f = await pickExcelFile();
    } catch (e) {
      setBusy('');
      Alert.alert('Could not open file', String(e.message || e));
      return;
    }
    if (!f) {
      setBusy('');
      return;
    }
    // A file saved from this app, or with one sheet: read it straight away.
    // A big workbook: first ask which sheets he wants (reading all of them is slow).
    if (f.ownExport || f.sheetNames.length === 1) {
      setFile(f);
      await readChosen(f, f.sheetNames);
      return;
    }
    setBusy('');
    setSheetSel({});
    setFile(f);
  };

  const doImport = (replaceAll) => {
    const picked = found.ledgers.filter((l, i) => chosen[i]);
    if (!picked.length) {
      Alert.alert('Nothing selected', 'Tick at least one account to bring in.');
      return;
    }
    const run = () => {
      importLedgers(picked, replaceAll);
      const n = picked.reduce((t, l) => t + l.entries.length, 0);
      setFound(null);
      setFile(null);
      Alert.alert('Done ✓', `${picked.length} accounts with ${n} entries were added.`, [
        { text: 'OK', onPress: () => router.dismissTo('/') },
      ]);
    };
    if (replaceAll && data.ledgers.length) {
      Alert.alert(
        'Replace everything?',
        `All ${data.ledgers.length} accounts now on this phone will be removed and replaced with the ones from the file. This cannot be undone.`,
        [
          { text: 'No', style: 'cancel' },
          { text: 'Yes, replace', style: 'destructive', onPress: run },
        ]
      );
    } else run();
  };

  if (busy) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={C.primary} />
        <Text style={{ fontSize: 18, marginTop: 14, color: C.muted, textAlign: 'center', paddingHorizontal: 24, lineHeight: 26 }}>
          {busy}
        </Text>
      </View>
    );
  }

  if (found) {
    const sheets = (found.sheetNames || []).filter(Boolean);
    const withData = [...new Set(found.ledgers.map((l) => l.sheet))];
    const empty = sheets.filter((n) => !withData.includes(n));
    const count = Object.values(chosen).filter(Boolean).length;
    const idxOf = (sheet) => found.ledgers.map((l, i) => (l.sheet === sheet ? i : -1)).filter((i) => i >= 0);
    const setSheet = (sheet, on) => {
      const sel = { ...chosen };
      idxOf(sheet).forEach((i) => (sel[i] = on));
      setChosen(sel);
    };
    return (
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 30 }}>
          <Text style={s.h1}>
            {withData.length > 1 ? `${withData.length} sheets have accounts` : `Found ${found.ledgers.length} accounts`}
          </Text>
          <Text style={s.p}>
            {withData.length > 1
              ? `in "${found.fileName}". Tick the sheets you want. Tap "Show" to choose single accounts.`
              : `in "${found.fileName}". Tick the ones you want to bring in.`}
          </Text>
          {withData.length > 1 && (
            <View style={{ flexDirection: 'row', gap: 10, marginVertical: 10 }}>
              <BigButton small outline title="Tick all" style={{ flex: 1 }} onPress={() => {
                const sel = {};
                found.ledgers.forEach((l, i) => (sel[i] = true));
                setChosen(sel);
              }} />
              <BigButton small outline color={C.muted} title="Untick all" style={{ flex: 1 }} onPress={() => setChosen({})} />
            </View>
          )}
          {withData.map((sheet) => {
            const idx = idxOf(sheet);
            const on = idx.filter((i) => chosen[i]).length;
            const all = on === idx.length;
            const entries = idx.reduce((t, i) => t + found.ledgers[i].entries.length, 0);
            const isOpen = !!open[sheet] || withData.length === 1;
            return (
              <View key={sheet} style={{ marginTop: 8 }}>
                {withData.length > 1 && (
                  <View style={[s.pick, on > 0 && { borderColor: C.primary, backgroundColor: C.primaryLight }]}>
                    <Pressable onPress={() => setSheet(sheet, !all)} style={s.sheetTap}>
                      <View style={[s.box, all && s.boxOn, on > 0 && !all && s.boxSome]}>
                        {all ? <Text style={s.tick}>✓</Text> : on > 0 ? <Text style={s.tick}>–</Text> : null}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={s.pickName}>{sheet}</Text>
                        <Text style={s.pickMeta}>
                          {idx.length === 1 ? '1 account' : `${idx.length} accounts`} · {entries} entries
                          {on > 0 && !all ? ` · ${on} ticked` : ''}
                        </Text>
                      </View>
                    </Pressable>
                    <Pressable onPress={() => setOpen({ ...open, [sheet]: !isOpen })} hitSlop={8} style={s.show}>
                      <Text style={s.showText}>{isOpen ? 'Hide' : 'Show'}</Text>
                    </Pressable>
                  </View>
                )}
                {isOpen &&
                  idx.map((i) => {
                    const l = found.ledgers[i];
                    const bal = l.entries.reduce((t, e) => t + e.income - e.expense, 0);
                    const lon = !!chosen[i];
                    return (
                      <Pressable
                        key={i}
                        onPress={() => setChosen({ ...chosen, [i]: !lon })}
                        style={[s.pick, withData.length > 1 && { marginLeft: 22 }, lon && { borderColor: C.primary, backgroundColor: C.primaryLight }]}
                      >
                        <View style={[s.box, lon && s.boxOn]}>{lon ? <Text style={s.tick}>✓</Text> : null}</View>
                        <View style={{ flex: 1 }}>
                          <Text style={s.pickName}>{l.name}</Text>
                          <Text style={s.pickMeta}>
                            {l.entries.length} entries · Balance {money(bal)}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
              </View>
            );
          })}
          {empty.length > 0 && (
            <View style={s.emptyBox}>
              <Text style={s.emptyHead}>Not read ({empty.length} {empty.length === 1 ? 'sheet' : 'sheets'})</Text>
              <Text style={s.emptyText}>
                These sheets are not money in/out records (lists, notes, prize bonds, leave records), so they are left
                out: {empty.join(', ')}.
              </Text>
            </View>
          )}
        </ScrollView>
        <View style={[s.bottom, { paddingBottom: insets.bottom + 12 }]}>
          <BigButton
            title={count ? `Add ${count} ${count === 1 ? 'account' : 'accounts'}` : 'Tick what you want first'}
            onPress={() => doImport(false)}
            disabled={!count}
          />
          {data.ledgers.length > 0 && (
            <BigButton
              small
              outline
              color={C.expense}
              title="Replace all my data with these"
              onPress={() => doImport(true)}
              disabled={!count}
            />
          )}
          {file && file.sheetNames.length > 1 && !file.ownExport ? (
            <BigButton small outline color={C.muted} title="‹ Choose other sheets" onPress={() => setFound(null)} />
          ) : null}
          <BigButton
            small
            outline
            color={C.muted}
            title="Cancel"
            onPress={() => {
              setFound(null);
              setFile(null);
            }}
          />
        </View>
      </View>
    );
  }

  if (file) {
    const names = file.sheetNames;
    const picked = names.filter((n) => sheetSel[n]);
    return (
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 30 }}>
          <Text style={s.h1}>Which sheets?</Text>
          <Text style={s.p}>
            “{file.fileName}” has {names.length} sheets. Tick only the ones you want to bring in — fewer sheets is
            faster.
          </Text>
          <View style={{ marginTop: 10 }}>
            {names.map((n) => {
              const on = !!sheetSel[n];
              return (
                <Pressable
                  key={n}
                  onPress={() => setSheetSel({ ...sheetSel, [n]: !on })}
                  style={[s.pick, on && { borderColor: C.primary, backgroundColor: C.primaryLight }]}
                >
                  <View style={[s.box, on && s.boxOn]}>{on ? <Text style={s.tick}>✓</Text> : null}</View>
                  <Text style={[s.pickName, { flex: 1 }]}>{n}</Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
        <View style={[s.bottom, { paddingBottom: insets.bottom + 12 }]}>
          <BigButton
            title={
              picked.length
                ? `Read ${picked.length} ${picked.length === 1 ? 'sheet' : 'sheets'}`
                : 'Tick the sheets you want'
            }
            disabled={!picked.length}
            onPress={() => {
              setBusy('Opening…');
              setTimeout(() => readChosen(file, picked), 50);
            }}
          />
          <BigButton small outline color={C.muted} title="Cancel" onPress={() => setFile(null)} />
        </View>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 + insets.bottom }}>
      <Card>
        <Text style={s.h1}>Save to Excel</Text>
        <Text style={s.p}>
          Makes one Excel file with every account on its own sheet. Then you can send it on WhatsApp
          (to yourself or family), or save it to Google Drive.
        </Text>
        <Text style={[s.p, { fontWeight: '700' }]}>
          {data.lastExportAt
            ? `Last saved: ${showDate(toYMD(new Date(data.lastExportAt)))}`
            : 'Not saved yet.'}
        </Text>
        <BigButton title="Save & send Excel file" onPress={exportAll} disabled={!data.ledgers.length} style={{ marginTop: 12 }} />
      </Card>

      <Card style={{ marginTop: 16 }}>
        <Text style={s.h1}>Open Excel file</Text>
        <Text style={s.p}>
          Bring in accounts from an Excel file, for example your old sheet or a file you saved from this app.
          You choose which accounts to add.
        </Text>
        <BigButton title="Choose Excel file" outline onPress={openFile} style={{ marginTop: 12 }} />
      </Card>

      <Card style={{ marginTop: 16 }} onPress={() => router.push('/trash')}>
        <Text style={s.h1}>Recently deleted ({(data.trash || []).length})</Text>
        <Text style={s.p}>Deleted something by mistake? Tap here to bring it back.</Text>
      </Card>

      <Text style={s.foot}>
        Your data is kept on this phone and nobody else can see it. Android also backs it up to your Google
        account by itself (when “Backup by Google” is on in phone Settings). For extra safety, send the Excel
        file to yourself on WhatsApp every week.
      </Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  h1: { fontSize: 22, fontWeight: '800', color: C.primary },
  p: { fontSize: 17, color: C.text, marginTop: 6, lineHeight: 24 },
  foot: { fontSize: 16, color: C.muted, marginTop: 20, lineHeight: 23 },
  sheet: { fontSize: 16, fontWeight: '800', color: C.muted, marginTop: 14, marginBottom: 6 },
  pick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: C.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
  },
  box: {
    width: 30,
    height: 30,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  boxOn: { backgroundColor: C.primary, borderColor: C.primary },
  boxSome: { backgroundColor: C.primary, borderColor: C.primary, opacity: 0.55 },
  tick: { color: '#fff', fontSize: 18, fontWeight: '900' },
  show: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1.5, borderColor: C.primary },
  showText: { fontSize: 16, fontWeight: '800', color: C.primary },
  emptyBox: { marginTop: 18, padding: 14, borderRadius: 12, backgroundColor: '#ECEFEC' },
  emptyHead: { fontSize: 16, fontWeight: '800', color: C.muted },
  emptyText: { fontSize: 15, color: C.muted, marginTop: 4, lineHeight: 21 },
  pickName: { fontSize: 18, fontWeight: '700', color: C.text },
  pickMeta: { fontSize: 15, color: C.muted, marginTop: 2 },
  bottom: {
    padding: 14,
    gap: 10,
    backgroundColor: C.bg,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
});
