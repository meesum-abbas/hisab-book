// Reads ledgers out of an Excel workbook (SheetJS workbook object).
//
// A "ledger" is a block of rows like the ones in the family's sheet:
//   TITLE (e.g. "LEDGER MUMTAZ BAJI AMOUNT LOOKAFTER BY ZAFAR")
//   DATE | PARTICULARS | BILL NO. | INCOME | EXPENSES | BALANCE
//   ...rows...
// Several blocks can sit one under another or side by side on one sheet.
// Blocks with a title but no header row (the tenant lists) are read as
// DATE | PARTICULARS | INCOME | EXPENSE-or-NOTE.
import * as XLSX from 'xlsx';
import { compareEntries, ledgerStats } from './ledger.js';

export const EXPORT_MARK = 'hisaab-book-export';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const norm = (v) => String(v ?? '').trim().toUpperCase().replace(/\s+/g, ' ');

function headerRole(text) {
  const t = norm(text).replace(/[.:]/g, '');
  if (!t) return null;
  if (t === 'DATE' || t === 'DATED') return 'date';
  if (
    t.startsWith('PARTICULAR') ||
    t.startsWith('DESCRIP') ||
    t.startsWith('DISCRIP') ||
    t.startsWith('DISCREP') ||
    t === 'DETAILS' ||
    t === 'NAME' ||
    t === 'ITEM'
  )
    return 'particulars';
  if (t.startsWith('BILL') || t === 'VOUCHER' || t === 'REF') return 'billNo';
  if (t.startsWith('INCOME') || t === 'CREDIT' || t === 'RECEIVED' || t === 'CASH IN' || t === 'MONEY IN')
    return 'income';
  if (t.startsWith('EXPENSE') || t === 'DEBIT' || t === 'PAID' || t === 'CASH OUT' || t === 'MONEY OUT')
    return 'expense';
  if (t.startsWith('BALANCE')) return 'balance';
  if (t.startsWith('NOTE') || t.startsWith('REMARK')) return 'note';
  return 'other';
}

function titleCase(s) {
  const clean = String(s).replace(/\s+/g, ' ').trim();
  if (clean !== clean.toUpperCase()) return clean; // already mixed case, keep it
  return clean.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (m, p, c) => p + c.toUpperCase());
}

const MONTH_WORDS =
  /\b(JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER|JAN|FEB|MAR|APR|JUN|JUL|AUG|SEPT?|OCT|NOV|DEC)\b/g;
// Title with months, years and numbers taken out, to spot a monthly series.
function seriesKey(title) {
  return norm(title).replace(MONTH_WORDS, ' ').replace(/[0-9]+/g, ' ').replace(/[^A-Z]+/g, ' ').trim();
}

const isPhone = (s) => /\d{4}[- ]?\d{7}/.test(String(s));

// Returns { y, m, d } from a cell, plus whether day/month might have been swapped by Excel.
function readDate(cell, trusted) {
  if (!cell || cell.v == null || cell.v === '') return null;
  if (cell.t === 'n' && cell.v > 1000 && cell.v < 100000) {
    const dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(cell.v) * 86400000);
    const p = { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
    const ambiguous = !trusted && p.d <= 12 && p.d !== p.m;
    return { y: p.y, m: p.m, d: p.d, ambiguous };
  }
  if (cell.t === 'd' && cell.v instanceof Date) {
    const dt = cell.v;
    return { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate(), ambiguous: false };
  }
  const s = String(cell.v).trim();
  let m = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})$/); // dd/mm/yyyy (how the family types it)
  if (m) {
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    const d = Number(m[1]);
    const mo = Number(m[2]);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return { y, m: mo, d, ambiguous: false };
  }
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return { y: +m[1], m: +m[2], d: +m[3], ambiguous: false };
  return null;
}

const pad = (n) => String(n).padStart(2, '0');
const ymd = (o) => `${o.y}-${pad(o.m)}-${pad(o.d)}`;
const dayNum = (o) => Date.UTC(o.y, o.m - 1, o.d) / 86400000;

// When Excel read "05/09/2012" as May 9 instead of 5 Sept, pick the reading
// that sits closest to the surrounding rows' dates.
function resolveDates(rows) {
  const out = new Array(rows.length).fill(null);
  rows.forEach((r, i) => {
    if (r && !r.ambiguous) out[i] = r;
  });
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r || !r.ambiguous) continue;
    let prev = null;
    let next = null;
    for (let j = i - 1; j >= 0 && !prev; j--) if (out[j]) prev = out[j];
    for (let j = i + 1; j < rows.length && !next; j++) if (rows[j] && !rows[j].ambiguous) next = rows[j];
    const asIs = { y: r.y, m: r.m, d: r.d };
    const swapped = { y: r.y, m: r.d, d: r.m };
    const fits = (c) =>
      (!prev || dayNum(c) >= dayNum(prev)) && (!next || dayNum(c) <= dayNum(next));
    const ref = prev || next;
    if (fits(asIs) !== fits(swapped)) out[i] = fits(asIs) ? asIs : swapped;
    else if (!ref) out[i] = asIs;
    else out[i] = Math.abs(dayNum(swapped) - dayNum(ref)) < Math.abs(dayNum(asIs) - dayNum(ref)) ? swapped : asIs;
  }
  // Rows without a date take the date of the row above (or below, for the first rows).
  let last = null;
  for (let i = 0; i < out.length; i++) {
    if (out[i]) last = out[i];
    else if (last) out[i] = last;
  }
  let next = null;
  for (let i = out.length - 1; i >= 0; i--) {
    if (out[i]) next = out[i];
    else if (next) out[i] = next;
  }
  return out.map((o) => (o ? ymd(o) : ''));
}

function numberOf(cell) {
  if (!cell) return { value: 0, text: '' };
  if (cell.f && /SUM\s*\(/i.test(cell.f)) return { value: 0, text: '', isTotal: true };
  if (cell.t === 'n') {
    return { value: Number(cell.v) || 0, text: '' };
  }
  const s = String(cell.v ?? '').trim();
  if (!s) return { value: 0, text: '' };
  const n = Number(s.replace(/,/g, ''));
  if (isFinite(n)) return { value: n, text: '' };
  return { value: 0, text: s };
}

function parseSheet(ws, sheetName, trusted) {
  if (!ws || !ws['!ref']) return [];
  const range = XLSX.utils.decode_range(ws['!ref']);
  const get = (r, c) => ws[XLSX.utils.encode_cell({ r, c })];
  const text = (r, c) => {
    const cell = get(r, c);
    return cell && cell.t === 's' ? String(cell.v).trim() : '';
  };

  const blocks = [];

  // 1) Blocks with a header row: a run of header words that has money columns
  //    (CREDIT/DEBIT, INCOME/EXPENSES) plus DATE/PARTICULARS. When the DATE and
  //    PARTICULARS cells are blank (like the Monthly sheet), the two columns to
  //    the left of the money columns are used for them.
  for (let r = range.s.r; r <= range.e.r; r++) {
    let c = range.s.c;
    while (c <= range.e.c) {
      if (!text(r, c)) {
        c++;
        continue;
      }
      const start = c;
      const cols = {};
      while (c <= range.e.c && text(r, c)) {
        const role = headerRole(text(r, c));
        if (role && role !== 'other' && cols[role] == null) cols[role] = c;
        c++;
      }
      const end = c - 1;
      const money = cols.income != null || cols.expense != null;
      const bothMoney = cols.income != null && cols.expense != null;
      if (!money) continue;
      if (cols.particulars == null && cols.date == null && bothMoney) {
        const first = Math.min(cols.income, cols.expense);
        if (first - 2 >= range.s.c && first === start) {
          cols.particulars = first - 1;
          cols.date = first - 2;
        }
      }
      const ok = bothMoney ? cols.particulars != null || cols.date != null : cols.date != null && cols.particulars != null;
      if (!ok) continue;
      const used = Object.values(cols);
      blocks.push({ headerRow: r, firstRow: r + 1, c1: Math.min(start, ...used), c2: Math.max(end, ...used), cols });
    }
  }

  // Titles: merged cells holding text, or text just above a header.
  const merges = (ws['!merges'] || []).filter((m) => text(m.s.r, m.s.c));
  const titles = merges.map((m) => ({ r: m.s.r, c1: m.s.c, c2: m.e.c }));

  const overlaps = (a1, a2, b1, b2) => a1 <= b2 && b1 <= a2;

  const isLabel = (t) =>
    /[#:]\s*$/.test(t) ||
    /\bno\.?\s*$/i.test(t) ||
    /@/.test(t) ||
    (t.match(/\d/g) || []).length > Math.max(5, t.length * 0.4) ||
    readDate({ v: t, t: 's' }) ||
    isFinite(Number(t.replace(/,/g, ''))) ||
    t.length < 3;
  const rowHasOther = (r, c, c2) => {
    for (let k = c + 1; k <= c2 + 2; k++) if (get(r, k) && get(r, k).v != null && get(r, k).v !== '') return true;
    return false;
  };
  const rowHasNumber = (r, c1, c2) => {
    for (let c = c1; c <= c2; c++) {
      const cell = get(r, c);
      if (cell && cell.t === 'n') return true;
    }
    return false;
  };

  for (const b of blocks) {
    // Our own export puts "Phone:" / "Note:" lines between the title and the header.
    // Otherwise the title is the nearest merged text above the header, or failing
    // that the top line of text above it (the bank name on the bank sheets).
    let top = null;
    for (let r = b.headerRow - 1; r >= Math.max(range.s.r, b.headerRow - 10); r--) {
      if (readDate(get(r, b.c1), true) && rowHasNumber(r, b.c1, b.c2)) break; // reached the block above
      const t = text(r, b.c1);
      if (/^phone\s*:/i.test(t)) {
        b.phone = t.replace(/^phone\s*:/i, '').trim();
        continue;
      }
      if (/^note\s*:/i.test(t)) {
        b.note = t.replace(/^note\s*:/i, '').trim();
        continue;
      }
      const merged = merges.find((m) => m.s.r === r && overlaps(m.s.c, m.e.c, b.c1, b.c2));
      if (merged && !isLabel(text(r, merged.s.c))) {
        b.title = text(r, merged.s.c);
        b.titleRow = r;
        break;
      }
      for (let c = b.c1; c <= b.c2; c++) {
        const tt = text(r, c);
        if (tt && !isLabel(tt) && !(tt.length <= 12 && rowHasOther(r, c, b.c2))) {
          top = { t: tt, r };
          break;
        }
      }
    }
    if (!b.title && top) {
      b.title = top.t;
      b.titleRow = top.r;
    }
  }

  // A section with its own header but no title continues the section above it
  // (the Budget sheet starts a new header every month).
  const byRow = [...blocks].sort((a, b) => a.headerRow - b.headerRow);
  for (const b of byRow) {
    if (b.title) continue;
    const above = byRow.filter((o) => o.headerRow < b.headerRow && o.c1 === b.c1 && o.title).pop();
    if (above) b.title = above.title;
    b.inherited = true; // untitled: part of a longer record on this sheet
  }

  // 2) Title-only blocks (no header row below the title).
  for (const t of titles) {
    const hasHeader = blocks.some(
      (b) => b.headerRow > t.r && b.headerRow <= t.r + 6 && overlaps(b.c1, b.c2, t.c1, t.c2)
    );
    if (hasHeader) continue;
    // Only treat it as a ledger if the rows under it look like: date | text | amount.
    let good = 0;
    let seen = 0;
    for (let r = t.r + 1; r <= Math.min(range.e.r, t.r + 12) && seen < 6; r++) {
      const d = get(r, t.c1);
      const p = get(r, t.c1 + 1);
      const a = get(r, t.c1 + 2);
      if (!d && !p && !a) continue;
      seen++;
      const pText = p && p.t === 's' && !isFinite(Number(String(p.v).replace(/,/g, '')));
      const a2 = get(r, t.c1 + 3);
      const hasAmount = (a && a.t === 'n') || (a2 && a2.t === 'n');
      if (readDate(d, true) && pText && hasAmount) good++;
    }
    if (good < 1 || good < Math.min(2, seen)) continue;
    blocks.push({
      headerRow: t.r,
      firstRow: t.r + 1,
      c1: t.c1,
      c2: t.c1 + 4,
      cols: { date: t.c1, particulars: t.c1 + 1, income: t.c1 + 2, mixed: t.c1 + 3 },
      title: text(t.r, t.c1),
      titleRow: t.r,
      headerless: true,
    });
  }

  // Phone numbers written beside a title.
  for (const b of blocks) {
    if (b.titleRow == null || b.phone) continue;
    for (let c = b.c1 + 1; c <= b.c2 + 3; c++) {
      const v = get(b.titleRow, c);
      if (v && isPhone(v.v)) {
        b.phone = String(v.v).replace(/[()]/g, '').trim();
        break;
      }
    }
  }

  // Each block runs until the next title/header that sits in the same columns.
  const starts = blocks.map((b) => ({ r: b.titleRow ?? b.headerRow, c1: b.c1, c2: b.c2 }));
  for (const t of titles) starts.push({ r: t.r, c1: t.c1, c2: t.c2 });

  const results = [];
  for (const b of blocks) {
    let end = range.e.r;
    for (const s of starts) {
      if (s.r > b.headerRow && s.r - 1 < end && overlaps(s.c1, s.c2, b.c1, b.c2)) end = s.r - 1;
    }

    // Which side adds to the balance? Banks: CREDIT adds. Some sheets (Debit-Credit)
    // count the other way. The sheet's own BALANCE column tells us.
    if (!trusted && b.cols.balance != null && b.cols.income != null && b.cols.expense != null) {
      let normal = 0;
      let flipped = 0;
      let prev = null;
      for (let r = b.firstRow; r <= Math.min(end, b.firstRow + 80); r++) {
        const bal = get(r, b.cols.balance);
        if (!bal || bal.t !== 'n') {
          prev = null;
          continue;
        }
        const inc = numberOf(get(r, b.cols.income)).value;
        const exp = numberOf(get(r, b.cols.expense)).value;
        if (prev != null && (inc || exp)) {
          const diff = bal.v - prev;
          if (Math.abs(diff - (inc - exp)) < 0.5) normal++;
          else if (Math.abs(diff - (exp - inc)) < 0.5) flipped++;
        }
        prev = bal.v;
      }
      if (flipped >= 3 && flipped > normal * 2) {
        b.cols = { ...b.cols, income: b.cols.expense, expense: b.cols.income };
      }
    }

    // A =SUM(...) totals row closes the ledger. If rows follow it, the family
    // started a fresh running balance there, so those become their own ledger.
    const segments = [{ rawDates: [], rows: [], r: b.headerRow }];
    const closeSegment = (r) => {
      if (segments[segments.length - 1].rows.length) segments.push({ rawDates: [], rows: [], r });
    };
    for (let r = b.firstRow; r <= end; r++) {
      const { cols } = b;
      const seg = segments[segments.length - 1];
      const particulars = cols.particulars != null ? String(get(r, cols.particulars)?.v ?? '').trim() : '';
      const inc = cols.income != null ? numberOf(get(r, cols.income)) : { value: 0, text: '' };
      const exp = cols.expense != null ? numberOf(get(r, cols.expense)) : { value: 0, text: '' };
      if (inc.isTotal || exp.isTotal) {
        closeSegment(r);
        continue;
      }
      let expense = exp.value;
      const notes = [];
      if (inc.text) notes.push(inc.text);
      if (exp.text) notes.push(exp.text);
      if (cols.mixed != null) {
        const m = numberOf(get(r, cols.mixed));
        if (m.isTotal) {
          closeSegment(r);
          continue;
        }
        if (m.text) notes.push(m.text);
        else expense += m.value;
      }
      if (cols.note != null) {
        const n = String(get(r, cols.note)?.v ?? '').trim();
        if (n) notes.push(n);
      }
      let billNo = '';
      if (cols.billNo != null) billNo = String(get(r, cols.billNo)?.v ?? '').trim();
      const income = inc.value;
      const rawDate = cols.date != null ? readDate(get(r, cols.date), trusted) : null;
      // The sheet's own BALANCE column: an opening balance or a "balance checked"
      // line with no money in/out becomes an entry so our balance matches Excel.
      const balCell = cols.balance != null ? get(r, cols.balance) : null;
      const bal = balCell && balCell.t === 'n' && !(balCell.f && /SUM\s*\(/i.test(balCell.f)) ? Number(balCell.v) : null;
      seg.calc ||= 0;
      if (!income && !expense) {
        if (bal != null && !trusted) {
          const diff = Math.round((bal - seg.calc) * 100) / 100;
          if (Math.abs(diff) >= 0.5) {
            const opening = !seg.rows.length;
            seg.rawDates.push(rawDate);
            seg.rows.push({
              particulars: opening ? 'Opening balance' : particulars || 'Balance correction',
              billNo,
              income: Math.max(0, diff),
              expense: Math.max(0, -diff),
              note: opening ? '' : 'Added so the balance matches the Excel sheet',
              opening: opening ? diff : undefined,
            });
            seg.calc = bal;
          }
        }
        continue; // labels like "GROUND FLOOR" or empty rows
      }
      // Bare numbers with no date, details or bill no. are hand-made summary lines,
      // unless the BALANCE column shows they were counted.
      const counted = bal != null && !(income && expense) && Math.abs(bal - (seg.calc + income - expense)) < 0.5;
      if (!particulars && !billNo && !rawDate && !counted) continue;
      seg.calc += income - expense;
      seg.rawDates.push(rawDate);
      seg.rows.push({
        particulars,
        billNo,
        income: Math.max(0, income),
        expense: Math.max(0, expense) + Math.max(0, -income),
        note: notes.join(' · '),
      });
    }

    const baseName = titleCase(b.title || sheetName);
    for (const seg of segments) {
      if (!seg.rows.length) continue;
      const dates = resolveDates(seg.rawDates);
      seg.rows.forEach((row, i) => (row.date = dates[i]));
      let name = baseName;
      if (seg !== segments[0]) {
        const first = dates.find(Boolean);
        name = first ? `${baseName} (from ${MON[Number(first.slice(5, 7)) - 1]} ${first.slice(0, 4)})` : `${baseName} (part 2)`;
      }
      results.push({
        sheet: sheetName,
        name,
        phone: b.phone || '',
        note: b.note || '',
        entries: seg.rows,
        position: { r: seg.r, c: b.c1 },
        rawTitle: b.title || '',
        groupKey: `${b.c1}|${seriesKey(b.title || '')}`,
        inherited: !!b.inherited,
      });
    }
  }

  results.sort((a, b) => a.position.c - b.position.c || a.position.r - b.position.r);

  // Many blocks whose titles differ only by month/year ("BUDGET FOR THE MONTH OF
  // JANUARY 2008", "... FEBRUARY 2008", ...) are one long record: join them.
  // A title that is only a year/month (e.g. "2025") continues the series above it.
  const lastKey = {};
  for (const l of results) {
    const [col, key] = l.groupKey.split('|');
    if (!key && lastKey[col]) {
      l.groupKey = lastKey[col];
      l.inherited = true;
    } else lastKey[col] = l.groupKey;
  }
  const groups = {};
  for (const l of results) if (l.groupKey) (groups[l.groupKey] ||= []).push(l);
  for (const [key, list] of Object.entries(groups)) {
    const distinct = new Set(list.map((l) => l.rawTitle)).size;
    const inherited = list.filter((l) => l.inherited).length;
    if (list.length < 3 || (distinct < 3 && inherited < 2)) continue;
    const joined = {
      ...list[0],
      name: distinct >= 3 ? titleCase(sheetName) : titleCase(list[0].rawTitle || sheetName),
      note:
        distinct >= 3
          ? `${list.length} parts joined: ${titleCase(list[0].rawTitle)} … ${titleCase(list[list.length - 1].rawTitle)}`
          : `${list.length} parts joined (balance restarted in each part in Excel)`,
      entries: [],
    };
    let running = 0;
    for (const l of list) {
      for (const e of l.entries) {
        if (e.opening != null && joined.entries.length) {
          const diff = Math.round((e.opening - running) * 100) / 100;
          if (Math.abs(diff) < 0.5) continue; // balance carried over from the part above
          e.particulars = 'Balance correction';
          e.note = 'Added so the balance matches the Excel sheet';
          e.income = Math.max(0, diff);
          e.expense = Math.max(0, -diff);
        }
        running += e.income - e.expense;
        joined.entries.push(e);
      }
    }
    const at = results.indexOf(list[0]);
    for (const l of list) results.splice(results.indexOf(l), 1);
    results.splice(at, 0, joined);
    void key;
  }

  // Same title more than once on a sheet -> number them.
  const seen = {};
  for (const l of results) {
    for (const e of l.entries) delete e.opening;
    delete l.rawTitle;
    delete l.groupKey;
    delete l.inherited;
    const k = l.name.toLowerCase();
    seen[k] = (seen[k] || 0) + 1;
    if (seen[k] > 1) l.name = `${l.name} (${seen[k]})`;
  }
  return results;
}

// Returns [{ sheet, name, phone, note, entries: [...] }]
export const isOwnExport = (wb) => !!(wb.Props && wb.Props.Subject === EXPORT_MARK);

// The accounts on one sheet.
export function parseOneSheet(wb, name) {
  return parseSheet(wb.Sheets[name], name, isOwnExport(wb));
}

export function parseWorkbook(wb) {
  const all = [];
  for (const name of wb.SheetNames) if (wb.Sheets[name]) all.push(...parseOneSheet(wb, name));
  return all;
}

// sheets: optional list of sheet names to read (much faster than reading them all).
export function readWorkbookBytes(bytes, sheets) {
  const opts = { type: 'array', cellFormula: true, cellDates: false, cellStyles: false, sheetStubs: true };
  if (sheets) opts.sheets = sheets;
  return XLSX.read(bytes, opts);
}

// Only the sheet names (and whether this file was saved by this app). Very quick.
export function readSheetNames(bytes) {
  const wb = XLSX.read(bytes, { type: 'array', bookSheets: true, bookProps: true });
  return { sheetNames: wb.SheetNames, ownExport: isOwnExport(wb) };
}

// ---------- Export ----------

function excelSerial(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000;
}

function safeSheetName(name, used) {
  let base = String(name || 'Sheet').replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 28) || 'Sheet';
  let n = base;
  let i = 2;
  while (used.has(n.toLowerCase())) n = `${base.slice(0, 26)} ${i++}`;
  used.add(n.toLowerCase());
  return n;
}

function ledgerSheet(ledger, entries) {
  const sorted = [...entries].sort(compareEntries);
  const aoa = [[ledger.name]];
  if (ledger.phone) aoa.push([`Phone: ${ledger.phone}`]);
  if (ledger.note) aoa.push([`Note: ${ledger.note}`]);
  aoa.push([]);
  aoa.push(['DATE', 'PARTICULARS', 'BILL NO.', 'INCOME', 'EXPENSES', 'BALANCE', 'NOTE']);
  const headerRow = aoa.length; // 1-based Excel row of the header
  let bal = 0;
  for (const e of sorted) {
    bal += (e.income || 0) - (e.expense || 0);
    aoa.push([
      e.date ? { t: 'n', v: excelSerial(e.date), z: 'dd/mm/yyyy' } : null,
      e.particulars || null,
      e.billNo || null,
      e.income || null,
      e.expense || null,
      bal,
      e.note || null,
    ]);
  }
  const first = headerRow + 1;
  const last = headerRow + sorted.length;
  const s = ledgerStats(entries);
  aoa.push([]);
  aoa.push([null, 'TOTAL', null, s.income, s.expense, s.balance, null]);
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Running balance and totals as real formulas, so it still works if edited in Excel.
  for (let r = first; r <= last; r++) {
    const prev = r === first ? '0' : `F${r - 1}`;
    ws[`F${r}`].f = `${prev}+D${r}-E${r}`;
  }
  if (sorted.length) {
    const tr = last + 2;
    ws[`D${tr}`].f = `SUM(D${first}:D${last})`;
    ws[`E${tr}`].f = `SUM(E${first}:E${last})`;
    ws[`F${tr}`].f = `D${tr}-E${tr}`;
  }
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 6 } }];
  ws['!cols'] = [{ wch: 12 }, { wch: 40 }, { wch: 9 }, { wch: 12 }, { wch: 12 }, { wch: 13 }, { wch: 25 }];
  return ws;
}

export function buildWorkbook(ledgers, entries) {
  const wb = XLSX.utils.book_new();
  wb.Props = { Title: 'Hisaab Book', Subject: EXPORT_MARK, CreatedDate: new Date() };
  const used = new Set();

  if (ledgers.length > 1) {
    const rows = [['ALL ACCOUNTS'], [], ['ACCOUNT', 'PHONE', 'INCOME', 'EXPENSES', 'BALANCE', 'ENTRIES']];
    for (const l of ledgers) {
      const s = ledgerStats(entries.filter((e) => e.ledgerId === l.id));
      rows.push([l.name, l.phone || '', s.income, s.expense, s.balance, s.count]);
    }
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [{ wch: 40 }, { wch: 16 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 8 }];
    XLSX.utils.book_append_sheet(wb, ws, safeSheetName('Summary', used));
  }
  for (const l of ledgers) {
    const ws = ledgerSheet(l, entries.filter((e) => e.ledgerId === l.id));
    XLSX.utils.book_append_sheet(wb, ws, safeSheetName(l.name, used));
  }
  return wb;
}

