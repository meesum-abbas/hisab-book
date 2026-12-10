import fs from 'node:fs';
import { parseWorkbook, readWorkbookBytes } from '../src/lib/excelCore.js';
const wb = readWorkbookBytes(new Uint8Array(fs.readFileSync(process.argv[2])));
const res = parseWorkbook(wb);
for (const s of wb.SheetNames) {
  const ls = res.filter(l => l.sheet === s);
  const n = ls.reduce((t,l)=>t+l.entries.length,0);
  console.log(`${s.padEnd(13)} ${String(ls.length).padStart(3)} accounts ${String(n).padStart(6)} entries  ${ls.slice(0,4).map(l=>`${l.name.slice(0,30)}(${l.entries.length})`).join('; ')}`);
}
