/* Local IGK import. This module has no network calls to an extraction service.
   A roster must come from the residence independently of the invoices. */
import * as pdf from './dormsy-pdf.mjs';
pdf.GlobalWorkerOptions.workerSrc=new URL('./dormsy-pdf.worker.mjs',import.meta.url).href;
const clean=x=>String(x??'').normalize('NFC').trim().replace(/\s+/gu,' ');
const key=x=>clean(x).toLocaleUpperCase('hr');
function fail(code='FORMAT'){ throw Error(code); }
function parseDate(value){
 const m=/^(\d\d)\.(\d\d)\.(20\d\d)\.?$/.exec(value);
 if(!m)fail();
 const iso=m[3]+'-'+m[2]+'-'+m[1],t=Date.parse(iso+'T00:00:00Z');
 if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==iso)fail();
 return iso;
}
export async function hash(bytes){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function readInvoice(file){
 if(file.size<100||file.size>5242880||!/\.pdf$/i.test(file.name))fail('SIZE');
 const data=new Uint8Array(await file.arrayBuffer());
 if(String.fromCharCode(...data.slice(0,5))!=='%PDF-')fail();
 const digest=await hash(data);
 const job=pdf.getDocument({data,isEvalSupported:false,useWasm:false,enableXfa:false,
   disableFontFace:true,useSystemFonts:false,stopAtErrors:true,verbosity:0});
 job.onPassword=(_cb,_reason)=>{void job.destroy();};
 let timer;
 try{
  return await Promise.race([new Promise((_,no)=>{timer=setTimeout(()=>no(Error('FORMAT')),18000);}), (async()=>{
   const doc=await job.promise;
   if(doc.numPages!==1)fail('PAGES');
   if(await doc.getAttachments()||await doc.getJSActions()||await doc.getFieldObjects())fail('FORMAT');
   const page=await doc.getPage(1),v=page.getViewport({scale:1});
   if(Math.abs(v.width-595)>6||Math.abs(v.height-842)>6||v.rotation||await page.getJSActions())fail();
   if((await page.getAnnotations()).some(a=>!['Link'].includes(a.subtype)))fail();
   const items=(await page.getTextContent()).items.filter(i=>i.str?.trim()).map(i=>{
    const [x,y]=v.convertToViewportPoint(i.transform[4],i.transform[5]);
    return {x,y,s:clean(i.str)};
   });
   const box=(x0,y0,x1,y1)=>clean(items.filter(i=>i.x>=x0&&i.x<x1&&i.y>=y0&&i.y<y1)
    .sort((a,b)=>Math.abs(a.y-b.y)<2?a.x-b.x:a.y-b.y).map(i=>i.s).join(' '));
   const text=box(0,0,600,850),header=box(0,0,600,145);
   if(!/STUDENTSKI CENTAR RIJEKA/i.test(header)||!/Studentsko naselje I\.?\s*G\.?\s*Kovačić/iu.test(header)
    ||!/Smještaj studenata/i.test(text))fail('SITE');
   const first=/\bOIB\s*:\s*(\d{11})\b/.exec(header);
   const other=/^OIB\s*:\s*(\d{11})$/.exec(box(315,249,590,272));
   const name=box(315,183,590,207);
   if(!first||!other||first[1]===other[1]||(text.match(/\bOIB\s*:/g)||[]).length!==2
     ||(!/^\p{L}[\p{L}\p{M}’'. -]{1,140}$/u.test(name)&&!/^Test(?:ni|na)? [\p{L} \d.-]{2,100}$/iu.test(name))||!name.includes(' '))fail('RECIPIENT');
   const number=/^Račun\s*:\s*(\d{1,15}\/\d{1,12}\/\d{1,12})$/iu.exec(box(0,149,315,181));
   const issued=/^(\d{2}\.\d{2}\.\d{4}),?\s+Rijeka$/iu.exec(box(135,184,310,202));
   const period=[...text.matchAll(/razdoblju od (\d\d\.\d\d\.\d{4})\.? do (\d\d\.\d\d\.\d{4})/giu)];
   const money=[...text.matchAll(/UKUPNO ZA PLATITI\s*:\s*EUR\s+([0-9]{1,3}(?:\.[0-9]{3})*|[0-9]+),(\d\d)\b/giu)];
   if(!number||!issued||period.length!==1||money.length!==1||
    !/^Dospijeće plaćanja\s*:$/.test(box(0,217,135,234)))fail();
   const start=parseDate(period[0][1]),end=parseDate(period[0][2]),due=parseDate(box(135,217,315,234)),date=parseDate(issued[1]);
   const cents=Number(money[0][1].replaceAll('.',''))*100+Number(money[0][2]);
   if(start.slice(0,7)!==end.slice(0,7)||start>end||due<date||!Number.isSafeInteger(cents)||cents<1||cents>9999999)fail();
   return {file,name,number:number[1],oid:other[1],issued:date,due,start,end,cents,digest};
  })()]);
 }finally{clearTimeout(timer);await job.destroy().catch(()=>{});}
}
export function roster(text){
 const rows=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/).filter(s=>s.trim());
 if(rows.length<2||rows.length>10001)fail('CSV');
 const sep=rows[0].includes(';')?';':',';
 const fields=s=>s.split(sep).map(x=>x.trim().replace(/^"([^"]*)"$/,'$1').trim());
 const head=fields(rows.shift()).map(x=>x.toLowerCase());
 const oi=head.indexOf('oib'),mode=head.includes('student_id')?'student_id':'broj_iskaznice',ci=head.indexOf(mode);
 if(head.length!==2||oi<0||ci<0)fail('CSV');
 const map=new Map(),used=new Set();
 for(const row of rows){
  const values=fields(row),o=values[oi],ref=values[ci];
  if(values.length!==2||!/^\d{11}$/.test(o)||!ref||ref.length>100||map.has(o)||used.has(key(ref)))fail('CSV');
  map.set(o,{mode,ref});used.add(key(ref));
 }
 return map;
}
export function directory(profiles){
 const m={student_id:new Map(),broj_iskaznice:new Map()};
 for(const p of profiles)for(const [k,v] of [['student_id',p.id],['broj_iskaznice',p.card]]){
  if(v!=null&&key(v))m[k].set(key(v),m[k].has(key(v))?null:p);
 }
 return m;
}
export function matchInvoice(row,ref,dir){
 if(!ref)return null;
 const person=dir[ref.mode]?.get(key(ref.ref));
 if(!person||key(person.person)!==key(row.name))return null;
 return person;
}
