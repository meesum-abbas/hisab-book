import fs from 'node:fs';
import * as XLSX from 'xlsx';
import { parseWorkbook, readWorkbookBytes, buildWorkbook } from '../src/lib/excelCore.js';
const src = parseWorkbook(readWorkbookBytes(new Uint8Array(fs.readFileSync(process.argv[2])))).filter(l=>l.sheet==='Mumtaz');
let seq=1; const ledgers=[], entries=[];
src.forEach((l,i)=>{ ledgers.push({id:'L'+i,name:l.name,phone:l.phone,note:'test note'}); l.entries.forEach(e=>entries.push({...e,ledgerId:'L'+i,seq:seq++})); });
const out = XLSX.write(buildWorkbook(ledgers, entries), {type:'array', bookType:'xlsx'});
fs.writeFileSync(process.argv[3], Buffer.from(out));
const back = parseWorkbook(readWorkbookBytes(new Uint8Array(out)));
let ok = back.length === src.length;
back.forEach((l,i)=>{
  const a=src[i], same = l.name===a.name && l.phone===a.phone && l.note==='test note' && l.entries.length===a.entries.length
    && l.entries.every((e,j)=>e.date===[...a.entries].map((x,k)=>({...x,k})).sort((p,q)=>(p.date||'')<(q.date||'')?-1:(p.date||'')>(q.date||'')?1:p.k-q.k)[j].date);
  const s=x=>x.entries.reduce((t,e)=>t+e.income-e.expense,0);
  if(!same || s(l)!==s(a)) { ok=false; console.log('MISMATCH', l.name, '|', a.name, l.entries.length, a.entries.length, s(l), s(a)); }
});
console.log('ledgers', back.length, 'roundtrip ok:', ok);
