import fs from 'node:fs';
import { parseWorkbook, readWorkbookBytes } from '../src/lib/excelCore.js';
const wb = readWorkbookBytes(new Uint8Array(fs.readFileSync(process.argv[2])));
const only = process.argv[3];
const res = parseWorkbook(wb).filter(l => !only || l.sheet === only);
for (const l of res) {
  const inc = l.entries.reduce((s,e)=>s+e.income,0), exp = l.entries.reduce((s,e)=>s+e.expense,0);
  console.log(`[${l.sheet}] ${l.name} | phone=${l.phone} | ${l.entries.length} rows | in ${inc} out ${exp} bal ${inc-exp}`);
  if (process.argv[4]) { console.log(l.entries.slice(0,4)); console.log(l.entries.slice(-3)); }
}
if (process.argv[5]) for (const l of res.filter(l=>l.name.includes(process.argv[5]))) console.log(l.name, l.entries);
