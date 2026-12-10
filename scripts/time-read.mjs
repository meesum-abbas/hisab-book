// Times reading a workbook: sheet names only, then just some sheets.
// node scripts/time-read.mjs <file.xlsx> [sheet,sheet,...]
import fs from 'node:fs';
import { readSheetNames, readWorkbookBytes, parseOneSheet } from '../src/lib/excelCore.js';
const buf = new Uint8Array(fs.readFileSync(process.argv[2]));
let t = Date.now();
const { sheetNames, ownExport } = readSheetNames(buf);
console.log('names', Date.now() - t, 'ms:', sheetNames.length, 'sheets, own export:', ownExport);
const pick = process.argv[3] ? process.argv[3].split(',') : sheetNames;
t = Date.now();
const wb = readWorkbookBytes(buf, pick);
const read = Date.now() - t;
let n = 0, acc = 0;
for (const s of pick) { const l = parseOneSheet(wb, s); acc += l.length; n += l.reduce((a, x) => a + x.entries.length, 0); }
console.log(`read ${pick.length} sheets in ${read} ms, parsed in ${Date.now() - t - read} ms: ${acc} accounts, ${n} entries`);
