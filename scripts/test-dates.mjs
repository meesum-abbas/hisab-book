import fs from 'node:fs';
import { parseWorkbook, readWorkbookBytes } from '../src/lib/excelCore.js';
const wb = readWorkbookBytes(new Uint8Array(fs.readFileSync(process.argv[2])));
for (const l of parseWorkbook(wb).filter(l=>l.sheet==='Mumtaz')) {
  let back = [];
  for (let i=1;i<l.entries.length;i++){ const a=l.entries[i-1].date,b=l.entries[i].date; if (a && b && b < a) back.push(`${a} -> ${b} "${l.entries[i].particulars}"`); }
  console.log(l.name, l.entries.length, 'out-of-order:', back.length); back.slice(0,8).forEach(x=>console.log('   ',x));
}
