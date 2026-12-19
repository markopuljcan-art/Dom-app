/* V2.3.6: authenticated IGK dryer bookings, cancellation, timer and calendar export. Derived from V2.2.6 laundry; no changes to the laundry controller. */
(()=>{'use strict';
window.createDomDryerBooking=function(api){
 const {$,L,el,btn,put,wall,add,dateFmt,clock,rpc,query}=api;
 const limit=6,days=30,labels={free:['Slobodno','Available'],booked:['Zauzeto','Booked'],mine:['Moja rezervacija','My booking'],blocked:['Nedostupno','Unavailable'],past:['Prošlo','Past']};
 let day=null,machine=null,period=-1,all=false,rows=[],counts=new Map(),picked=new Set(),opened=new Map(),request=0,listRequest=0,loading=true,busy=false,searching=false,valid=false,notice=null,operation=null;
 let openList=/[?&]tab=rezervacije(?:&|$)/.test(window.location?.search||'');
 const live=()=>api.ready()&&api.account()?.role==='student'&&api.account()?.residenceId==='igk'&&document.body.dataset.restoredView==='dryers'&&document.body.dataset.site==='igk'&&document.body.dataset.role==='student';
 const timer=window.createDomDryerTimer?.(api,()=>tab(true));
 const safe=(n,s)=>n===request&&s===api.serial()&&live();
 const tr=(a)=>L(...a);
 const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
 const timeRange=m=>`${clock(m)}–${clock(m+30)}`;
 const mine=()=>counts.get(machine)||0;
 const selected=()=>[...picked].sort((a,b)=>a-b);
 const currentRows=()=>rows.filter(x=>x.machine_number===machine);
 const canPick=()=>live()&&valid&&!loading&&!busy&&!searching;
 const today=()=>wall().date;
 const message=(hr,en,kind='info')=>{notice={hr,en,kind};showNotice();};
 function showNotice(){const x=$('status');if(!x)return;x.textContent=notice?L(notice.hr,notice.en):'';x.dataset.kind=notice?.kind||'info';}
 function errorMessage(e){const code=String(e?.message||'');const map={SLOT_ALREADY_BOOKED:['Netko je u međuvremenu rezervirao termin. Odaberi drugi.','Someone has booked that slot. Choose another.'],DAILY_LIMIT_REACHED:['Dosegnut je dnevni limit od 6 termina za ovu sušilicu.','The daily limit of 6 slots for this dryer has been reached.'],ACTIVITY_CLOSED:['Sušilice su nedostupne u odabranom terminu.','The dryers are closed during a selected slot.'],MACHINE_UNAVAILABLE:['Sušilica je trenutačno nedostupna.','The dryer is unavailable.'],SLOT_NOT_AVAILABLE:['Termin je već počeo ili više nije dostupan.','The slot has started or is no longer available.'],DATE_OUT_OF_RANGE:['Datum više nije u dopuštenom rasponu.','The date is outside the booking window.'],ACCESS_DENIED:['Račun nema pravo rezerviranja.','This account cannot make bookings.'],ACTIVITY_NOT_AVAILABLE:['Sušilice nisu dostupne za rezerviranje.','Dryer booking is unavailable.'],RULES_NOT_CONFIGURED:['Pravila sušilica nisu dostupna.','Dryer rules are not configured.'],INVALID_MACHINE:['Odabrana sušilica nije dostupna.','The selected dryer is unavailable.'],INVALID_SELECTION:['Odabir termina nije valjan.','The selected slots are invalid.'],INVALID_SLOT:['Odabrani termin nije valjan.','A selected slot is invalid.']};
  for(const [k,v] of Object.entries(map))if(code.includes(k))return {copy:v,definite:true};
  return {copy:['Potvrda rezervacije nije primljena. Provjeri Moje rezervacije prije novog pokušaja.','Booking confirmation was not received. Check My bookings before trying again.'],definite:false};
 }
 function clampDay(d){return /^\d{4}-\d{2}-\d{2}$/.test(d||'')&&d>=today()&&d<=add(today(),days)?d:today();}
 function drawDates(){day=clampDay(day);const first=Math.floor(Math.round((Date.parse(day+'T12:00Z')-Date.parse(today()+'T12:00Z'))/86400000)/7)*7;const p=$('date-picker');p.min=today();p.max=add(today(),days);p.value=day;p.disabled=busy||searching;put('date-label',dateFmt(day,{dateStyle:'full'}));put('date-window',L('Rezervacije do '+dateFmt(p.max),'Book through '+dateFmt(p.max)));$('prev-week').disabled=busy||searching||first===0;$('next-week').disabled=busy||searching||first+7>days;const g=$('dates');g.replaceChildren();for(let i=first;i<=Math.min(first+6,days);i++){const d=add(today(),i),b=btn('choice date','',()=>changeDay(d));b.disabled=busy||searching;b.dataset.date=d;b.setAttribute('aria-pressed',String(day===d));b.append(el('span','',i===0?L('Danas','Today'):dateFmt(d,{weekday:'short'})),el('strong','',Number(d.slice(-2))),el('small','',dateFmt(d,{month:'short'})));g.append(b);}}
 function drawMachines(){const g=$('machines');g.replaceChildren();for(const id of [...new Set(rows.map(x=>x.machine_number))].sort((a,b)=>a-b)){const n=rows.filter(x=>x.machine_number===id&&x.status==='free').length,b=btn('choice machine','',()=>{if(busy||searching||loading)return;machine=id;picked.clear();opened.clear();drawMachines();drawSlots();});b.disabled=busy||searching||loading;b.dataset.machine=id;b.setAttribute('aria-pressed',String(id===machine));b.append($('washer-icon').content.cloneNode(true),el('strong','',L('Sušilica ','Dryer ')+id),el('small','',`${L('Slobodno','Free')}: ${n}`));g.append(b);}}
 function summary(){const n=selected().length,used=mine(),available=valid&&!loading&&machine!=null;put('picked-count',String(n));put('limit-count',available?`${used+n}/${limit}`:'—');put('selection-detail',n?selected().map(timeRange).join(', '):'');put('limit-copy',available?L(`${used} već rezervirano, ${n} odabrano od 6.`,` ${used} already booked, ${n} selected out of 6.`):'');const bar=$('limit-bar');bar.replaceChildren();for(let i=0;i<limit;i++)bar.append(el('i',available&&i<used?'used':available&&i<used+n?'picked':''));$('reserve').disabled=!canPick()||n===0||used+n>limit;$('clear-selection').disabled=busy||searching||n===0;$('find-first').disabled=!live()||busy||loading;$('first-duration').disabled=!live()||busy||searching||loading;put('find-first',searching?L('Prekini','Stop'):L('Pronađi termin','Find a slot'));
  put('reserve',busy&&operation==='booking'?L('Spremanje…','Saving…'):L('Rezerviraj termine','Book slots'));put('clear-selection',L('Poništi','Clear'));
  put('selection',busy?(operation==='cancel'?L('Otkazivanje termina…','Cancelling your slot…'):L('Rezervacija se sprema u bazu.','Saving your booking.')):loading?L('Učitavanje dostupnosti…','Loading availability…'):!valid?L('Rezerviranje nije dostupno dok ne učitamo raspored i tvoj limit.','Booking is disabled until schedule and your limit are loaded.'):used>=limit?L('Dosegnut je dnevni limit za ovu sušilicu.','Daily limit reached for this dryer.'):n?L(`${n} termina · ${n*30} min · Sušilica ${machine}`,`${n} slots · ${n*30} min · Dryer ${machine}`):L('Odaberi slobodne termine.','Select available slots.'));
 }
 function drawSlots(){const a=currentRows(),g=$('slots'),track=$('availability-track'),ps=$('periods');g.replaceChildren();track.replaceChildren();ps.replaceChildren();put('machine-pill',machine==null?'—':L('Sušilica ','Dryer ')+machine);put('slot-hint',L('Dostupnost prema rasporedu · 30 min','Availability from the schedule · 30 min'));if(a.length){for(const [title,i] of [[L('Cijeli dan','All day'),-1],[L('Noć','Night'),0],[L('Jutro','Morning'),1],[L('Popodne','Afternoon'),2],[L('Večer','Evening'),3]]){const b=btn('choice',title,()=>{if(busy||searching||loading)return;period=i;opened.clear();drawSlots();});b.disabled=busy||searching||loading;b.setAttribute('aria-pressed',String(i===period));ps.append(b);}for(const x of a){const b=el('span','availability-block');b.dataset.state=x.status;b.dataset.picked=String(picked.has(x.slot_minute));b.title=timeRange(x.slot_minute)+' · '+tr(labels[x.status]||['Nema podataka','Unknown']);track.append(b);}
  const visible=period===-1?[0,1,2,3]:[period],first=visible.find(i=>a.some(x=>Math.floor(x.slot_minute/360)===i&&x.status==='free'));
  for(const i of visible){const r=a.filter(x=>Math.floor(x.slot_minute/360)===i),card=el('section','period-card expanded'),content=el('div','period-content'),toggle=btn('period-toggle','',()=>{content.hidden=!content.hidden;opened.set(i,!content.hidden);toggle.setAttribute('aria-expanded',String(!content.hidden));});toggle.append(el('strong','',`${clock(i*360)} – ${clock((i+1)*360)}`),el('span','free-count',`${r.filter(x=>x.status==='free').length} ${L('slob.','free')}`),el('span','machine-chevron'));content.hidden=opened.has(i)?!opened.get(i):period===-1&&!all&&i!==first&&!r.some(x=>picked.has(x.slot_minute));toggle.setAttribute('aria-expanded',String(!content.hidden));
   for(const x of r){const b=btn('choice slot','',()=>{if(!canPick()||x.status!=='free')return;if(picked.has(x.slot_minute))picked.delete(x.slot_minute);else if(mine()+picked.size<limit)picked.add(x.slot_minute);drawSlots();});b.dataset.state=x.status;b.dataset.minute=String(x.slot_minute);b.disabled=!canPick()||x.status!=='free'||(!picked.has(x.slot_minute)&&mine()+picked.size>=limit);b.setAttribute('aria-pressed',String(picked.has(x.slot_minute)));b.setAttribute('aria-label',timeRange(x.slot_minute)+' · '+tr(labels[x.status]||['Nema podataka','Unknown']));b.append(el('strong','',timeRange(x.slot_minute)),el('small','restored-slot-label',tr(labels[x.status]||['Nema podataka','Unknown'])));if(picked.has(x.slot_minute))b.append(el('span','slot-check','✓'));content.append(b);}
   card.append(toggle,content);g.append(card);}
 }
 $('show-all').disabled=busy||searching||loading;put('show-all',all?L('Sažmi sve','Collapse all'):L('Prikaži sve','Show all'));$('show-all').setAttribute('aria-pressed',String(all));summary();}
 async function daily(d){const a=api.account();return Promise.all([rpc('machine_availability',{p_activity:'dryers',p_date:d}),query('machine_reservations','machine_number,slot_minute',q=>q.eq('student_id',a.id).eq('activity_code','dryers').eq('booking_date',d).is('cancelled_at',null).limit(100))]);}
 function accept(r,b){rows=[];counts=new Map();valid=false;try{earliestRun(r,b,1);rows=r.data;for(const x of b.data)counts.set(x.machine_number,(counts.get(x.machine_number)||0)+1);valid=true;}catch{rows=[];counts.clear();}const ids=[...new Set(rows.map(x=>x.machine_number))];if(!ids.includes(machine))machine=ids[0]??null;}
 async function load(keepNotice=false){const n=++request,s=api.serial();day=clampDay(day);const d=day;searching=false;loading=true;valid=false;rows=[];counts.clear();picked.clear();if(!keepNotice)notice=null;showNotice();drawDates();drawMachines();drawSlots();const [r,b]=await daily(d);if(!safe(n,s)||d!==day)return;accept(r,b);loading=false;if(!valid&&!keepNotice)message('Nije moguće učitati raspored ili dnevni limit. Osvježi stranicu za novi pokušaj.','Unable to load schedule or daily limit. Refresh the page to try again.','error');else if(!valid&&keepNotice){const previous=notice;message((previous?.hr||'')+' Nije moguće osvježiti raspored.',(previous?.en||'')+' Unable to refresh schedule.','error');}drawDates();drawMachines();drawSlots();}
 function changeDay(d){if(!live()||busy||searching)return;day=clampDay(d);opened.clear();picked.clear();void load();}
 function closeDialog(){const dlg=$('confirm');if(dlg?.open)dlg.close();}
 function confirm(){if(!canPick()||picked.size===0||mine()+picked.size>limit)return;const d=day,m=machine,minutes=selected(),s=api.serial(),n=request,dlg=$('confirm');put('confirm-title',L('Potvrdi rezervaciju','Confirm booking'));put('confirm-copy',`${L('Sušilica','Dryer')} ${m} · ${dateFmt(d)} · ${minutes.map(timeRange).join(', ')} (${minutes.length*30} min)`);$('manual-fields').hidden=true;$('confirm-error').hidden=true;const a=$('confirm-actions');a.replaceChildren(btn('primary',L('Potvrdi','Confirm'),()=>{closeDialog();if(safe(n,s)&&d===day&&m===machine&&canPick()&&minutes.join(',')===selected().join(','))void submit(d,m,minutes);}));put('close-confirm',L('Natrag','Back'));$('close-confirm').onclick=closeDialog;if(!dlg.open)dlg.showModal();}
 async function submit(d,m,minutes){if(!canPick()||busy||!minutes.length)return;busy=true;operation='booking';const account=api.account().id;notice=null;showNotice();drawDates();drawMachines();drawSlots();let r;try{r=await api.write({p_activity:'dryers',p_machine:m,p_date:d,p_minutes:minutes});}catch(error){r={error};}const ok=!r?.error&&Array.isArray(r?.data)&&r.data.length===minutes.length&&r.data.every(x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x));
  if(api.account()?.id===account){if(ok)notice={hr:`Rezervacija potvrđena: sušilica ${m}, ${minutes.length} termina.`,en:`Booking confirmed: dryer ${m}, ${minutes.length} slots.`,kind:'success'};else {const msg=errorMessage(r?.error);notice={hr:msg.copy[0],en:msg.copy[1],kind:msg.definite?'error':'warning'};}picked.clear();}
  busy=false;operation=null;if(live()&&api.account().id===account){showNotice();void timer?.refresh();await load(true);if(ok)void api.refreshUnread();if(!$('list-panel').hidden)void refreshList();}}
 const isFuture=x=>Number.isFinite(Date.parse(x.starts_at))&&Date.parse(x.starts_at)>Date.now();
 const listSafe=(n,s,id)=>live()&&n===listRequest&&s===api.serial()&&api.account()?.id===id&&!$('list-panel').hidden;
 async function dryerBookings(){
  const a=api.account(),result=[];const pageSize=100,seq=api.serial(),listDay=today();
  // Stable paging covers all 930 possible live slots in the configured booking window.
  for(let offset=0;offset<10000;offset+=pageSize){
   if(!live()||api.serial()!==seq||api.account()?.id!==a.id)return {error:new Error('SESSION_CHANGED')};
   const r=await query('machine_reservations','id,activity_code,machine_number,booking_date,slot_minute,starts_at,cancelled_at',q=>q.eq('student_id',a.id).eq('activity_code','dryers').is('cancelled_at',null).gte('booking_date',listDay).order('starts_at').order('id').range(offset,offset+pageSize-1));
   if(r.error||!Array.isArray(r.data))return {error:r.error||new Error('INVALID_RESPONSE')};
   result.push(...r.data);if(r.data.length<pageSize)return {data:result};
  }
  return {error:new Error('LIST_TOO_LARGE')};
 }
 function drawList(h,r,n,s,id){
  h.replaceChildren();if(r.error||!Array.isArray(r.data)){h.append(el('p','restored-muted',L('Nije moguće učitati rezervacije. Pokušaj ponovno.','Unable to load your bookings. Try again.')),btn('secondary',L('Osvježi','Refresh'),()=>{if(listSafe(n,s,id)&&!busy)void refreshList();}));return;}
  const now=Date.now(),seen=new Set(),allRows=r.data.filter(x=>x.activity_code==='dryers'&&x.cancelled_at==null&&uuid(x.id)&&Number.isFinite(Date.parse(x.starts_at))&&!seen.has(x.id)&&seen.add(x.id)),a=allRows.filter(x=>Date.parse(x.starts_at)+1800000>now);
  if(!a.length){h.append(el('p','empty',L('Nema nadolazećih rezervacija.','No upcoming bookings.')));return;}
  const groups=new Map();for(const x of a){const key=x.booking_date+'|'+x.machine_number;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(x);}
  for(const slots of groups.values()){
   const x=slots[0],card=el('article','reservation dryer-booking-group'),top=el('div','reservation-top'),copy=el('div');copy.append(el('strong','reservation-title',L('Sušilica ','Dryer ')+x.machine_number),el('p','',dateFmt(x.booking_date,{dateStyle:'full'})));top.append(copy,el('span','state',L(slots.length+(slots.length===1?' termin':' termina'),slots.length+(slots.length===1?' slot':' slots'))));card.append(top);
   const starts=new Map();if(window.DomDryerCalendar&&allRows.length===r.data.length){try{for(const r of window.DomDryerCalendar.runs(allRows.filter(b=>b.booking_date===x.booking_date&&b.machine_number===x.machine_number))){const firstVisible=r.slots.find(b=>Date.parse(b.starts_at)+1800000>now);if(firstVisible)starts.set(firstVisible.id,r);}}catch{/* Invalid data must not produce a calendar event. */}}
   for(const b of slots){const run=starts.get(b.id);
    if(run){const tools=el('div','da-dryer-calendar-run'),feedback=el('p','da-dryer-calendar-feedback');feedback.setAttribute('role','status');const exportButton=btn('secondary da-dryer-calendar-export',L('Dodaj u kalendar','Add to calendar'),()=>{
        if(!listSafe(n,s,id)||busy||searching)return;
        try{window.DomDryerCalendar.download(run.slots,L('hr','en')==='en');feedback.dataset.kind='info';feedback.textContent=L('Otvori preuzetu .ics datoteku u kalendaru.','Open the downloaded .ics file in your calendar.');}catch{feedback.dataset.kind='error';feedback.textContent=L('Izvoz nije uspio. Osvježi rezervacije i pokušaj ponovno.','Export failed. Refresh bookings and try again.');}
    });exportButton.disabled=busy||searching;tools.append(el('strong','',clock(run.slots[0].slot_minute)+'–'+clock(run.slots.at(-1).slot_minute+30)+' · '+run.slots.length*30+' min'),exportButton);card.append(tools,feedback);}
    const row=el('div','dryer-booking-row'),time=el('div','dryer-booking-time');time.append(el('strong','',timeRange(b.slot_minute)));row.append(time);
    if(isFuture(b)){const cancel=btn('secondary danger dryer-cancel',L('Otkaži termin','Cancel slot'),()=>{if(listSafe(n,s,id)&&!busy&&!searching)confirmCancel(b,n,s,id);});cancel.disabled=busy||searching;cancel.setAttribute('aria-label',L('Otkaži termin ','Cancel slot ')+timeRange(b.slot_minute)+' · '+dateFmt(b.booking_date)+' · '+L('Sušilica ','Dryer ')+b.machine_number);row.append(cancel);}
    else{time.append(el('small','restored-muted',L('Termin je započeo','Slot has started')));row.append(el('span','state gray',L('U tijeku','In progress')));}
    card.append(row);
   }h.append(card);
  }
 }
 async function refreshList(){const n=++listRequest,s=api.serial(),id=api.account()?.id;const h=$('upcoming');h.replaceChildren(el('p','restored-muted',L('Učitavanje…','Loading…')));const r=await dryerBookings();if(listSafe(n,s,id))drawList(h,r,n,s,id);}
 function confirmCancel(x,n,s,id){
  if(!listSafe(n,s,id)||busy||searching||!uuid(x.id))return;
  if(!isFuture(x)){message('Termin je već započeo i više ga nije moguće otkazati.','This slot has already started and cannot be cancelled.','warning');void refreshList();return;}
  const dlg=$('confirm');put('confirm-title',L('Otkaži termin?','Cancel this slot?'));put('confirm-copy',`${L('Sušilica','Dryer')} ${x.machine_number} · ${dateFmt(x.booking_date)} · ${timeRange(x.slot_minute)}\n${L('Otkazat će se samo ovaj termin. Ostale rezervacije ostaju nepromijenjene.','Only this slot will be cancelled. Your other bookings stay unchanged.')}`);$('manual-fields').hidden=true;$('confirm-error').hidden=true;$('confirm-actions').replaceChildren(btn('secondary danger dryer-confirm-cancel',L('Da, otkaži termin','Yes, cancel slot'),()=>{closeDialog();if(listSafe(n,s,id)&&!busy&&!searching)void submitCancel(x,n,s,id);}));put('close-confirm',L('Zadrži rezervaciju','Keep booking'));$('close-confirm').onclick=closeDialog;if(!dlg.open)dlg.showModal();
 }
 async function submitCancel(x,n,s,id){
  if(!listSafe(n,s,id)||busy||searching)return;
  if(!isFuture(x)){message('Termin je već započeo i više ga nije moguće otkazati.','This slot has already started and cannot be cancelled.','warning');void refreshList();return;}
  busy=true;operation='cancel';notice=null;showNotice();listRequest++;$('upcoming').replaceChildren(el('p','restored-muted',L('Otkazivanje termina…','Cancelling your slot…')));drawDates();drawMachines();drawSlots();
  let r;try{r=await api.cancel({p_id:x.id});}catch(error){r={error};}
  const ok=!r?.error&&r?.data===true,code=String(r?.error?.message||'');
  if(api.account()?.id===id){if(ok)notice={hr:`Termin ${timeRange(x.slot_minute)} na sušilici ${x.machine_number} je otkazan.`,en:`Slot ${timeRange(x.slot_minute)} on dryer ${x.machine_number} was cancelled.`,kind:'success'};
   else if(code.includes('BOOKING_NOT_AVAILABLE'))notice={hr:'Termin više nije moguće otkazati. Možda je već počeo ili je otkazan.',en:'The slot can no longer be cancelled. It may have started or been cancelled.',kind:'warning'};
   else if(code.includes('ACCESS_DENIED'))notice={hr:'Račun nema pravo otkazivanja.',en:'This account cannot cancel bookings.',kind:'error'};
   else notice={hr:'Potvrda otkazivanja nije primljena. Provjeri osvježeni popis rezervacija prije novog pokušaja.',en:'Cancellation confirmation was not received. Check the refreshed booking list before trying again.',kind:'warning'};}
  busy=false;operation=null;if(live()&&api.account()?.id===id){showNotice();void timer?.refresh();await load(true);if(live()&&api.account()?.id===id){if(!$('list-panel').hidden)void refreshList();if(ok)void api.refreshUnread();}}
 }
 function tab(list){if(!live()||busy||searching)return;$('book-panel').hidden=list;$('list-panel').hidden=!list;$('book-tab').setAttribute('aria-selected',String(!list));$('list-tab').setAttribute('aria-selected',String(list));listRequest++;if(list)void refreshList();}
 // The RPC only books slots on one date and one machine. Never propose a
 // cross-midnight run or treat a failed day's response as an empty day.
 function earliestRun(r,b,wanted){
  if(r?.error||b?.error||!Array.isArray(r?.data)||!Array.isArray(b?.data))throw Error('READ_FAILED');
  const free=new Map(),used=new Map(),seen=new Set();
  for(const x of b.data){if(!Number.isInteger(x.machine_number)||x.machine_number<1||x.machine_number>5||!Number.isInteger(x.slot_minute)||x.slot_minute<0||x.slot_minute>1410||x.slot_minute%30!==0)throw Error('INVALID_COUNT');used.set(x.machine_number,(used.get(x.machine_number)||0)+1);}
  // IGK's currently confirmed configuration: five dryers, 48 slots per day.
  for(const x of r.data){const m=x.machine_number,t=x.slot_minute,key=m+':'+t;
   if(!Number.isInteger(m)||m<1||m>5||!Number.isInteger(t)||t<0||t>1410||t%30!==0||!Object.hasOwn(labels,x.status)||seen.has(key))throw Error('INVALID_SCHEDULE');
   seen.add(key);if(!free.has(m))free.set(m,new Set());if(x.status==='free')free.get(m).add(t);
  }
  if(seen.size!==5*48)throw Error('INCOMPLETE_SCHEDULE');
  for(let t=0;t+wanted*30<=1440;t+=30){for(let m=1;m<=5;m++){
   if((used.get(m)||0)+wanted>limit)continue;
   const minutes=Array.from({length:wanted},(_,i)=>t+i*30);
   if(minutes.every(v=>free.get(m).has(v)))return {m,minutes};
  }}return null;
 }
 async function findFirst(){
  if(!live()||busy||loading)return;
  if(searching){++request;searching=false;message('Pretraživanje je prekinuto.','Search cancelled.');await load(true);return;}
  const wanted=Number($('first-duration').value)/30;if(!Number.isInteger(wanted)||wanted<1||wanted>limit){message('Odaberi trajanje sušenja od 30 do 180 minuta.','Select a duration from 30 to 180 minutes.','warning');return;}
  if(!$('list-panel').hidden)tab(false);closeDialog();
  const n=++request,s=api.serial(),base=today();searching=true;picked.clear();notice=null;drawDates();drawMachines();drawSlots();
  let found=null,failed=false,rolled=false;
  for(let i=0;i<=days;i++){
   if(!safe(n,s))return;if(today()!==base){rolled=true;break;}
   const d=add(base,i);message(`Tražim ${wanted*30} min · ${dateFmt(d)} (${i+1}/${days+1})…`,`Searching for ${wanted*30} min · ${dateFmt(d)} (${i+1}/${days+1})…`);
   try{const [r,b]=await daily(d);if(!safe(n,s))return;if(today()!==base){rolled=true;break;}const candidate=earliestRun(r,b,wanted);if(candidate){found={d,...candidate,r,b};break;}}
   catch{failed=true;break;}
  }
  if(!safe(n,s))return;searching=false;
  if(found){day=found.d;machine=found.m;period=-1;opened.clear();accept(found.r,found.b);picked=new Set(found.minutes);for(const t of found.minutes)opened.set(Math.floor(t/360),true);
   const range=clock(found.minutes[0])+'–'+clock(found.minutes.at(-1)+30);
   message(`Prvi slobodan termin: ${dateFmt(day)} · Sušilica ${machine} · ${range} (${wanted*30} min). Termini su označeni. Potvrdi rezervaciju ako ti odgovaraju.`,`First available slot: ${dateFmt(day)} · Dryer ${machine} · ${range} (${wanted*30} min). Slots selected. Confirm the booking if suitable.`,'success');
   drawDates();drawMachines();drawSlots();
  }else{
   if(rolled)message('Datum se promijenio tijekom pretraživanja. Pokreni novu pretragu.','The date changed during the search. Start a new search.','warning');
   else if(failed)message('Pretraživanje nije uspjelo. Ne možemo potvrditi najraniji termin. Pokušaj ponovno.','Search failed. We cannot confirm the earliest slot. Try again.','error');
   else message(`Nema ${wanted*30} min uzastopnih slobodnih termina unutar sljedećih 30 dana i tvog dnevnog limita.`,`No ${wanted*30}-minute continuous opening within the next 30 days and your daily limit.`);
   await load(true);
  }
 }
 function hide(){timer?.stop();request++;listRequest++;searching=false;valid=false;loading=true;picked.clear();$('upcoming')?.replaceChildren();closeDialog();}
 async function render(){if(!live())return;timer?.start();document.body.classList.remove('restored-readonly');day=clampDay(day);closeDialog();$('date-picker').onchange=e=>changeDay(e.target.value);$('prev-week').onclick=()=>changeDay(add(day,-7)<today()?today():add(day,-7));$('next-week').onclick=()=>changeDay(add(day,7)>add(today(),days)?add(today(),days):add(day,7));$('show-all').onclick=()=>{if(busy||searching||loading)return;all=!all;period=-1;opened.clear();drawSlots();};$('find-first').onclick=findFirst;$('clear-selection').onclick=()=>{if(!busy){picked.clear();drawSlots();}};$('reserve').onclick=confirm;$('book-tab').onclick=()=>tab(false);$('list-tab').onclick=()=>tab(true);put('book-tab',L('Rezerviraj termin','Book a slot'));put('list-tab',L('Moje rezervacije','My bookings'));put('dryer-calendar-link',L('Sve rezervacije i kalendar','All bookings and calendar'));put('dryer-calendar-copy',L('Dodavanje u kalendar preuzima .ics datoteku. Ako naknadno otkažeš termin, ukloni ga i iz osobnog kalendara.','Add to calendar downloads an .ics file. If you cancel a booking later, remove it from your personal calendar too.'));if($('dryer-list-refresh')){$('dryer-list-refresh').textContent=L('Osvježi','Refresh');$('dryer-list-refresh').onclick=()=>{if(live()&&!busy&&!searching&&!$('list-panel').hidden)void refreshList();};}put('dryer-list-hint',L('Otkazivanje je moguće do početka termina.','You can cancel a slot until it starts.'));put('first-title',L('Prvi slobodan termin','First available slot'));put('first-hint',L('Pretraži svih pet sušilica od danas do 30 dana unaprijed.','Search all five dryers from today through 30 days ahead.'));put('first-duration-label',L('Trajanje sušenja','Drying duration'));put('find-first',L('Pronađi termin','Find a slot'));put('dryer-live-note',L('Buduće termine možeš pojedinačno otkazati u kartici Moje rezervacije.','Cancel individual future slots in My bookings.'));put('rules-copy',L('Pet sušilica · 30-minutni termini · do 30 dana unaprijed · najviše 6 termina po sušilici dnevno. Baza potvrđuje pravila i dostupnost.','Five dryers · 30-minute slots · up to 30 days ahead · max 6 slots per dryer per day. The database validates rules and availability.'));if($('rules-toggle'))$('rules-toggle').onclick=()=>{const p=$('rules-panel');p.hidden=!p.hidden;$('rules-toggle').setAttribute('aria-expanded',String(!p.hidden));};await load(!!notice);if(live()&&openList&&!busy){openList=false;tab(true);}else if(live()&&!$('list-panel').hidden)void refreshList();}
 async function liveUpdate(own=false){
 if(!live()||busy||searching||loading||$('confirm')?.open)return false;
 const d=day,s=api.serial(),n=request;
 if(clampDay(day)!==d){await load();return true;}
 const result=await daily(d);
 if(!safe(n,s)||d!==day||busy||searching||loading||$('confirm')?.open)return false;
 const selectedMachine=machine;
 const prev=JSON.stringify(rows),used=mine(),original=picked.size;
 accept(...result);
 if(!valid){drawMachines();drawSlots();throw Error('MACHINE_SCHEDULE');}
 const available=new Set(currentRows().filter(x=>x.status==='free').map(x=>x.slot_minute));
 if(selectedMachine!==machine)picked.clear();
 for(const x of selected())if(!available.has(x)||picked.size+mine()>limit)picked.delete(x);
 if(original!==picked.size)message('Dio odabira više nije dostupan. Provjeri preostale termine.','Some selected slots are no longer available. Review your selection.','warning');
 if(prev!==JSON.stringify(rows)||used!==mine()||original!==picked.size){
   const f=document.activeElement?.dataset?.minute;
   drawMachines();drawSlots();
   if(f!=null)Array.from($('slots').querySelectorAll('button')).find(b=>b.dataset.minute===f)?.focus({preventScroll:true});
 }
 if(own){void timer?.refresh();if(!$('list-panel').hidden)await refreshList();}
 return true;
}
return {render,hide,liveUpdate,currentDay:()=>day};

};
})();
