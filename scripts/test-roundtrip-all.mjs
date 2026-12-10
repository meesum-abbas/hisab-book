import fs from 'node:fs';
import * as XLSX from 'xlsx';
import { parseWorkbook, readWorkbookBytes, buildWorkbook } from '../src/lib/excelCore.js';
const t0=Date.now();
const wb = readWorkbookBytes(new Uint8Array(fs.readFileSync(process.argv[2])));
const ls = parseWorkbook(wb);
console.log('parse ms', Date.now()-t0, 'accounts', ls.length, 'entries', ls.reduce((t,l)=>t+l.entries.length,0));
const ledgers = ls.map((l,i)=>({id:'L'+i,name:l.name,phone:l.phone,note:l.note}));
const entries = ls.flatMap((l,i)=>l.entries.map((e,j)=>({...e,id:'E'+i+'_'+j,ledgerId:'L'+i,seq:j})));
const out = XLSX.write(buildWorkbook(ledgers, entries), {type:'array', bookType:'xlsx'});
const back = parseWorkbook(readWorkbookBytes(new Uint8Array(out)));
let bad=0;
for (const [i,l] of ls.entries()) {
  const b = back.find(x=>x.name===l.name);
  const sum = a=>Math.round(a.entries.reduce((t,e)=>t+e.income-e.expense,0)*100);
  if (!b || b.entries.length!==l.entries.length || sum(b)!==sum(l)) { bad++; console.log('MISMATCH', l.name, b && b.entries.length, l.entries.length); }
}
console.log('round trip of whole workbook:', ls.length-bad, 'of', ls.length, 'match; json MB', (JSON.stringify(entries).length/1e6).toFixed(1));
