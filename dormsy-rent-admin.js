/* Dormsy 2.9 · IGK. Separate local review from explicit, per-document publication. */
(()=>{
'use strict';
const moduleURL=new URL('./dormsy-rent-reader.mjs?v=2900',document.currentScript.src).href;
window.DormsyRentAdmin=({client,uid,rpc,L,el,btn,host,tools,stack,tag,row,card,minor,eur,stamp,dateFmt,timed,valid,toast})=>{
 const main=el('div','rent107');host.append(main);
 // Keep the original file inputs and local review in this document's memory.
 // Stop starting work while hidden, including between steps of a confirmed upload.
 let hold=null,wake=null,disposed=false;
 const alive=()=>!disposed&&valid()&&main.isConnected;
 async function foreground(){
  while(hold)await hold;
  return alive();
 }
 function release(){
  const done=wake;hold=wake=null;done?.();
 }
 const button=(t,f,p=false)=>btn('d-btn'+(p?' d-primary':''),t,()=>{if(alive())f();});
 const importBox=card(main,L('Pripremi račune','Prepare invoices'),'rent');
 const pickers=el('div','rent-pickers');
 const mode=L('Odaberi PDF-ove pa klikni „Provjeri račune”. Svaki student prima svoj račun tek nakon tvoje potvrde.','Choose PDFs, then select “Check invoices”. Students receive their invoices only after you confirm.');
 importBox.append(minor(mode),pickers);
 function picker(title,detail,accept,multiple){
  const lab=el('label','rent-picker'),f=el('input');f.type='file';f.accept=accept;f.multiple=multiple;
  lab.append(el('strong','',title),minor(detail),f);pickers.append(lab);return f;
 }
 const pdfs=picker(L('Računi u PDF-u','PDF invoices'),L('Jedan student po PDF-u · do 5 MB po datoteci','One student per PDF · up to 5 MB per file'),'.pdf,application/pdf',true);
 const csv=picker(L('Popis studenata · po želji','Student roster · optional'),L('CSV iz provjerene evidencije za skupno povezivanje','A verified CSV roster for batch matching'),'.csv,text/csv',false);
 const explain=el('details','rent-help');explain.append(el('summary','',L('Kako provjeriti primatelja?','How do I verify a recipient?')),
  minor(L('Za pojedinačni račun provjeri identitet u službenoj evidenciji doma. Iz te evidencije prepiši OIB i broj domske ili ID profila. Ako postoji više studenata istog imena, upotrijebi provjereni popis.','For individual invoices use the residence’s independent record to check the student and enter the registered OIB and residence card number or profile ID. For identical names use a verified roster.')),
  minor(L('Za skupni uvoz pripremi CSV u UTF-8 s dva stupca. Prvi red mora biti oib;broj_iskaznice ili oib;student_id. Student_id je UUID profila u Dormsyju. Zadrži početne nule i izostavi prazne retke.','Use a UTF-8 CSV with exactly two columns. The header must be oib;broj_iskaznice or oib;student_id. Student_id is the Dormsy profile UUID. Keep leading zeros.')),
  minor(L('Preglednik uspoređuje podatke lokalno. Ne sprema popis ni zasebni OIB. Izvorni PDF sadrži osobne podatke. Možeš prijeći u drugi prozor i vratiti se. Odabir se briše pri osvježavanju, zatvaranju stranice ili odjavi.','The browser matches locally. It does not store the roster or a separate OIB. The original PDF contains personal data. You can switch windows and return. Reloading, leaving the page or signing out clears your selection.')));
 const scan=button(L('Provjeri račune','Check invoices'),inspect,true),reset=button(L('Očisti odabir','Clear selection'),()=>{pdfs.value='';csv.value='';clear();});
 const progress=el('progress');progress.hidden=true;progress.setAttribute('aria-label',L('Napredak','Progress'));
 const message=minor('');message.setAttribute('role','status');
 importBox.append(explain,tools(scan,reset),progress,message);
 const preview=card(main,L('Pregled prije slanja','Review before sending'),'students');preview.hidden=true;
 const summary=tools(),list=stack(),pagebar=tools(),approve=el('label','rent-check'),tick=el('input');tick.type='checkbox';
 approve.append(tick,el('span','',L('Usporedio/la sam primatelje s evidencijom doma i potvrđujem dostavu označenih računa.','I checked the recipients against residence records and confirm delivery of the selected invoices.')));
 const send=button(L('Pošalji','Send'),deliver,true),result=minor('');result.setAttribute('role','status');
 preview.append(summary,list,pagebar,approve,tools(send,result));
 // Aggregate by receipt month in Zagreb, independently of the delivery search and pagination.
 const month=el('input','d-field rp-month');month.type='month';
 month.setAttribute('aria-label',L('Mjesec uplate','Month paid'));
 const today=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Zagreb',year:'numeric',month:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
 month.value=today.year+'-'+today.month;month.placeholder=L('GGGG-MM','YYYY-MM');
 const payBox=card(main,L('Uplate na recepciji','Reception payments'),'finance',month);
 const totals=el('div','rp-totals');
 const desc=minor(L('Zbroj prema datumu uplate za cijeli IGK, neovisno o pretrazi računa.','IGK totals by payment date, independent of the invoice search.'));
 payBox.append(totals,desc);
 let summaryVersion=0;
 async function summaryRead(){
  const rev=++summaryVersion,key=month.value;
  if(!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(key)){
   totals.replaceChildren(minor(L('Odaberi mjesec uplate.','Choose the payment month.')));return;
  }
  const r=await rpc('igk_rent_totals',{p_month:key+'-01'});
  if(!alive()||rev!==summaryVersion||key!==month.value)return;
  const x=r.data;
  if(r.error||!x||!['cash','card','total','count'].every(k=>Number.isSafeInteger(x[k]))){
   totals.replaceChildren(minor(L('Pregled uplata nije dostupan.','Payment totals unavailable.')));return;
  }
  const tiles=[[L('Ukupno','Total'),eur(x.total)],[L('Gotovina','Cash'),eur(x.cash)],
   [L('Kartica','Card'),eur(x.card)],[L('Broj uplata','Payments'),String(x.count)]];
  totals.replaceChildren(...tiles.map(([label,value])=>{
   const tile=el('div');tile.append(minor(label),el('strong','',value));return tile;
  }));
 }
 month.oninput=()=>{totals.replaceChildren();void summaryRead();};
 const history=card(main,L('Evidencija dostave','Delivery history'),'audit');
 const search=el('input','d-field');search.type='search';search.placeholder=L('Ime, prezime ili broj računa','Name or invoice number');search.maxLength=100;search.setAttribute('aria-label',search.placeholder);
 const recent=stack(),nav=tools();
 const probeResults=new Map();
 let checking=null;
 const checkNote=minor(L('„Provjeri PDF” provjerava možeš li otvoriti spremljeni nacrt. Račun ostaje neposlan.','“Check PDF” tests access to a saved draft. The invoice stays unsent.'));
 checkNote.hidden=true;
 history.append(tools(search,button(L('Osvježi','Refresh'),()=>{void log();void summaryRead();})),checkNote,recent,nav);
 let data=[],reader,registry,people=[],locked=false,round=0,skip=0,logToken=0,paging=0,logTimer,filter='all';
 function notify(t,bad=false){message.textContent=t;message.classList.toggle('rent-error',bad);}
 function lock(state){
  locked=state;for(const x of [scan,reset,pdfs,csv,tick,send])x.disabled=state;
  list.inert=pagebar.inert=summary.inert=state;
  recent.inert=state;
  progress.hidden=!state;
 }
 function clear(){
  round++;data=[];people=[];registry=null;preview.hidden=true;tick.checked=false;scan.disabled=!pdfs.files.length;
  list.replaceChildren();pagebar.replaceChildren();summary.replaceChildren();result.textContent='';notify('');paging=0;filter='all';
 }
 pdfs.onchange=csv.onchange=clear;clear();
 const errors={
  SIZE:L('Potreban je PDF do 5 MB.','PDF up to 5 MB required.'),
  PAGES:L('Potrebna je jedna stranica po računu.','One page per invoice required.'),
  SITE:L('Predložak SCRI-ja za IGK nije prepoznat.','Unrecognized SCRI IGK template.'),
  RECIPIENT:L('Primatelj nije jednoznačan.','Recipient could not be verified.'),
  FORMAT:L('Ne mogu pouzdano pročitati račun.','Could not read the invoice reliably.'),
  CSV:L('Provjeri zaglavlje, 11 znamenki OIB-a i jedinstvenost zapisa u CSV-u.','Check CSV headers, 11-digit OIB and unique entries.'),
  REPEAT:L('Ponavlja se račun ili mjesec za istu osobu. Ukloni duplikate i ponovi provjeru.','Duplicate invoice or billing month for this student. Remove duplicates and recheck.'),
  PERSON:L('Nema jednoznačnog podudaranja s aktivnim profilom IGK-a.','No unique match with an active IGK profile.'),
  ROSTER:L('Popis, ime na PDF-u i profil ne podudaraju se.','Roster, invoice name and profile do not match.'),
  RENT_CONFLICT:L('Postoji drugi račun ili nacrt. Provjeri evidenciju.','Conflicting invoice or draft. Check history.'),
  RECIPIENT_CHANGED:L('Profil se promijenio. Ponovi provjeru.','Profile changed. Check again.'),
  ACCESS_DENIED:L('Provjeri ovlasti i prijavu.','Check your permissions and session.'),
  OFFLINE:L('Veza ili provjera prijave je prekinuta. Provjeri evidenciju.','Connection or session check interrupted. Check history.'),
  LOCAL_READ:L('Ne mogu otvoriti odabranu datoteku. Odaberi je ponovno.','Cannot read the selected file. Select it again.'),
  LOCAL_CHANGED:L('Odabrani PDF promijenio se nakon pregleda. Ponovi provjeru.','The selected PDF changed since review. Check it again.'),
  MODULE:L('Nedostaje modul za provjeru PDF-a. Provjeri verziju aplikacije.','Missing PDF verification module. Check the app version.'),
  UPLOAD:L('Prijenos nije potvrđen. Provjeri nacrt u evidenciji.','Upload unconfirmed. Check the draft in history.'),
  PREPARE:L('Nije potvrđena priprema nacrta. Provjeri evidenciju.','Draft preparation unconfirmed. Check history.'),
  PUBLISH:L('Nema potvrde o dostavi. Prije ponavljanja provjeri evidenciju.','Delivery unconfirmed. Check history before retrying.'),
  RENT_NOT_READY:L('Nacrt više nije dostupan. Provjeri evidenciju.','Draft unavailable. Check history.'),
  RENT_NO_FILE:L('Podaci o spremljenom PDF-u ne odgovaraju nacrtu.','Stored PDF details do not match the draft.'),
  RENT_NO_NOTICE:L('Obavijest nije spremljena. Račun nije dostavljen.','Notification could not be saved. Invoice not delivered.')
 };
 function reject(x,why){x.reason=why;x.selected=false;}
 async function inspect(){
  if(locked||!pdfs.files.length)return;
  clear();const files=Array.from(pdfs.files),r=round;
  if(files.length>2000)return notify(L('Podijeli uvoz u skupine do 2.000 PDF-ova.','Split the import into groups of up to 2,000 files.'),true);
  lock(true);progress.max=files.length;progress.value=0;
  try{
   notify(L('Učitavam aktivne profile…','Loading active profiles…'));
   reader=await import(moduleURL);
   const rosterFile=csv.files[0];if(rosterFile?.size>3000000)throw Error('CSV');
   const records=rosterFile?reader.roster(await rosterFile.text()):null;
   if(!await foreground()||round!==r)return;
   const lookup=await rpc('igk_rent_directory');
   if(!await foreground()||round!==r)return;
   if(lookup.error||!Array.isArray(lookup.data))throw Error('ACCESS_DENIED');
   people=lookup.data;registry=reader.directory(people);
   const buckets=new Map();
   function unique(k,x){
    if(buckets.has(k)){reject(buckets.get(k),'REPEAT');reject(x,'REPEAT');}else buckets.set(k,x);
   }
   for(const f of files){
    if(!await foreground()||round!==r)return;
    const x={file:f};data.push(x);
    try{
     Object.assign(x,await reader.readInvoice(f));
     if(!await foreground()||round!==r)return;
     const same=records?[]:people.filter(p=>reader.matchInvoice(x,{mode:'student_id',ref:p.id},registry));
     if(records){
      x.person=reader.matchInvoice(x,records.get(x.oid),registry);
      if(!x.person)reject(x,'ROSTER');else x.selected=true;
     }else if(same.length===1){x.candidate=same[0];}
     else reject(x,'PERSON');
     unique('n'+x.issued.slice(0,4)+'/'+x.number,x);
     unique('o'+x.oid+'/'+x.start.slice(0,7),x);
     if(records)delete x.oid;
     if(x.person||x.candidate)unique('p'+(x.person||x.candidate).id+'/'+x.start.slice(0,7),x);
    }catch(e){reject(x,errors[e.message]?e.message:'FORMAT');}
    progress.value=data.length;
    notify(L('Provjereno ','Checked ')+data.length+' / '+files.length);
   }
   preview.hidden=false;draw();
   notify(L('Pregled je spreman. Još ništa nije poslano.','Ready for review. Nothing sent yet.'));
  }catch(e){notify(errors[e.message]||L('Provjera nije uspjela. Provjeri datoteke i vezu.','Review failed. Check files and connection.'),true);}
  finally{lock(false);counts();}
 }
 const pending=x=>!x.sent&&(x.reason||!x.person||x.error);
 const candidates=()=>data.filter(x=>x.selected&&x.person&&!x.reason&&!x.sent);
 function counts(){
  const n=candidates().length,bad=data.filter(pending).length;
  send.disabled=locked||!!checking||!n||!tick.checked;send.textContent=L('Pošalji odabrane','Send selected')+' ('+n+')';
  summary.replaceChildren(tag(L('Odabrano ','Selected ')+n,'good'),tag(L('Za provjeru ','Review ')+bad,bad?'warm':''),tag(L('Dostavljeno ','Delivered ')+data.filter(x=>x.sent).length),
   button(filter==='all'?L('Samo za provjeru','Review only'):L('Prikaži sve','Show all'),()=>{filter=filter==='all'?'bad':'all';paging=0;draw();}));
 }
 tick.onchange=counts;
 function pages(container,back,forward,go,index){
  container.replaceChildren();if(!back&&!forward)return;
  const prev=button(L('Prethodna','Previous'),()=>go(-1)),next=button(L('Sljedeća','Next'),()=>go(1));
  prev.disabled=!back;next.disabled=!forward;container.append(prev,minor(L('Stranica ','Page ')+index),next);
 }
 function draw(){
  list.replaceChildren();counts();
  const filtered=filter==='all'?data:data.filter(pending);
  if(paging>=filtered.length)paging=Math.max(0,Math.floor((filtered.length-1)/20)*20);
  if(!filtered.length)list.append(minor(L('Nema stavki za provjeru.','No items to review.')));
  for(const x of filtered.slice(paging,paging+20)){
   const wrap=el('article','rent-line'),top=el('div','rent-meta'),copy=el('div','rent-copy');
   const title=el('strong','',x.name||x.file.name);
   copy.append(title,minor(x.name?x.file.name+' · '+x.number:x.file.name));
   if(x.name)copy.append(minor(dateFmt(x.start)+' – '+dateFmt(x.end)+' · '+L('Rok ','Due ')+dateFmt(x.due)));
   top.append(copy);if(x.name)top.append(el('strong','rent-amount',eur(x.cents)));wrap.append(top);
   const p=x.person||x.candidate;
   if(x.person&&!x.reason)wrap.append(minor(L('Profil · ','Profile · ')+p.person+' · '+(p.card?L('Domska ','Card ')+p.card:'ID '+p.id)));
   if(x.reason)wrap.append(tag(errors[x.reason],'warm'));
   else if(x.sent)wrap.append(tag(x.sent,'good'));
   else if(!x.person){
    const oid=el('input','d-field');oid.type='text';oid.inputMode='numeric';oid.autocomplete='off';oid.maxLength=11;
    oid.placeholder=L('OIB iz službene evidencije','OIB from the independent record');oid.setAttribute('aria-label',oid.placeholder);
    const ref=el('input','d-field');ref.type='text';ref.autocomplete='off';ref.spellcheck=false;ref.maxLength=100;
    ref.placeholder=p.card?L('Broj domske iz evidencije','Residence card number from records'):L('ID profila u Dormsyju (UUID)','Dormsy profile ID (UUID)');
    ref.setAttribute('aria-label',ref.placeholder);
    const wrong=minor('');wrong.setAttribute('role','alert');wrong.classList.add('rent-error');
    const verify=button(L('Provjeri primatelja','Verify recipient'),()=>{
     if(oid.value.trim()!==x.oid||reader.matchInvoice(x,{mode:p.card?'broj_iskaznice':'student_id',ref:ref.value},registry)?.id!==p.id){oid.value='';wrong.textContent=L('Podaci se ne podudaraju. Provjeri evidenciju.','Details do not match. Check the registry.');return;}
     oid.value='';delete x.oid;x.person=x.candidate;x.selected=true;tick.checked=false;draw();
    });
    wrap.append(tools(oid,ref,verify),wrong);
   }else{
    const label=el('label','rent-check'),check=el('input');check.type='checkbox';check.checked=x.selected;
    check.onchange=()=>{x.selected=check.checked;tick.checked=false;counts();};
    label.append(check,el('span','',L('Uključi u dostavu','Include in delivery')));wrap.append(label);
   }
   if(x.error)wrap.append(tag(x.error,'warm'));list.append(wrap);
  }
  pages(pagebar,paging>0,paging+20<filtered.length,delta=>{paging+=20*delta;draw();preview.scrollIntoView({block:'start'});},paging/20+1);
 }
 async function publish(x){
  const p=x.person;
  const body={p_student:p.id,p_person:p.person,p_card:p.card??null,p_digest:x.digest};
  const guard=async()=>{if(!await foreground()||navigator.onLine===false)throw Error('OFFLINE');};
  await guard();
  const pdf=window.DormsyRentFile;
  if(!pdf||!uid)throw Error('MODULE');
  let f;
  try{f=await x.file.arrayBuffer();}catch{throw Error('LOCAL_READ');}
  if(f.byteLength!==x.file.size||await reader.hash(f)!==x.digest)throw Error('LOCAL_CHANGED');
  await guard();
  const prepared=await rpc('igk_rent_prepare',{...body,p_no:x.number,p_issued:x.issued,p_start:x.start,p_end:x.end,p_due:x.due,p_cents:x.cents,p_bytes:f.byteLength});
  if(prepared.error)throw Object.hasOwn(errors,prepared.error.message)?prepared.error:Error('PREPARE');
  const d=prepared.data;await guard();
  if(d?.state==='sent')return L('Već dostavljeno','Already delivered');
  if(!d||!pdf.validPath(d.path,d.id)||!['draft','uploaded'].includes(d.state))throw Error('PREPARE');
  if(d.state==='draft'){
   const bucket=client.storage.from('dormsy-igk-rent');
   let stored;
   try{
    stored=await timed(()=>bucket.upload(d.path,new Blob([f],{type:'application/pdf'}),{contentType:'application/pdf',upsert:false,cacheControl:'0'}),60000);
   }catch{throw Error('UPLOAD');}
   if(stored.error||stored.data?.path!==d.path)throw Error('UPLOAD');
  }
  // An existing draft is read in place. Never overwrite an object or skip verification.
  await guard();
  await pdf.read({client,uid,file:{id:d.id,path:d.path,bytes:f.byteLength,digest:x.digest},active:foreground,timed});
  await guard();
  const published=await rpc('igk_rent_publish',{...body,p_id:d.id});
  if(published.error||published.data!==true)throw Object.hasOwn(errors,published.error?.message)?published.error:Error('PUBLISH');
  return L('Dostavljeno','Delivered');
 }
 async function deliver(){
  const jobs=candidates();if(locked||checking||!tick.checked||!jobs.length)return;
  if(!window.confirm(L('Dostaviti odabrane račune i obavijestiti primatelje? Broj računa – ','Deliver selected invoices and notify recipients? Invoice count – ')+jobs.length))return;
  lock(true);progress.max=jobs.length;progress.value=0;tick.checked=false;
  let completed=0,offset=0,stop=false;
  const pause=button(L('Zaustavi nakon tekućih slanja','Stop after current uploads'),()=>{stop=true;pause.disabled=true;});
  preview.append(pause);
  const worker=async()=>{
   while(await foreground()&&offset<jobs.length&&!stop){
    const x=jobs[offset++];x.error='';
    try{x.sent=await publish(x);x.selected=false;}
    catch(e){x.selected=false;
     x.error=window.DormsyRentFile?.explain(e,L)||(Object.hasOwn(errors,e.message)?errors[e.message]+' ['+e.message+']':errors.PUBLISH);
     if(!['RENT_CONFLICT','RECIPIENT_CHANGED'].includes(e.message))stop=true;}
    completed++;progress.value=completed;result.textContent=L('Obrađeno ','Processed ')+completed+' / '+jobs.length;
   }
  };
  try{await Promise.all([worker(),worker()]);}
  finally{
   pause.remove();lock(false);
   if(await foreground()){
    const n=jobs.filter(j=>j.sent).length;
    const t=L('Potvrđena dostava ','Delivery confirmed ')+n+' / '+jobs.length;
    notify(t,n!==jobs.length);result.textContent=t;draw();skip=0;search.value='';void log();
   }
  }
 }
 const queryHistory=()=>rpc('igk_rent_history',{p_search:search.value.trim(),p_skip:skip});
 async function log(){
  const t=++logToken,r=await queryHistory();
  if(!alive()||t!==logToken)return;
  renderHistory(r);
 }
 function paintChecks(){
  for(const item of recent.querySelectorAll('[data-draft]')){
   const id=item.dataset.draft,b=item.querySelector('[data-probe]'),note=item.querySelector('[data-result]');
   const result=probeResults.get(id);
   b.disabled=!!checking;
   b.textContent=checking===id?L('Provjeravam…','Checking…'):L('Provjeri PDF','Check PDF');
   note.textContent=result?.text||'';
   note.classList.toggle('rent-error',!!result?.bad);
   for(const action of item.querySelectorAll('button:not([data-probe])'))action.disabled=!!checking;
  }
 }
 async function checkDraft(id){
  if(locked||checking||!alive())return;
  checking=id;probeResults.delete(id);paintChecks();counts();
  let result;
  try{
   if(!window.DormsyRentFile?.probe||!uid)throw Error('MODULE');
   await window.DormsyRentFile.probe({client,uid,id,active:foreground,timed});
   result={text:L('PDF je dostupan. Dostava nije pokrenuta.','PDF is accessible. Delivery was not started.')+' [PDF_OK]'};
  }catch(e){
   result={bad:true,text:window.DormsyRentFile?.explain(e,L)||errors.MODULE};
  }finally{
   checking=null;
   if(await foreground()){
    if(probeResults.size>=20)probeResults.clear();
    probeResults.set(id,result);paintChecks();counts();
   }
  }
 }
 function renderHistory(r){
  recent.replaceChildren();nav.replaceChildren();checkNote.hidden=true;
  if(r.error||!Array.isArray(r.data)){recent.append(minor(L('Evidencija nije dostupna. Provjeri SQL 107 i prijavu.','History unavailable. Check SQL 107 and your session.')));return;}
  if(!r.data.length)recent.append(minor(L('Nema računa za prikaz.','No invoices to show.')));
  for(const x of r.data.slice(0,20)){
   const state=x.withdrawn_at?L('Povučen','Withdrawn'):x.sent_at?L('Dostavljeno','Delivered'):L('Nacrt','Draft');
   const extras=[tag(state,x.withdrawn_at?'':x.sent_at?'good':'warm')];
   const draft=!x.withdrawn_at&&!x.sent_at;
   if(draft){
    checkNote.hidden=false;
    const check=button(L('Provjeri PDF','Check PDF'),()=>checkDraft(x.id));
    check.dataset.probe='';extras.push(check);
   }else probeResults.delete(x.id);
   if(x.sent_at&&!x.withdrawn_at&&'paid_at' in x)
    extras.push(x.paid_at?tag(L('Plaćeno','Paid'),'good'):tag(L('Bez evidentirane uplate','No payment recorded'),'warm'));
   if(!x.withdrawn_at&&!x.paid_at){
    const remove=button(x.sent_at?L('Povuci','Withdraw'):L('Odustani od nacrta','Discard draft'),async()=>{
     if(locked||checking||!window.confirm(x.person+' · '+x.invoice_no+'\n'+L('Povući račun? Već preuzete kopije ostaju na uređajima.','Withdraw this invoice? Previously downloaded copies remain on devices.')))return;
     remove.disabled=true;
     const s=await rpc('igk_rent_withdraw',{p_id:x.id});if(!await foreground())return;
     if(s.error?.message==='RENT_ALREADY_PAID'){
      toast(L('Uplata je već evidentirana. Plaćeni račun nije moguće povući.','Payment already recorded. Paid invoices cannot be withdrawn.'),true);
      void log();void summaryRead();return;
     }
     toast(s.data===true?L('Račun je povučen.','Invoice withdrawn.'):L('Povlačenje nije potvrđeno. Provjeri evidenciju.','Not confirmed. Check history.'),s.data!==true);
     if(s.data===true){const entry=data.find(k=>k.number===x.invoice_no&&k.start===x.period_start);if(entry){entry.sent='';entry.selected=false;entry.error=L('Povučen','Withdrawn');tick.checked=false;draw();}}
     void log();
    });extras.push(remove);
   }
   const line=row(recent,x.person+' · '+eur(x.cents),x.invoice_no+' · '+stamp(x.withdrawn_at||x.sent_at||x.created_at),...extras);
   if(x.paid_at){
    const who=x.cashier?' · '+L('Evidentirao/la ','Recorded by ')+x.cashier:'';
    const details=(x.method==='cash'?L('Gotovina','Cash'):L('Kartica','Card'))+' · '+stamp(x.paid_at)+who;
    line.querySelector('.d-copy').append(minor(details));
   }
   if(draft){
    line.dataset.draft=x.id;
    const output=minor('');output.dataset.result='';output.setAttribute('role','status');
    line.querySelector('.d-copy').append(output);
   }
  }
  paintChecks();
  pages(nav,skip>0,r.data.length>20,d=>{skip+=d*20;void log();},skip/20+1);
 }
 search.oninput=()=>{clearTimeout(logTimer);logTimer=setTimeout(()=>{if(alive()){skip=0;void log();}},300);};
 const update=async (_valid,changes)=>{
  if(['sync','check','rent','people'].some(k=>changes.has(k))){
   await Promise.all([summaryRead(),locked?null:log()]);
  }
 };
 update.checkAccess=queryHistory;
 update.suspend=()=>{
  if(hold||disposed)return;
  hold=new Promise(resolve=>{wake=resolve;});
  clearTimeout(logTimer);logToken++;summaryVersion++;totals.replaceChildren();
  recent.replaceChildren();nav.replaceChildren();
 };
 update.resume=r=>{
  if(disposed)return;
  renderHistory(r);release();void summaryRead();
 };
 update.dispose=()=>{
  disposed=true;probeResults.clear();clearTimeout(logTimer);logToken++;
  pdfs.value='';csv.value='';clear();main.remove();release();
 };
 return update;
};
})();
