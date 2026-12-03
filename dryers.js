(() => {
'use strict';
const I=window.DORM_I18N,T=I.t,tools=window.DORM_TOOLS;
const cfg=window.DRYER_CONFIG, admin=document.body.dataset.role==='reception', $=id=>document.getElementById(id);
const fmt=(d,opts)=>new Intl.DateTimeFormat(I.locale(),{timeZone:'UTC',...opts}).format(new Date(d+'T12:00:00Z'));
const zonedFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:cfg.timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
let minuteCache=-1,partsCache;const parts=()=>{const key=Math.floor(Date.now()/60000);if(key!==minuteCache){minuteCache=key;partsCache=Object.fromEntries(zonedFormatter.formatToParts(new Date()).map(x=>[x.type,x.value]));}return partsCache;};
const today=()=>{const p=parts();return `${p.year}-${p.month}-${p.day}`;};
const plusDays=(d,n)=>{const a=new Date(d+'T12:00:00Z');a.setUTCDate(a.getUTCDate()+n);return a.toISOString().slice(0,10);};
const days=()=>Array.from({length:cfg.bookingDays+1},(_,i)=>plusDays(today(),i));
const minutes=Array.from({length:Math.floor((cfg.endHour-cfg.startHour)*60/cfg.slotMinutes)},(_,i)=>cfg.startHour*60+i*cfg.slotMinutes);
const clock=m=>`${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`, timeRange=m=>`${clock(m)} – ${clock(m+cfg.slotMinutes)}`;
const dateFull=d=>fmt(d,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const started=(d,m)=>{const p=parts(),t=`${p.year}-${p.month}-${p.day}`;return d<t||(d===t&&m<=Number(p.hour)*60+Number(p.minute));}, ended=(d,m)=>m+cfg.slotMinutes===1440?today()>d:started(d,m+cfg.slotMinutes);
const blank=()=>({records:[],outages:[]});
function read(){const raw=localStorage.getItem(cfg.storageKey);if(!raw)return blank();const v=JSON.parse(raw);if(!Array.isArray(v.records)||!Array.isArray(v.outages))throw Error('Neispravni lokalni podaci.');return v;}
const maxSlots=cfg.maxSlotsPerMachinePerDay,studentOwner='demo-student';
let washQuery=new URLSearchParams(location.search).get('wash');
let data=blank(),availableStorage=true,selectedDate=today(),selectedMachine=cfg.machines[0],selectedMinutes=new Set(),manageRecordId=null,period='all',tab=location.hash==='#rezervacije'?'list':'book';
const mine=r=>r.kind==='booking'&&r.owner===studentOwner, outage=(d,m,s=data)=>s.outages.some(o=>o.date===d&&o.machine===m), record=(d,m,t,s=data)=>s.records.find(r=>r.date===d&&r.machine===m&&r.minute===t&&!r.cancelled);
function state(d,m,t,s=data){if(started(d,t))return 'past';const r=record(d,m,t,s);if(r?.kind==='booking')return mine(r)&&!admin?'mine':'booked';if(t<cfg.startHour*60||t+cfg.slotMinutes>cfg.endHour*60)return 'blocked';if(window.DORM_CLOSURES.blockedSlot('dryers',d,t,cfg.slotMinutes)||outage(d,m,s)||r?.kind==='block')return 'blocked';return 'free';}
function policyCopy(){const en=I.language()==='en',label=cfg.canBook?(en?`${cfg.machines.length} machines · ${cfg.slotMinutes} min per slot · ${cfg.bookingDays} days ahead · ${cfg.maxSlotsPerMachinePerDay} slots per machine per day.`:`${cfg.machines.length} uređaja · ${cfg.slotMinutes} min po terminu · ${cfg.bookingDays} dana unaprijed · ${cfg.maxSlotsPerMachinePerDay} termina po uređaju dnevno.`):(en?'Rules pending. New bookings disabled.':'Pravila se provjeravaju. Nove rezervacije nisu dostupne.');const note=document.querySelector('.note:not(#admin-price-note)');if(note)note.textContent=(en?'Local demo. ':'Lokalna demonstracija. ')+label;const rules=document.getElementById('rules-panel');if(rules)rules.textContent=label;const find=document.getElementById('find-first')?.closest('.dorm-first')?.querySelector('p')||document.getElementById('find-first')?.parentElement?.querySelector('p');if(find)find.textContent=en?'Search available machines and dates.':'Pretraži dostupne uređaje i datume.';const price=document.getElementById('admin-price-note');if(price)price.textContent=cfg.priceCents==null?(en?'Price not entered.':'Cijena nije unesena.'):(en?'Listed price: ':'Cijena prema cjeniku: ')+new Intl.NumberFormat(I.locale(),{style:'currency',currency:'EUR'}).format(cfg.priceCents/100)+' · '+(cfg.priceUnit==='slot'?(en?'per 30 min':'po 30 min'):(en?'per cycle':'po ciklusu'))+(en?' · no automatic charge':' · bez automatske naplate');}
window.addEventListener('dorm-language-change',policyCopy);policyCopy();
const stateLabel={free:'Slobodno',booked:'Zauzeto',mine:'Tvoja rezervacija',blocked:'Nedostupno',past:'Prošlo'};
const msg=(text='',error=false)=>{$('status').textContent=T(text);$('status').classList.toggle('error',error);};
const elem=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=T(text);return e;};
function btn(cls,text,click){const b=elem('button',cls,text);b.type='button';b.addEventListener('click',click);return b;}
function refresh(){try{data=read();availableStorage=true;}catch(e){availableStorage=false;msg('Lokalna pohrana nije dostupna. Pokreni aplikaciju preko lokalnog web-poslužitelja.',true);}render();}
async function mutate(fn){if(!availableStorage)throw Error('Lokalna pohrana nije dostupna.');const action=()=>{const current=read();fn(current);localStorage.setItem(cfg.storageKey,JSON.stringify(current));data=current;};await tools.lock(action);}
const id=()=>globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
function addRecord(s,d,m,t,kind,owner,label){const r={module:"dryers",id:id(),date:d,machine:m,minute:t,kind,owner,label,created:new Date().toISOString(),cancelled:null};s.records.push(r);return r;}
function assertFree(s,d,m,t){if(!cfg.canBook)throw Error("Pravila rezerviranja još nisu potvrđena.");if(!days().includes(d)||!cfg.machines.includes(m)||!minutes.includes(t)||state(d,m,t,s)!=='free')throw Error('Termin više nije slobodan. Odaberi drugi termin.');}
const ownerForLabel=label=>{const text=label.normalize('NFKC').trim(),key=text.replace(/\s+/g,' ').toLocaleLowerCase('hr-HR');if(['demo student','demo-student','demo-001'].includes(key))return studentOwner;return /^[a-zA-Z0-9_-]{1,32}$/.test(text)?text.toUpperCase():'reception:'+key;};
const usedCount=(d,m,owner,s=data)=>s.records.filter(r=>r.kind==='booking'&&!r.cancelled&&r.owner===owner&&r.date===d&&r.machine===m).length;
const remaining=()=>Math.max(0,maxSlots-usedCount(selectedDate,selectedMachine,studentOwner));
const chosen=()=>[...selectedMinutes].sort((a,b)=>a-b);
function clearSelection(){selectedMinutes.clear();manageRecordId=null;}
function changeDate(d){if(!days().includes(d))return;selectedDate=d;clearSelection();if(!admin){period='all';chooseDefaultPeriod();}msg();render();}
function changeWeek(dir){const all=days(),idx=all.indexOf(selectedDate),first=Math.floor(idx/7)*7,next=first+dir*7;if(next>=0&&next<all.length)changeDate(all[next]);}
function timeBlocks(ts){const blocks=[];ts.forEach(t=>{const last=blocks.at(-1);if(last&&last[1]===t)last[1]=t+cfg.slotMinutes;else blocks.push([t,t+cfg.slotMinutes]);});return blocks.map(([a,b])=>`${clock(a)} – ${clock(b)}`).join(', ');}
function duration(n){const mins=n*cfg.slotMinutes,h=Math.floor(mins/60),m=mins%60;return [h?`${h} h`:'',m?`${m} min`:''].filter(Boolean).join(' ')||'0 min';}
function assertBatch(s,d,m,ts,owner){if(!ts.length||ts.length>maxSlots||new Set(ts).size!==ts.length)throw Error(`Odaberi od 1 do ${maxSlots} termina.`);ts.forEach(t=>assertFree(s,d,m,t));if(owner&&usedCount(d,m,owner,s)+ts.length>maxSlots)throw Error(`Korisnik može rezervirati najviše ${maxSlots} termina po sušilici dnevno. Preostalo: ${Math.max(0,maxSlots-usedCount(d,m,owner,s))}.`);}
function renderDates(){
 const all=days(),idx=all.indexOf(selectedDate),first=Math.floor(idx/7)*7,week=all.slice(first,first+7);
 $('dates').replaceChildren();$('date-label').textContent=T(dateFull(selectedDate));
 const picker=$('date-picker');picker.min=all[0];picker.max=all.at(-1);picker.value=selectedDate;
 $('prev-week').disabled=first===0;$('next-week').disabled=first+7>=all.length;
 $('date-window').textContent=T(`Danas + ${cfg.bookingDays} dana unaprijed · do ${fmt(all.at(-1),{day:'numeric',month:'long',year:'numeric'}).replace(/\.$/,'')}.`);
 week.forEach(date=>{const b=btn('choice date',undefined,()=>{changeDate(date);$('dates').querySelector('[aria-pressed=true]')?.focus();});b.dataset.date=date;b.setAttribute('aria-pressed',String(date===selectedDate));b.setAttribute('aria-label',T(dateFull(date)));b.append(elem('span','',date===all[0]?'Danas':fmt(date,{weekday:'short'}).replace('.','')),elem('strong','',String(Number(date.slice(-2)))),elem('small','',fmt(date,{month:'short'}).replace('.','')));$('dates').append(b);});
}
function renderMachines(){$('machines').replaceChildren();cfg.machines.forEach(m=>{const off=outage(selectedDate,m),count=minutes.filter(t=>state(selectedDate,m,t)==='free').length;const b=btn('choice machine'+(off?' offline':''),undefined,()=>{if(selectedMachine===m)return;selectedMachine=m;clearSelection();if(!admin){period='all';chooseDefaultPeriod();}msg();render();$('machines').querySelector('[aria-pressed=true]')?.focus();});b.dataset.machine=m;b.setAttribute('aria-pressed',String(m===selectedMachine));b.setAttribute('aria-label',T(`Sušilica ${m}, ${off?'nedostupna':count+' slobodnih termina'}`));b.append($('washer-icon').content.cloneNode(true),elem('strong','',`Sušilica ${m}`),elem('small','',off?'Nedostupna':`Slobodno: ${count}`));$('machines').append(b);});$('machine-pill').textContent=T(`Sušilica ${selectedMachine}`);if(admin){const off=outage(selectedDate,selectedMachine);$('toggle-machine').textContent=T(off?'Vrati sušilicu u rad':'Označi sušilicu nedostupnom');$('toggle-machine').disabled=!availableStorage||!minutes.some(t=>!started(selectedDate,t));}}
const periods=[['all','Cijeli dan',0,1440],['night','00–06',0,360],['morning','06–12',360,720],['afternoon','12–18',720,1080],['evening','18–24',1080,1440]];
const periodNames={all:'Cijeli dan',night:'Noć',morning:'Jutro',afternoon:'Popodne',evening:'Večer'};
const openPeriods=new Set();let allExpanded=false;
function chooseDefaultPeriod(){openPeriods.clear();allExpanded=false;const first=minutes.find(t=>state(selectedDate,selectedMachine,t)==='free');if(first!==undefined){const p=periods.slice(1).find(([, ,a,b])=>first>=a&&first<b);if(p)openPeriods.add(p[0]);}}
function renderPeriods(){const p=$('periods');p.replaceChildren();periods.forEach(([key,label,from,to])=>{const b=btn('choice',admin?label:periodNames[key],()=>{period=key;if(!admin){allExpanded=false;openPeriods.clear();if(key==='all')chooseDefaultPeriod();else openPeriods.add(key);}renderSlots();$('periods').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});});if(!admin&&key!=='all')b.append(elem('small','',`${clock(from)}–${clock(to)}`));b.setAttribute('aria-pressed',String(period===key));b.dataset.period=key;p.append(b);});}
function studentSlot(t){const st=state(selectedDate,selectedMachine,t),picked=selectedMinutes.has(t),b=btn('choice slot',undefined,()=>toggleSlot(t));b.dataset.minute=t;b.dataset.state=st;b.setAttribute('aria-pressed',String(picked));b.setAttribute('aria-label',T(`${timeRange(t)}, ${picked?'Odabrano':stateLabel[st]}`));b.title=T(picked?'Odabrano':stateLabel[st]);b.disabled=!availableStorage||st!=='free';b.append(elem('strong','',timeRange(t)));if(picked){const check=elem('span','slot-check','✓');check.setAttribute('aria-hidden','true');b.append(check);}else if(st==='mine'){const check=elem('span','slot-check','✓');check.setAttribute('aria-hidden','true');b.append(check);}return b;}
function renderCompactSlots(){const parent=$('slots'),track=$('availability-track');track.replaceChildren();const stateCount={free:0,booked:0,blocked:0,mine:0,past:0};Array.from({length:48},(_,i)=>i*30).forEach(t=>{const st=state(selectedDate,selectedMachine,t),picked=selectedMinutes.has(t);stateCount[st]++;const block=elem('span','availability-block');block.dataset.state=st;block.dataset.picked=String(picked);block.title=T(`${timeRange(t)} · ${picked?'Odabrano':stateLabel[st]}`);block.setAttribute('aria-hidden','true');track.append(block);});track.setAttribute('role','img');track.setAttribute('aria-label',T(`Dnevni pregled: ${stateCount.free} slobodnih, ${stateCount.booked+stateCount.blocked} zauzetih ili nedostupnih, ${stateCount.mine} tvojih rezervacija, ${stateCount.past} prošlih, ${selectedMinutes.size} odabranih termina.`));
 const visible=period==='all'?periods.slice(1):periods.filter(p=>p[0]===period);
 visible.forEach(([key,label,from,to])=>{const ts=minutes.filter(t=>t>=from&&t<to),free=ts.filter(t=>state(selectedDate,selectedMachine,t)==='free').length,picked=ts.filter(t=>selectedMinutes.has(t)).length,expanded=openPeriods.has(key);const card=elem('section','period-card'+(expanded?' expanded':''));const toggle=btn('period-toggle',undefined,()=>{if(openPeriods.has(key))openPeriods.delete(key);else{if(!allExpanded)openPeriods.clear();openPeriods.add(key);}allExpanded=period==='all'&&openPeriods.size===4;renderSlots();document.querySelector(`[data-group="${key}"]`)?.focus({preventScroll:true});});toggle.dataset.group=key;toggle.id=`period-toggle-${key}`;toggle.setAttribute('aria-expanded',String(expanded));toggle.setAttribute('aria-controls',`period-content-${key}`);toggle.append(elem('strong','',`${clock(from)} – ${clock(to)}`));if(picked)toggle.append(elem('span','picked-count',`${picked} odabr.`));toggle.append(elem('span','free-count',`${free} slob.`));const arrow=elem('span','machine-chevron');arrow.setAttribute('aria-hidden','true');toggle.append(arrow);const grid=elem('div','period-content');grid.id=`period-content-${key}`;grid.hidden=!expanded;grid.setAttribute('role','region');grid.setAttribute('aria-labelledby',toggle.id);if(expanded)ts.forEach(t=>grid.append(studentSlot(t)));card.append(toggle,grid);parent.append(card);});const all=$('show-all');all.textContent=T(allExpanded?'Sažmi sve':'Prikaži sve');all.setAttribute('aria-pressed',String(allExpanded));$('picked-count').textContent=T(`${selectedMinutes.size} / ${maxSlots}`);
}
function pruneSelection(){
 if(manageRecordId){const t=chosen()[0],r=record(selectedDate,selectedMachine,t);if(!admin||!r||r.id!==manageRecordId||started(selectedDate,t)||outage(selectedDate,selectedMachine))clearSelection();return;}
 const valid=chosen().filter(t=>state(selectedDate,selectedMachine,t)==='free');selectedMinutes=new Set(valid.slice(0,admin?maxSlots:remaining()));
}
function toggleSlot(t){
 const st=state(selectedDate,selectedMachine,t),r=record(selectedDate,selectedMachine,t);
 if(admin&&r&&st!=='past'){
  if(manageRecordId===r.id)clearSelection();else {clearSelection();selectedMinutes.add(t);manageRecordId=r.id;}
 }else if(st==='free'){
  if(manageRecordId)clearSelection();
  if(selectedMinutes.has(t))selectedMinutes.delete(t);
  else if(selectedMinutes.size>=(admin?maxSlots:remaining())){msg('Dosegnut je limit termina za odabranu sušilicu i datum.',true);return;}
  else selectedMinutes.add(t);
 }
 msg();renderSlots();$('slots').querySelector(`[data-minute="${t}"]`)?.focus();
}
function renderSlots(){
 pruneSelection();renderPeriods();$('slots').replaceChildren();
 const off=outage(selectedDate,selectedMachine),ts=chosen(),n=ts.length,used=admin?0:usedCount(selectedDate,selectedMachine,studentOwner),left=admin?maxSlots:Math.max(0,maxSlots-used);
 $('slot-hint').textContent=T(off?'Sušilica je označena nedostupnom za ovaj datum.':`${clock(cfg.startHour*60)} – ${clock(cfg.endHour*60)} · ${minutes.length} termina po ${cfg.slotMinutes} min`);
 $('limit-title').textContent=T(admin?'Odabrani termini (limit po korisniku i sušilici dnevno)':'Dnevni limit za ovu sušilicu');
 $('limit-count').textContent=T(`${Math.min(maxSlots,used+(manageRecordId?0:n))} / ${maxSlots}`);
 $('limit-bar').replaceChildren();for(let i=0;i<maxSlots;i++)$('limit-bar').append(elem('i',i<used?'used':i<used+(manageRecordId?0:n)?'picked':''));
 $('limit-copy').textContent=T(admin?'Kod ručne rezervacije provjerava se i dosadašnji broj termina za unesenu oznaku korisnika.':`Rezervirano: ${used} · Odabrano: ${n} · Preostaje: ${Math.max(0,left-n)}. Najviše ${duration(maxSlots)} na istoj sušilici tijekom jednog dana.`);
 const [, ,from,to]=periods.find(p=>p[0]===period)||periods[0];
 if(!admin)renderCompactSlots();else minutes.filter(t=>t>=from&&t<to).forEach(t=>{
  if(period==='all'&&t%360===0)$('slots').append(elem('div','slot-period-label',`${clock(t)} – ${clock(t+360)}`));
  const st=state(selectedDate,selectedMachine,t),picked=selectedMinutes.has(t);const b=btn('choice slot',undefined,()=>toggleSlot(t));
  b.dataset.minute=t;b.dataset.state=st;b.setAttribute('aria-pressed',String(picked));b.setAttribute('aria-label',T(`${timeRange(t)}, ${picked?'Odabrano':stateLabel[st]}`));
  b.disabled=!availableStorage||(!admin&&st!=='free')||(admin&&(started(selectedDate,t)||off));
  b.append(elem('strong','',timeRange(t)),elem('small','',picked?'Odabrano':stateLabel[st]));$('slots').append(b);
 });
 $('reserve').disabled=!n||!availableStorage;$('clear-selection').disabled=!n;
 $('reserve').textContent=T(manageRecordId?'Upravljaj terminom':admin?'Upravljaj terminima':`Rezerviraj${n?' ('+n+')':' termine'}`);
 $('selection').textContent=T(n?`Sušilica ${selectedMachine} · ${manageRecordId?'Odabrani zapis':n+' od '+maxSlots+' termina · '+duration(n)}`:admin?'Odaberi termine za upravljanje.':left?'Odaberi slobodne termine.':'Dosegnut je dnevni limit za ovu sušilicu.');
 $('selection-detail').textContent=T(n?timeBlocks(ts):admin?'Odabir više termina potvrđuje se odjednom.':'');
 if(admin){let booked=0,free=0,blocked=0;cfg.machines.forEach(m=>minutes.forEach(t=>{if(started(selectedDate,t))return;const st=state(selectedDate,m,t);if(st==='booked')booked++;else if(st==='free')free++;else if(st==='blocked')blocked++;}));$('stat-booked').textContent=T(booked);$('stat-free').textContent=T(free);$('stat-blocked').textContent=T(blocked);}
}
// V1.4: One expandable card per machine, including its reservation history.
const openMachines=new Set(),openMachineHistory=new Set();
function slotTimeline(records,isCurrent){
 const group=elem('div','timeline-dates');
 const byDate=new Map();records.forEach(r=>{if(!byDate.has(r.date))byDate.set(r.date,[]);byDate.get(r.date).push(r);});
 for(const [date,slots] of byDate){
  const section=elem('section','timeline-day');
  const heading=elem('div','timeline-day-heading');
  heading.append(elem('h4','',dateFull(date)),elem('span','',isCurrent?`${duration(slots.length)} · ${slots.length} termina`:`${slots.length} zapisa`));section.append(heading);
  if(isCurrent){const upcoming=slots.filter(r=>!started(r.date,r.minute));if(upcoming.length)heading.append(btn('dorm-action','Dodaj u kalendar',()=>{if(tools.downloadCalendar(upcoming))msg('Kalendar je preuzet. Otvori .ics datoteku za uvoz.');}));}
  const list=elem('ol','timeline');list.setAttribute('aria-label',T(`Termini: ${dateFull(date)}`));
  slots.forEach((r,i)=>{
   const item=elem('li','timeline-item'+(isCurrent?'':' archived'));
   if(isCurrent&&i>0&&slots[i-1].minute+cfg.slotMinutes!==r.minute)item.classList.add('timeline-gap');
   item.dataset.id=r.id;
   const info=elem('div','timeline-info');
   const status=r.cancelled?'Otkazano':!isCurrent?'Završeno':started(r.date,r.minute)?'U tijeku':'Potvrđeno';
   info.append(elem('strong','timeline-time',timeRange(r.minute)),elem('span','state'+(!isCurrent?' gray':''),status));item.append(info);
   if(isCurrent&&!started(r.date,r.minute)){
    const cancel=btn('timeline-cancel secondary danger','Otkaži',()=>askCancel(r));
    cancel.setAttribute('aria-label',T(`Otkaži termin: Sušilica ${r.machine}, ${dateFull(r.date)}, ${timeRange(r.minute)}`));
    cancel.dataset.focusKey='cancel-'+r.id;item.append(cancel);
   }
   list.append(item);
  });section.append(list);group.append(section);
 }
 return group;
}
function renderStudentList(current,past){
 const parent=$('upcoming');
 const focused=parent.contains(document.activeElement)?document.activeElement:null;
 const focusKey=focused?.dataset.focusKey,focusMachine=focused?.closest('[data-machine-card]')?.dataset.machineCard;
 parent.replaceChildren();
 const machines=cfg.machines.filter(m=>current.some(r=>r.machine===m)||past.some(r=>r.machine===m));
 if(!machines.length){
  const e=elem('div','empty');e.append(elem('strong','','Još nema rezervacija'),elem('span','',cfg.canBook?'Slobodne termine možeš pronaći u rasporedu.':I.language()==='en'?'No existing test bookings.':'Nema postojećih testnih rezervacija.'),...(cfg.canBook?[btn('secondary','Otvori raspored',()=>setTab('book'))]:[]));parent.append(e);return;
 }
 const overview=elem('div','machine-list-summary');overview.append(elem('strong','',`Aktivni termini: ${current.length}`),elem('span','',`Ukupno ${duration(current.length)}`));parent.append(overview);
 for(const m of machines){
  const active=current.filter(r=>r.machine===m),archived=past.filter(r=>r.machine===m);
  const card=elem('article','machine-reservation-card');card.dataset.machineCard=m;
  const title=elem('h3','machine-reservation-heading');
  const header=btn('machine-reservation-toggle',undefined,()=>{
   const expanded=header.getAttribute('aria-expanded')==='true';
   if(expanded)openMachines.delete(m);else openMachines.add(m);
   header.setAttribute('aria-expanded',String(!expanded));body.hidden=expanded;
  });header.id=`reservation-toggle-${m}`;header.dataset.focusKey=`machine-${m}`;
  header.setAttribute('aria-expanded',String(openMachines.has(m)));header.setAttribute('aria-controls',`reservation-body-${m}`);
  const description=elem('span','machine-reservation-copy');description.append(elem('strong','',`Sušilica ${m}`));
  description.append(elem('span','machine-reservation-meta',active.length?`${active.length} ${active.length%10===1&&active.length%100!==11?'termin':'termina'} · ${duration(active.length)}`:'Nema aktivnih termina'));
  if(active.length){const next=active[0];description.append(elem('small','machine-reservation-next',`Prvi termin: ${fmt(next.date,{day:'numeric',month:'numeric'})} · ${timeBlocks(active.filter(r=>r.date===next.date).map(r=>r.minute)).split(', ')[0]}`));}
  else description.append(elem('small','machine-reservation-next',`Povijest: ${archived.length} zapisa`));
  const arrow=elem('span','machine-chevron');arrow.setAttribute('aria-hidden','true');
  header.append($('washer-icon').content.cloneNode(true),description,arrow);title.append(header);card.append(title);
  const body=elem('div','machine-reservation-body');body.id=`reservation-body-${m}`;body.hidden=!openMachines.has(m);body.setAttribute('role','region');body.setAttribute('aria-labelledby',header.id);
  if(active.length){body.append(elem('p','timeline-section-title','Rezervirani termini'),slotTimeline(active,true));}
  else body.append(elem('p','timeline-empty','Nema aktivnih rezervacija za ovu sušilicu.'));
  if(archived.length){
   const history=elem('section','machine-history');
   const historyToggle=btn('machine-history-toggle',undefined,()=>{
    const expanded=historyToggle.getAttribute('aria-expanded')==='true';if(expanded)openMachineHistory.delete(m);else openMachineHistory.add(m);
    historyToggle.setAttribute('aria-expanded',String(!expanded));historyContent.hidden=expanded;
   });historyToggle.dataset.focusKey=`history-${m}`;historyToggle.setAttribute('aria-controls',`reservation-history-${m}`);historyToggle.setAttribute('aria-expanded',String(openMachineHistory.has(m)));
   const historyArrow=elem('span','machine-chevron');historyArrow.setAttribute('aria-hidden','true');
   historyToggle.append(elem('span','',`Povijest i otkazano (${archived.length})`),historyArrow);
   const historyContent=elem('div','machine-history-content');historyContent.id=`reservation-history-${m}`;historyContent.hidden=!openMachineHistory.has(m);historyContent.append(slotTimeline(archived,false));
   history.append(historyToggle,historyContent);body.append(history);
  }
  card.append(body);parent.append(card);
 }
 if(focusKey){const target=[...parent.querySelectorAll('[data-focus-key]')].find(e=>e.dataset.focusKey===focusKey)||document.getElementById(`reservation-toggle-${focusMachine}`);target?.focus({preventScroll:true});}
}
function renderList(){const visible=data.records.filter(r=>admin||mine(r)).sort((a,b)=>a.date.localeCompare(b.date)||a.minute-b.minute||a.machine-b.machine);const current=visible.filter(r=>!r.cancelled&&!ended(r.date,r.minute)),past=visible.filter(r=>r.cancelled||ended(r.date,r.minute)).reverse();if(!admin){renderStudentList(current,past);return;}const draw=(parent,records,isCurrent)=>{parent.replaceChildren();if(!records.length){const e=elem('div','empty');e.append(elem('strong','',isCurrent?'Nema nadolazećih rezervacija':'Nema zapisa'),elem('span','',isCurrent?'Slobodne termine možeš pronaći u rasporedu.':'Ovdje se prikazuju završeni i otkazani termini.'));if(isCurrent)e.append(btn('secondary','Otvori raspored',()=>setTab('book')));parent.append(e);return;}records.forEach(r=>{const e=elem('article','reservation');e.dataset.id=r.id;const top=elem('div','reservation-top');top.append(elem('strong','reservation-title',`Sušilica ${r.machine}`),elem('span','state'+(r.cancelled||!isCurrent?' gray':r.kind==='block'?' blocked':''),r.cancelled?'Otkazano':!isCurrent?'Završeno':r.kind==='block'?'Blokirano':started(r.date,r.minute)?'U tijeku':'Potvrđeno'));e.append(top,elem('p','',`${dateFull(r.date)} · ${timeRange(r.minute)}`));if(admin&&r.kind==='booking')e.append(elem('p','',`Testni korisnik: ${r.label}`));if(isCurrent&&!started(r.date,r.minute)){const actions=elem('div','reservation-actions');actions.append(btn('secondary danger',r.kind==='block'?'Odblokiraj termin':'Otkaži rezervaciju',()=>askCancel(r)));e.append(actions);}parent.append(e);});};draw($('upcoming'),current,true);draw($('history'),past,false);}
function render(){if(!cfg.canBook){renderList();return;}if(!days().includes(selectedDate)){selectedDate=today();clearSelection();}renderDates();renderMachines();renderSlots();renderList();renderWashChoices();}
function setTab(t){if(!cfg.canBook)t='list';tab=t;const booking=t==='book';$('book-tab').setAttribute('aria-selected',String(booking));$('list-tab').setAttribute('aria-selected',String(!booking));$('book-tab').tabIndex=booking?0:-1;$('list-tab').tabIndex=booking?-1:0;$('book-panel').hidden=!booking;$('list-panel').hidden=booking;try{history.replaceState(null,'',booking?location.pathname+location.search:'#rezervacije');}catch(e){}render();}
const dialog=$('confirm');let pending=false;
function openDialog(heading,copy,actions,manual=false){$('confirm-title').textContent=T(heading);$('confirm-copy').textContent=T(copy);$('manual-fields').hidden=!manual;$('student-label').value='';$('confirm-error').hidden=true;$('confirm-actions').replaceChildren();actions.forEach(a=>{const b=btn(a.cls||'primary',a.label,async()=>{if(pending)return;pending=true;[...$('confirm-actions').children,$('close-confirm')].forEach(x=>x.disabled=true);try{const result=await a.action();dialog.close();clearSelection();if(result?.tab)setTab(result.tab);else render();msg(result?.message||'Promjena je spremljena.');if(result?.receipt)showReceipt(result.receipt);}catch(e){$('confirm-error').textContent=T(e.message||'Promjenu nije moguće spremiti.');$('confirm-error').hidden=false;try{data=read();}catch{}render();}finally{pending=false;[...$('confirm-actions').children,$('close-confirm')].forEach(x=>x.disabled=false);}});$('confirm-actions').append(b);});if(!dialog.open)dialog.showModal();}

function showReceipt(records){
 let d=$('receipt-dialog');if(!d){d=elem('dialog','dorm-dialog');d.id='receipt-dialog';d.setAttribute('aria-labelledby','receipt-title');document.body.append(d);}d.replaceChildren();const check=elem('div','dorm-receipt-icon','✓');check.setAttribute('aria-hidden','true');const title=elem('h2','','Rezervacija uspješna!');title.id='receipt-title';d.append(check,title,elem('p','dorm-muted','Tvoji termini su spremljeni u demonstracijski raspored.'),elem('div','dorm-receipt-details',tools.group(records).map(tools.blockText).join('\n')+'\n'+T(`Ukupno: ${records.length} termina (${duration(records.length)}).`)),elem('p','dorm-muted','Preuzmi .ics i otvori ga u svom kalendaru. Podsjetnici se dodaju prema tvojim postavkama.'));
 const actions=elem('div','dorm-dialog-actions');actions.append(btn('dorm-action','Dodaj u kalendar',()=>{if(tools.downloadCalendar(records))msg('Kalendar je preuzet. Otvori .ics datoteku za uvoz.');}),btn('dorm-action primary','Otvori moje rezervacije',()=>{d.close();setTab('list');}));d.append(actions);d.showModal();
}

function washBlocks(){
 try{
 const raw=JSON.parse(localStorage.getItem(window.LAUNDRY_CONFIG.storageKey)||'{"records":[]}');
 const slots=raw.records.filter(r=>r.kind==='booking'&&r.owner===studentOwner&&!r.cancelled).map(r=>({machine:r.machine,start:tools.wallEpoch(r.date,r.minute),end:tools.wallEpoch(r.date,r.minute+window.LAUNDRY_CONFIG.slotMinutes),id:r.id})).filter(r=>Number.isFinite(r.start)&&r.end>r.start).sort((a,b)=>a.machine-b.machine||a.start-b.start);
 const groups=[];for(const slot of slots){const last=groups.at(-1);if(last&&last.machine===slot.machine&&slot.start<=last.end){last.end=Math.max(last.end,slot.end);last.ids.push(slot.id);}else groups.push({...slot,ids:[slot.id]});}
 return groups.filter(b=>b.end>Date.now()).sort((a,b)=>a.start-b.start||a.machine-b.machine);
 }catch{return [];}
}
function renderWashChoices(){if(admin)return;const sel=$('wash-booking'),button=$('find-after-wash');if(!sel||!button)return;const previous=sel.value,groups=washBlocks();sel.replaceChildren();const stamp=ms=>new Intl.DateTimeFormat(I.locale(),{timeZone:cfg.timeZone,dateStyle:'short',timeStyle:'short'}).format(ms);for(const b of groups){const opt=document.createElement('option');opt.value=b.id;opt.textContent=`${T('Perilica '+b.machine)} · ${stamp(b.start)} – ${stamp(b.end)}`;sel.append(opt);}if(groups.some(b=>b.id===previous))sel.value=previous;if(washQuery){const match=groups.find(b=>b.ids.includes(washQuery));if(match)sel.value=match.id;washQuery=null;}if(!groups.length){const opt=document.createElement('option');opt.textContent=T('Nema aktivnih ili nadolazećih rezervacija pranja.');sel.append(opt);}$('after-wash-card').hidden=tab!=='book';sel.disabled=!groups.length;button.disabled=!groups.length;}
function findAfterWash(){const group=washBlocks().find(b=>b.id===$('wash-booking').value);if(!group){renderWashChoices();$('after-wash-result').textContent=T('Odabrano pranje više nije dostupno.');return;}findFirst(group.end,true);}

function findFirst(earliest=null,afterWash=false){
 try{data=read();availableStorage=true;}catch{msg('Lokalna pohrana nije dostupna.',true);return;}
 // Chronological search across all machines/dates; daily limit remains enforced.
 const unavailable=new Set(),counts=new Map(),outages=new Set(data.outages.map(o=>`${o.date}/${o.machine}`));for(const r of data.records){if(r.cancelled)continue;const key=`${r.date}/${r.machine}`;unavailable.add(`${key}/${r.minute}`);if(mine(r))counts.set(key,(counts.get(key)||0)+1);}
 for(const d of days())for(const t of minutes){if(started(d,t)||(earliest!==null&&tools.wallEpoch(d,t)<earliest))continue;for(const m of cfg.machines){const key=`${d}/${m}`;if((counts.get(key)||0)>=maxSlots||outages.has(key)||unavailable.has(`${key}/${t}`))continue;selectedDate=d;selectedMachine=m;clearSelection();selectedMinutes.add(t);period='all';allExpanded=false;openPeriods.clear();const group=periods.slice(1).find(([, ,a,b])=>t>=a&&t<b);if(group)openPeriods.add(group[0]);setTab('book');msg(afterWash?'Odabrano nakon pranja. Potvrdi rezervaciju ili odaberi još termina.':'Odabran je prvi slobodan termin. Potvrdi rezervaciju ili odaberi još termina.');if(afterWash){const out=$('after-wash-result');out.textContent=`${T('Pranje završava')}: ${new Intl.DateTimeFormat(I.locale(),{timeZone:cfg.timeZone,dateStyle:'short',timeStyle:'short'}).format(earliest)} · ${T('Sušenje počinje')}: ${dateFull(d)} ${clock(t)} · ${T('Sušilica '+m)}`;}const chosenEl=$('slots').querySelector(`[data-minute="${t}"]`);chosenEl?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});chosenEl?.focus({preventScroll:true});return;}}
 msg(afterWash?'Nema slobodnog termina nakon odabranog pranja u dostupnom razdoblju.':`Nema dostupnih termina u sljedećih ${cfg.bookingDays} dana.`,true);if(afterWash)$('after-wash-result').textContent=T('Nema slobodnog termina nakon odabranog pranja u dostupnom razdoblju.');
}

function askCancel(r){openDialog(r.kind==='block'?'Odblokirati termin?':'Otkazati rezervaciju?',`Sušilica ${r.machine} · ${dateFull(r.date)} · ${timeRange(r.minute)}.`,[{label:r.kind==='block'?'Odblokiraj':'Potvrdi otkazivanje',cls:'secondary danger',action:async()=>{let cancelled;await mutate(s=>{const current=s.records.find(x=>x.id===r.id&&!x.cancelled);if(!current||(!admin&&!mine(current))||started(current.date,current.minute))throw Error('Ovim terminom više nije moguće upravljati.');current.cancelled=new Date().toISOString();cancelled={...current};});if(mine(cancelled))await window.DORM_NOTICES.cancel([cancelled],admin?'reception':'student').catch(e=>console.warn('Notification could not be saved',e));return {message:r.kind==='block'?'Termin je ponovno dostupan.':'Rezervacija je otkazana.'};}}]);}
function askReserve(){if(!cfg.canBook)return;
 const ts=chosen();if(!ts.length)return;const d=selectedDate,m=selectedMachine;
 if(admin&&manageRecordId){const r=record(d,m,ts[0]);if(r&&r.id===manageRecordId)askCancel(r);else{clearSelection();renderSlots();msg('Zapis se u međuvremenu promijenio.',true);}return;}
 const copy=`Sušilica ${m} · ${dateFull(d)}.\n${timeBlocks(ts)}.\nUkupno: ${ts.length} termina (${duration(ts.length)}).`;
 if(admin){openDialog('Upravljanje terminima',copy,[{label:'Upiši rezervaciju',action:async()=>{
  const label=$('student-label').value.trim();if(!label)throw Error('Unesi testnu oznaku korisnika.');const owner=ownerForLabel(label);
  const receipt=[];await mutate(s=>{assertBatch(s,d,m,ts,owner);ts.forEach(t=>receipt.push(addRecord(s,d,m,t,'booking',owner,label)));});if(owner===studentOwner)await window.DORM_NOTICES.confirm(receipt,'reception').catch(e=>console.warn('Notification could not be saved',e));return {message:'Ručna rezervacija svih odabranih termina je spremljena.'};
 }},{label:'Blokiraj odabrane termine',cls:'secondary danger',action:async()=>{
  await mutate(s=>{assertBatch(s,d,m,ts,null);ts.forEach(t=>addRecord(s,d,m,t,'block','reception',''));});return {message:'Odabrani termini su blokirani.'};
 }}],true);}else{openDialog('Potvrdi rezervaciju',copy,[{label:`Potvrdi (${ts.length})`,action:async()=>{
  const receipt=[];await mutate(s=>{assertBatch(s,d,m,ts,studentOwner);ts.forEach(t=>receipt.push(addRecord(s,d,m,t,'booking',studentOwner,'Demo student')));});openMachines.add(m);await window.DORM_NOTICES.confirm(receipt).catch(e=>console.warn('Notification could not be saved',e));return {message:`Spremljeno: ${ts.length} termina (${duration(ts.length)}).`,tab:'list',receipt};
 }}]);}
}
function askOutage(){const d=selectedDate,m=selectedMachine,off=outage(d,m);openDialog(off?'Vratiti sušilicu u rad?':'Označiti sušilicu nedostupnom?',`Sušilica ${m} · ${dateFull(d)}. ${off?'Slobodni termini ponovno će biti dostupni.':'Svi preostali slobodni termini bit će nedostupni za taj datum.'}`,[{label:off?'Vrati u rad':'Označi nedostupnom',action:async()=>{await mutate(s=>{if(!days().includes(d)||!minutes.some(t=>!started(d,t)))throw Error('Datum više nije dostupan.');if(outage(d,m,s)!==off)throw Error('Dostupnost sušilice je u međuvremenu promijenjena.');if(off)s.outages=s.outages.filter(o=>o.date!==d||o.machine!==m);else{if(s.records.some(r=>r.kind==='booking'&&!r.cancelled&&r.date===d&&r.machine===m&&!ended(d,r.minute)))throw Error('Sušilica ima aktivne rezervacije. Prvo ih riješi u evidenciji.');s.outages.push({date:d,machine:m});}});return {message:off?'Sušilica je vraćena u rad.':'Sušilica je označena nedostupnom.'};}}]);}
$('prev-week')?.addEventListener('click',()=>changeWeek(-1));$('next-week')?.addEventListener('click',()=>changeWeek(1));$('date-picker').addEventListener('change',()=>{if(days().includes($('date-picker').value))changeDate($('date-picker').value);else {msg(`Datum mora biti između današnjeg dana i ${cfg.bookingDays} dana unaprijed.`,true);renderDates();}});$('clear-selection').addEventListener('click',()=>{clearSelection();msg();renderSlots();});$('reserve').addEventListener('click',askReserve);$('toggle-machine')?.addEventListener('click',askOutage);$('close-confirm').addEventListener('click',()=>dialog.close());dialog.addEventListener('cancel',e=>{if(pending)e.preventDefault();});$('book-tab').addEventListener('click',()=>setTab('book'));$('list-tab').addEventListener('click',()=>setTab('list'));
document.querySelector('.tabs').addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?'book':e.key==='End'?'list':tab==='book'?'list':'book';setTab(next);$(next+'-tab').focus();}});
if(!admin){
 $('find-first')?.addEventListener('click',()=>findFirst());$('find-after-wash')?.addEventListener('click',findAfterWash);$('wash-booking')?.addEventListener('change',()=>{$('after-wash-result').textContent='';});
 $('show-all').addEventListener('click',()=>{period='all';allExpanded=!allExpanded;openPeriods.clear();if(allExpanded)periods.slice(1).forEach(p=>openPeriods.add(p[0]));renderSlots();});
 $('rules-toggle').addEventListener('click',()=>{const show=$('rules-panel').hidden;$('rules-panel').hidden=!show;$('rules-toggle').setAttribute('aria-expanded',String(show));});
 try{data=read();}catch{}chooseDefaultPeriod();
}
window.addEventListener('dorm-language-change',()=>{msg();render();});
window.addEventListener('storage',e=>{if(e.key===cfg.storageKey||e.key===window.LAUNDRY_CONFIG.storageKey||e.key===null)refresh();});window.addEventListener('dorm-closures-change',refresh);window.addEventListener('pageshow',refresh);window.addEventListener('focus',refresh);let closureStamp='';setInterval(()=>{let k='';try{k=JSON.stringify(window.DORM_CLOSURES.upcoming().map(x=>[x.id,Date.now()>=x.start]));}catch{}if(k!==closureStamp){closureStamp=k;if(!dialog.open)refresh();}},2000);setInterval(()=>{if(!dialog.open)refresh();},60000);if(!cfg.canBook){
 const notice=document.createElement('section');notice.className='panel';notice.id='residence-pending-machine';
 const draw=()=>{notice.textContent=I.language()==='en'?'Booking rules for this residence are not confirmed. New bookings are disabled. Existing local test bookings can still be viewed or cancelled.':'Pravila rezerviranja ovog naselja još nisu potvrđena. Nove rezervacije su isključene; postojeće lokalne testne rezervacije možeš pregledati ili otkazati.';};draw();window.addEventListener('dorm-language-change',draw);
 document.querySelector('.tabs')?.after(notice);
 for(const selector of ['#book-tab','.dorm-quick-actions','#after-wash-card','.rules-footer','.note','#book-panel'])document.querySelectorAll(selector).forEach(e=>{e.hidden=true;e.style.setProperty('display','none','important');});
 $('book-tab').disabled=true;
 $('list-panel').querySelector('.hint').textContent=I.language()==='en'?'Existing test bookings only.':'Samo postojeće testne rezervacije.';
}setTab(tab);refresh();
})();
