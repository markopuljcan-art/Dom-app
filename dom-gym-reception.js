/* Dormsy V2.4.8.19 · IGK gym reception.
 * dom-restored owns the authenticated client, scoped SELECTs, private
 * subscription, reconnect and fallback. Never subscribe from the planner. */
(()=>{
'use strict';
const svg={"walk": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M15 20v-1a6 5 0 0 0-12 0v1M9 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 1 1 0-7M19 8v7m-3.5-3.5h7\"/></svg>", "pay": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM3 10h18M7 15h3\"/></svg>", "calendar": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM3 10h18M8 3v4m8-4v4m-4 6v5m-2.5-2.5h5\"/></svg>", "clock": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 1 1 0-19M12 6.5V12l3.5 2\"/></svg>", "users": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M15 20v-1a6 5 0 0 0-12 0v1M9 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 1 1 0-7M15 4a3.5 3.5 0 0 1 0 7M17 14a5 5 0 0 1 4 5v1\"/></svg>", "x": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M6 6l12 12M6 18 18 6\"/></svg>", "check": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 13l5 5L20 6\"/></svg>", "swap": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 8h16l-4-4M20 16H4l4 4\"/></svg>", "gauge": "<svg viewBox=\"0 0 82 82\" aria-hidden=\"true\"><circle cx=\"41\" cy=\"41\" r=\"36\"/><circle class=\"arc\" id=\"arc\" cx=\"41\" cy=\"41\" r=\"36\" pathLength=\"100\"/></svg>", "gymcard": "<svg class=\"gymcard\" viewBox=\"0 0 68 54\" aria-hidden=\"true\">\n   <g transform=\"rotate(-11 32 28)\"><rect x=\"4\" y=\"6\" width=\"53\" height=\"35\" rx=\"7\" fill=\"#adb4bd\"/><path d=\"M4 13h53v6H4z\" fill=\"#747e8a\"/></g>\n   <rect x=\"9\" y=\"13\" width=\"56\" height=\"37\" rx=\"7\" fill=\"#4b5561\"/>\n   <path d=\"M9 35Q40 52 65 21v22q0 7-7 7H16q-7 0-7-7Z\" fill=\"#343c46\"/><g stroke=\"#fff\" stroke-width=\"2.6\"><path d=\"M27 32h20m-16-5v10m-4-8v6m16-8v10m4-8v6\"/></g>\n   </svg>", "help": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M9.3 9a2.8 2.8 0 1 1 4.5 2.2Q12 12.4 12 14m0 3h.01\"/></svg>", "cash": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"2\" y=\"5\" width=\"20\" height=\"14\" rx=\"2.5\"/><path d=\"M2 9a4 4 0 0 0 4-4M2 15a4 4 0 0 1 4 4M22 9a4 4 0 0 1-4-4m4 10a4 4 0 0 0-4 4\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></svg>"};
window.createDomGymReception=function(api){
 const {L,el,btn,wall,add,dateFmt,stamp,clock,query,rpc,write}=api;
 let gen=0,serial,host,actor,rosterCache,desk,view,timer,toastTimer,modal,reviewActor;
 let reading=false,busy=false,stale=true,uncertain=false,minuteKey='',lastRead=0;
 const node=(tag,cls,...kids)=>{const a=el(tag,cls);a.append(...kids);return a;};
 const identify=(a,id)=>{a.id=id;return a;};
 // Only compiled SVG constants are parsed as markup. Names and database
 // values are rendered exclusively through text nodes.
 const icon=k=>{const a=el('span','gp-static');a.innerHTML=svg[k];return a.firstChild;};
 const button=(cls,label,fn,k)=>{
  const a=btn(cls,'',()=>{if(a.isConnected&&!a.disabled&&!busy&&current())fn();});
  if(k)a.append(icon(k));a.append(el('span','',label));return a;
 };
  const live=()=>api.ready()&&api.account()?.role==='reception'&&api.account()?.residenceId==='igk';
  const uid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
 const ok=r=>r&&!r.error&&Array.isArray(r.data);
 const cash=x=>new Intl.NumberFormat(L('hr-HR','en-IE'),{style:'currency',currency:'EUR'}).format(x/100);
 const kind=x=>x==='month'?L('Članarina','Membership'):L('Jednokratno','Single session');
 const method=x=>x==='cash'?L('Gotovina','Cash'):L('Kartica','Card');
  const errors={MEMBERSHIP_ALREADY_PAID:['Članarina još vrijedi.','Membership is still valid.'],SINGLE_ALREADY_PAID:['Postoji neiskorištena jednokratna uplata.','An unused single payment already exists.'],ACCESS_DENIED:['Nemaš ovlasti.','Access denied.'],GYM_NOT_AVAILABLE:['Teretana nije dostupna.','Gym unavailable.'],GYM_RULES_NOT_CONFIGURED:['Pravila nisu potvrđena.','Rules not configured.'],STUDENT_NOT_AVAILABLE:['Student nije aktivan ili nije iz ovog doma.','Student is inactive or outside this residence.'],BOOKING_NOT_AVAILABLE:['Rezervacija više nije dostupna.','Booking is no longer available.'],ARRIVAL_OUTSIDE_SLOT:['Dolazak je izvan rezerviranog termina ili je teretana zatvorena.','Arrival outside the booked slot or gym closed.'],GYM_CAPACITY_REACHED:['Kapacitet je popunjen.','Capacity reached.'],PAYMENT_REQUIRED:['Nema valjane uplate.','Valid payment required.'],RESIDENCE_CARD_REQUIRED:['Potvrdi preuzimanje domske iskaznice.','Confirm residence card custody.'],ACCESS_CARD_CONFIRMATION_REQUIRED:['Potvrdi izdavanje kartice teretane.','Confirm gym access card issue.'],ACCESS_CARD_NOT_RETURNED:['Kartica teretane nije vraćena.','Gym access card not returned.'],ACCESS_CARD_STATE_INVALID:['Stanje kartice nije valjano.','Invalid access card state.'],OTHER_STUDENTS_STILL_INSIDE:['Drugi studenti su još unutra.','Other students are still inside.'],ACCESS_CARD_ALREADY_RETURNED:['Kartica je već vraćena.','Card already returned.'],ACTIVITY_CLOSED:['Teretana je zatvorena.','Gym is closed.'],OUTSTANDING_ACTIVITIES:['Student još ima aktivna zaduženja. Iskaznica se ne smije vratiti.','The student still has outstanding activities. Do not return the residence ID.'],PHYSICAL_CONFIRMATION_REQUIRED:['Potrebna je potvrda fizičkog povrata iskaznice.','Physical confirmation of the residence ID return is required.'],CUSTODY_NOT_OPEN:['Iskaznica više nije u otvorenoj evidenciji. Provjeri stanje.','This custody record is no longer open. Check the current records.']};
 Object.assign(errors,{STUDENT_ALREADY_INSIDE:['Student je već evidentiran u teretani.','Student is already checked in.'],USE_EXISTING_BOOKING:['Student ima aktualnu rezervaciju. Potvrdi dolazak za nju.','Student has a current booking. Check in using that booking.'],DATE_OUT_OF_RANGE:['Rezervacija je moguća samo danas i dva dana unaprijed.','Bookings are available today and two days ahead.'],INVALID_SLOT:['Neispravan termin ili trajanje.','Invalid time or duration.'],GYM_CLOSED:['Teretana je zatvorena u tom terminu.','Gym is closed during that slot.'],SLOT_IN_PAST:['Termin je već počeo. Odaberi sljedeći slobodan termin.','Slot has already started. Select the next available slot.'],DAILY_LIMIT_REACHED:['Dosegnuto je dnevno ograničenje treninga.','Daily workout limit reached.'],OVERLAPPING_BOOKING:['Student već ima rezervaciju u tom terminu.','Student already has an overlapping booking.'],
 GYM_CARD_STATE_CHANGED:['Stanje kartice se promijenilo. Provjeri osvježene podatke.','Card state changed. Check refreshed data.'],GYM_CARD_NOT_IN_USE:['Kartica trenutačno nije u uporabi.','Card is not currently in use.'],STUDENT_NOT_INSIDE:['Student više nije evidentiran u teretani.','Student is no longer recorded as present.'],CONFIRMATION_REQUIRED:['Potrebna je potvrda lokacije.','Location confirmation required.'],INVALID_CARD_LOCATION:['Neispravna lokacija kartice.','Invalid card location.'],NOTE_REQUIRED:['Potrebna je napomena.','A note is required.'],INVALID_GYM_OPERATION:['Neispravan događaj ili opis.','Invalid event or description.'],OVERLAPPING_CLOSURE:['Zatvaranje se preklapa s postojećim.','Closure overlaps an existing closure.'],INVALID_CLOSURE:['Neispravan interval zatvaranja.','Invalid closure interval.'],INVALID_RECURRENCE:['Neispravno ponavljanje.','Invalid recurrence.'],CLOSURE_NOT_ALLOWED:['Zatvaranje nije dopušteno.','Closure not allowed.'],CLOSURE_ALREADY_ENDED:['Zatvaranje je već završilo.','Closure already ended.'],CLOSURE_NOT_FOUND_OR_STALE:['Pravilo više nije dostupno.','Closure rule no longer available.'],INVALID_OCCURRENCE:['Termin više nije valjan.','Occurrence no longer valid.']});
 function verifyCustody(custody,openCustody){
 const units=x=>(typeof x==='number'||typeof x==='string'&&/^\d+$/.test(x))&&Number.isSafeInteger(Number(x))&&Number(x)>=0;
 return ok(custody)&&ok(openCustody)&&custody.data.length===openCustody.data.length&&new Set(custody.data.map(x=>x.custody_id)).size===custody.data.length&&new Set(custody.data.map(x=>x.student_id)).size===custody.data.length&&custody.data.every(x=>uid(x.custody_id)&&uid(x.student_id)&&openCustody.data.some(y=>y.id===x.custody_id&&y.student_id===x.student_id&&y.returned_at===null)&&units(x.outstanding_units)&&typeof x.needs_verification==='boolean'&&Array.isArray(x.obligations)&&x.obligations.every(z=>typeof z.activity_code==='string'&&units(z.remaining)&&Number(z.remaining)>0)&&x.obligations.reduce((a,z)=>a+Number(z.remaining),0)===Number(x.outstanding_units)&&x.status===(Number(x.outstanding_units)===0?'ready':'held'));
 }
  // Stable pagination, with a hard cap that fails closed instead of silently omitting rows.
 async function all(table,cols,filter){let data=[];for(let i=0;i<50;i++){const r=await query(table,cols,q=>filter(q).order('id').range(i*200,i*200+199));if(!ok(r)||r.data.length>200)return {error:true};data.push(...r.data);if(r.data.length<200)return new Set(data.map(x=>x.id)).size===data.length?{data}:{error:true};}return{error:true};}
 
 // Daily operations. Only scoped invalidations travel over Realtime.
 Object.assign(errors,{
  GYM97_CHANGED:['Stanje se promijenilo. Ponovno provjeri podatke.','Records changed. Review them again.'],
  GYM97_KEY:['Provjeri karticu teretane i tko je drži.','Verify the gym card and holder.'],
  GYM97_CUSTODY:['Provjeri zaduženja domske iskaznice.','Verify residence ID obligations.'],
  GYM97_OLDER:['Za dolazak prije nadogradnje potreban je ručni pregled.','Earlier arrivals require manual review.'],
  GYM97_LINKED:['Uplata je povezana s rezervacijom. Storno je zaustavljen.','Payment linked to a booking. Reversal blocked.'],
  GYM97_REASON:['Provjeri razlog i potvrde.','Review the reason and confirmations.'],
  GYM97_CONFIRM:['Pregledaj obračun i potvrdi primopredaju.','Review the totals and confirm handover.'],
  GYM97_DEPENDENCY:['Storno nije moguć zbog povezanih zapisa.','Related records prevent reversal.']
 });
 const needsSQL=()=>L('Provjeri je li instaliran SQL 98 i je li prijavljena recepcija IGK.','Check SQL 98 and IGK reception access.');
 const locTime=t=>new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Zagreb',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(t));
 const timeDate=t=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zagreb',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t));
 const reasonText=k=>L(...({cleaning:['Čišćenje','Cleaning'],maintenance:['Održavanje','Maintenance'],fault:['Kvar','Fault'],other:['Privremeno zatvoreno','Temporarily closed']}[k]||['Zatvoreno','Closed']));
 function operating(w,now){
  const events=desk.schedule;
  const label=L('Zatvoreno','Closed');
  const ongoing=events?.filter(x=>Date.parse(x.starts_at)<=now&&Date.parse(x.ends_at)>now)||[];
  let reason=label,until=0;
  if(ongoing.length){
   reason=reasonText(ongoing[0].reason);
   until=Math.max(...ongoing.map(x=>Date.parse(x.ends_at)));
   for(const c of events)if(Date.parse(c.starts_at)<=until)until=Math.max(until,Date.parse(c.ends_at));
   reason+=L(' do ',' until ')+(timeDate(until)===w.date?locTime(until):stamp(new Date(until).toISOString()));
  }else if(desk.c.card_held&&!desk.present.length)reason=L('Čeka se povrat kartice','Waiting for gym card');
  else if(w.minute<360&&events){
   const atSix=events.some(x=>timeDate(x.starts_at)===w.date&&locTime(x.starts_at)<='06:00'&&(timeDate(x.ends_at)!==w.date||locTime(x.ends_at)>'06:00'));
   reason=atSix?label+' · '+L('stanka u 06:00','closure at 06:00'):label+L(' do 06:00',' until 06:00');
  }
  const lines=[];
  const minutes=desk.present.map(b=>Math.floor((now-Date.parse(b.ends_at))/60000)).filter(n=>n>=0);
  if(minutes.length===1)lines.push(L('Termin je istekao. Provjeri izlazak i povrat domske iskaznice.','A session has ended. Check departure and ID return.'));
  else if(minutes.length>1)lines.push(L((minutes.length<5?'Istekla su '+minutes.length+' termina.':'Isteklo je '+minutes.length+' termina.')+' Provjeri izlaske i povrat domskih iskaznica.',minutes.length+' sessions have ended. Check departures and ID returns.'));
  const next=events?.find(e=>Date.parse(e.starts_at)>now&&Date.parse(e.starts_at)<=now+600000&&timeDate(e.starts_at)===w.date);
  if(desk.present.length&&!stopped()){
   if(!desk.o.is_open||ongoing.length||w.minute<360)lines.push(reason+' · '+L('Provjeri tko je još unutra.','Check who is still inside.'));
   else if(next||w.minute>=1430)lines.push((next?reasonText(next.reason)+L(' u ',' at ')+locTime(next.starts_at):L('Zatvaranje u 24:00','Closing at 24:00'))+L(' · Provjeri izlazak i karticu teretane.',' · Check departures and gym card.'));
  }
  const message=lines.join(' ');
  view.alert.hidden=!message||!fresh();
  if(view.alert.textContent!==message)view.alert.textContent=message;
  return reason;
 }
 function moreMenu(){
  const sig=JSON.stringify(desk.ops?.events);
  const m=open(L('Radnje recepcije','Reception tools'),()=>sig===JSON.stringify(desk.ops?.events));
  const box=el('div','gx-menu');
  function option(key,title,desc,fn){
   const a=button('gx-action',title,fn);a.dataset.tool=key;
   if((uncertain&&['fix','void','pause','issues'].includes(key))||(!desk.ops&&['pause','issues'].includes(key)))a.disabled=true;
   a.append(el('small','',desc));box.append(a);
  }
  option('shift',L('Obračun i primopredaja','Shift totals and handover'),L('Gotovina, kartice, prisutni i poruka za sljedeću smjenu.','Cash, card payments, students and shift note.'),shiftView);
  option('lookup',L('Provjeri članarinu','Check membership'),L('Do kada vrijedi članarina i je li dostupan jedan trening.','Expiry and unused single workout.'),()=>studentForm('lookup'));
  const pause=notices().find(e=>regular(e.kind));
  option('pause',pause?L('Završi stanku','End break'):L('Privremeno zatvori','Pause gym entry'),
   pause?caseTitle(pause.kind)+' · '+untilText(pause):L('Kvar, čišćenje ili druga izvanredna stanka.','Equipment fault, cleaning or an unscheduled break.'),()=>pause?finishCase(pause):newCase('pause'));
  option('issues',L('Problemi s karticama','Card issues'),L('Prijavi nestanak kartice teretane ili problem s domskom.','Report a missing gym card or a residence ID issue.'),cardCases);
  option('void',L('Storniraj uplatu','Reverse payment'),L('Ispravi pogrešnu uplatu uz obrazloženje.','Reverse an incorrect entry with a reason.'),()=>studentForm('void'));
  option('fix',L('Ispravi dolazak','Correct check-in'),L('Samo za osobu pogrešno evidentiranu kao prisutnu.','Only for someone checked in by mistake.'),fixList);
  if(uncertain)m.body.append(hint(L('Prije novih izmjena provjeri je li prethodna radnja spremljena.','Verify the previous action before making changes.')));
  m.body.append(box);
 }
 function textField(title,limit,placeholder){
  const input=el('textarea','gx-text');input.rows=2;input.maxLength=limit;input.placeholder=placeholder;
  return {input,label:node('label','',title,input)};
 }
 function explain(m,affirm,caption,submit,initial=true){
  const reason=textField(L('Razlog ispravka','Reason for correction'),300,L('Opiši pogrešku u najmanje 5 znakova','Describe the error in at least 5 characters'));
  const checks=affirm.map(check);
  const a=confirmBtn(caption,()=>{
   if(!ready()||!enabled()||!m.valid())return invalid();
   submit(reason.input.value.trim());
  },'alert');
  const ready=()=>initial&&!uncertain&&reason.input.value.trim().replace(/\s+/g,' ').length>=5&&reason.input.value.length<=300&&checks.every(x=>x.field.checked);
  const sync=()=>{a.disabled=!ready();};
  reason.input.oninput=sync;checks.forEach(c=>c.field.onchange=sync);sync();
  m.body.append(reason.label,...checks.map(c=>c.label),a);
 }
 function fixList(){
  const m=open(L('Ispravi dolazak','Correct check-in'));
  m.refresh=()=>{
   const list=el('div','gx-menu');
   m.body.replaceChildren(hint(L('Odaberi pogrešno evidentiranu osobu. Za završeni trening koristi Izlazak.','Select the mistaken entry. Use Check out for a real visit.')),list);
   if(!desk.present.length)list.append(hint(L('Nema aktivnih dolazaka.','No active visits.')));
   for(const b of desk.present){
    const a=button('gx-action',person(b.student_id),()=>fixArrival(b));
    a.append(el('small','',[meta(b.student_id),tsOK(b.started_at)?stamp(b.started_at):''].filter(Boolean).join(' · ')));
    a.disabled=!byId(b.student_id)||!tsOK(b.started_at);list.append(a);
   }
  };
  m.refresh();
 }
 function fixArrival(b){
  const key=desk.key,id=b.student_id,hold=desk.holds.get(id),last=desk.present.length===1;
  const valid=()=>key===desk.key&&desk.present.some(x=>x.id===b.id&&x.student_id===id&&x.started_at===b.started_at)&&
    desk.holds.get(id)?.custody_id===hold?.custody_id&&!desk.holds.get(id)?.needs_verification;
  const m=open(L('Poništi pogrešan dolazak','Undo incorrect check-in'),valid);
  m.body.append(badge(id),hint(stamp(b.started_at)));
  if(!hold||hold.needs_verification||desk.links.get(b.id)!==hold.custody_id){
   m.body.append(hint(L('Prvo provjeri zaduženje domske iskaznice.','Verify the residence ID first.')));return;
  }
  if(!last&&(!desk.holder||desk.holder===id)){
   m.body.append(hint(L('Prvo evidentiraj kod koga je kartica teretane. Zatim ponovno otvori ispravak.','Record the new cardholder before correcting the visit.')),
    button('soft confirm',L('Predaj karticu','Hand over card'),()=>handover()));return;
  }
  m.body.append(hint(L('Još važeća prethodna rezervacija vratit će se u Dolaske. Ulazak bez rezervacije se poništava. Ostala zaduženja ostaju otvorena.','An unexpired original booking returns to Arrivals. A walk-in is cancelled. Shared obligations stay open.')));
  explain(m,[L('Ova osoba nije trenirala. Provjerio/la sam domsku i sva njezina zaduženja.','This student did not train. I checked the ID and all obligations.'),
    L('Ako je domska bila zadržana samo zbog ove pogreške, sada je kod studenta.','If held solely due to this error, the student has the ID back.'),
    last?L('Kartica teretane je na recepciji.','The gym card is at reception.'):L('Kartica teretane je kod osobe ','Gym card held by ')+person(desk.holder)+'.'],
   L('Poništi dolazak','Undo check-in'),reason=>commit('igk_correct_gym_arrival',
    {p_booking:b.id,p_student:id,p_started:b.started_at,p_custody:hold.custody_id,p_holder:desk.holder,p_event:desk.v.latest_event_id,p_last:last,p_key_back:last,p_id_checked:true,p_reason:reason},
    L('Dolazak ispravljen. Provjeri stanje kartica.','Check-in corrected. Verify cards.'),x=>x===b.id));
 }
 async function recentPayments(id){
  const r=await query('gym_payments','id,student_id,kind,amount_cents,paid_at,method',q=>q.eq('student_id',id).order('paid_at',{ascending:false}).limit(12));
  if(!ok(r)||r.data.some(p=>!uid(p.id)||p.student_id!==id||!tsOK(p.paid_at)||!['cash','card'].includes(p.method)||!['month','single'].includes(p.kind)||!Number.isSafeInteger(p.amount_cents)))failed();
  if(!r.data.length)return [];
  const links=await all('gym_bookings','id,payment_id',q=>q.eq('student_id',id).in('payment_id',r.data.map(p=>p.id)));
  if(!ok(links))failed();
  const used=new Set(links.data.map(b=>b.payment_id));
  return r.data.map(p=>({...p,linked:used.has(p.id)}));
 }
 function voidPayment(p){
  const m=open(L('Potvrda storna','Confirm reversal'),()=>byId(p.student_id)?.active);
  const detail=[stamp(p.paid_at),kind(p.kind),method(p.method),cash(p.amount_cents)].join(' · ');
  m.body.append(badge(p.student_id),el('p','gx-detail',detail),
    hint(L('Dormsy premješta zapis u arhivu i ukida pravo iz te uplate. Novac se ne vraća automatski. Za pogrešan način plaćanja nakon storna upiši točnu uplatu.','Archiving the payment removes its entitlement. Handle refunds separately. For a wrong method, re-enter the correct payment after reversal.')));
  let version=0;
  m.refresh=async()=>{
   const ticket=++version;
   let found;
   try{found=(await recentPayments(p.student_id)).find(a=>a.id===p.id);}catch{}
   if(modal!==m||ticket!==version||busy)return;
   if(!found||found.linked||found.paid_at!==p.paid_at)invalid();
  };
  explain(m,[L('Provjerio/la sam iznos i riješio/la eventualni povrat novca.','I checked the amount and handled any refund.')],
   L('Storniraj ','Reverse ')+cash(p.amount_cents),reason=>commit('igk_void_gym_payment',
    {p_payment:p.id,p_student:p.student_id,p_at:p.paid_at,p_reason:reason,p_settled:true},
    L('Uplata stornirana i arhivirana.','Payment reversed and archived.'),x=>x===p.id));
 }
 function voidResults(fields,rows){
  const title=L('Zadnje uplate · najviše 12','Latest payments · up to 12');
  fields.replaceChildren(el('h3','gx-heading',title));
  if(!rows.length)fields.append(hint(L('Nema evidentiranih uplata.','No payments found.')));
  const list=el('div','gx-menu');
  for(const p of rows){
   const a=button('gx-action',kind(p.kind)+' · '+cash(p.amount_cents)+' · '+method(p.method),()=>voidPayment(p));
   a.disabled=p.linked;
   a.append(el('small','',stamp(p.paid_at)+(p.linked?L(' · Vezano uz rezervaciju',' · Linked to booking'):L(' · Otvori storno',' · Review reversal'))));
   list.append(a);
  }
  fields.append(list);
 }
 function membership(fields,data){
  const until=data.until;
  fields.replaceChildren(
   node('div','gx-info',el('strong','',L('Mjesečna članarina','Monthly membership')),
    el('p','',data.month&&until?L('Vrijedi zaključno s ','Valid through ')+dateFmt(add(until,-1)):L('Nema aktivne članarine.','No active membership.'))),
   node('div','gx-info',el('strong','',L('Jednokratni trening','Single workout')),
    el('p','',data.single?L('Dostupan jedan trening od 120 min.','One unused 120-minute session.'):L('Nema slobodne jednokratne uplate.','No unused single payment.'))));
 }

 function totalsBlock(t){
  const block=el('div','gx-totals');
  const pair=(a,b)=>block.append(node('div','gx-sum',el('span','',a),el('strong','',b)));
  pair(L('Gotovina','Cash'),cash(t.cash-t.cash_void));
  pair(L('Kartice','Card payments'),cash(t.card-t.card_void));
  pair(L('Ukupno nakon storna','Total after reversals'),cash(t.cash+t.card-t.cash_void-t.card_void));
  block.append(el('small','',L('Broj uplata ','Payments ')+t.payments+L(' · Broj storna ',' · Reversals ')+t.voids));
  if(t.voids)block.append(el('small','',L('Stornirano u smjeni · gotovina ','Reversed this shift · cash ')+cash(t.cash_void)+L(' · kartice ',' · card ')+cash(t.card_void)));
  return block;
 }
 function shiftView(){
  const m=open(L('Obračun i primopredaja','Shift totals and handover'));
  const box=el('div'),form=el('div');
  const note=textField(L('Poruka sljedećoj smjeni (neobavezno)','Note to next shift (optional)'),500,
    L('Npr. Provjeriti povrat kartice na kraju treninga.','For example, check the gym card at the end of the session.'));
  const ack=check(L('Provjerio/la sam iznose, prisutne i kartice. Predajem smjenu.','I checked totals, attendance and cards. Hand over my shift.'));
  let currentShift=null,prevSig='',version=0;
  const submit=confirmBtn(L('Zaključi i otvori novu smjenu','Close shift and start next'),()=>{
   if(!currentShift||!ack.field.checked||!enabled())return;
   commit('igk_handover_gym',{p_expected:currentShift,p_note:note.input.value.trim(),p_confirmed:true},
     L('Smjena predana. Novi obračun je otvoren.','Handover complete. A new shift is open.'),uid);
  });
  form.append(note.label,ack.label,submit);form.hidden=true;
  ack.field.disabled=uncertain;ack.field.onchange=()=>{submit.disabled=!currentShift||!ack.field.checked||uncertain;};
  const loading=L('Učitavanje smjene…','Loading shift…');
  box.append(hint(loading));m.body.append(box,form);
  const checkTotals=t=>t&&['cash','card','cash_void','card_void','payments','voids'].every(k=>Number.isSafeInteger(t[k])&&t[k]>=0);
  m.refresh=async()=>{
   const ticket=++version;
   const reply=await rpc('igk_gym_shift');
   if(modal!==m||ticket!==version||busy)return;
   const cur=reply.data?.current,prev=reply.data?.previous;
   if(reply.error||!cur||!uid(cur.id)||!tsOK(cur.opened)||!checkTotals(cur.totals)||!Array.isArray(cur.present)||
      !Array.isArray(cur.ids)||!cur.key||!Object.hasOwn(locNames,cur.key.location)||
      cur.present.some(x=>!uid(x.student)||!tsOK(x.ends))||cur.ids.some(x=>!uid(x.student))||
      (prev&&(!tsOK(prev.closed)||!tsOK(prev.opened)||!checkTotals(prev.totals)))){
    form.hidden=true;prevSig='';currentShift=null;ack.field.checked=false;
    box.replaceChildren(hint(L('Obračun nije dostupan. ','Shift unavailable. ')+needsSQL()),button('soft',L('Ponovi','Retry'),()=>m.refresh()));return;
   }
   const sig=JSON.stringify(reply.data);
   if(sig===prevSig)return;
   const newShift=currentShift&&cur.id!==currentShift.id;
   if(newShift)note.input.value='';
   if(prevSig)m.problem.textContent=newShift?L('Drugi uređaj već je predao smjenu.','Another desk handed over the shift.'):L('Podaci su promijenjeni. Provjeri novi obračun.','Records changed. Review the new totals.');
   prevSig=sig;currentShift=cur;ack.field.checked=false;submit.disabled=true;
   form.hidden=uncertain;box.replaceChildren();
   if(uncertain)box.append(hint(L('Pregled bez izmjena dok ne provjeriš prethodno spremanje.','Review only until the previous save is verified.')));
   if(prev?.note)box.append(node('div','gx-info',el('strong','',L('Poruka prethodne smjene','Previous shift note')),el('p','',prev.note)));
   box.append(el('h3','gx-heading',L('Od ','Since ')+stamp(cur.opened)),totalsBlock(cur.totals));
   const k=cur.key,location=k.location==='with_student'?person(k.holder):locName(k.location)+(k.missing?' · '+person(k.missing):'');
   const head=el('div','gx-info');
   head.append(el('strong','',L('Kartica teretane · ','Gym card · ')+location),
    el('p','',L('U teretani · ','Inside · ')+(cur.present.map(b=>person(b.student)+' '+L('do ','until ')+locTime(b.ends)).join(', ')||L('nitko','nobody'))),
    el('p','',L('Domske na recepciji · ','IDs at reception · ')+(cur.ids.map(x=>person(x.student)+(x.state==='ready'?L(' (za povrat)',' (ready)'):x.state==='verify'?L(' (provjeriti)',' (verify)'):'')).join(', ')||L('nema','none'))));
   if(eventsOK(cur.desk)){
    const {events,waiting}=cur.desk;
    if(events.length||waiting.length){
     const rows=events.map(e=>caseTitle(e.kind)+(e.student?' · '+person(e.student):'')+(e.note?' · '+e.note:''));
     if(waiting.length)rows.push(L('Čekaju ulazak · ','Waiting · ')+waiting.map(w=>person(w.student)).join(', '));
     head.append(el('strong','g98-handover',L('Za sljedeću smjenu','For the next shift')),el('p','',rows.join('\n')));
    }
   }
   box.append(head);
   if(prev){
    const details=node('details','gx-history',el('summary','',L('Prethodna smjena','Previous shift')),
      hint(stamp(prev.opened)+' – '+stamp(prev.closed)),totalsBlock(prev.totals),
      hint(L('Pri predaji · prisutni ','At handover · inside ')+prev.people+L(' · domske ',' · IDs ')+prev.cards));
    box.append(details);
   }
   box.append(hint(L('Zaključenjem se sprema obračun i odmah počinje nova smjena. Otvorena zaduženja ostaju.','Handover saves totals and starts the next shift. Outstanding items remain open.')));
  };
  void m.refresh();
 }


 // Urgent closures, private card incidents and arrivals awaiting capacity.
 Object.assign(errors,{
  GYM98_QUEUE:['Prvo provjeri studente na čekanju.','Check waiting students first.'],
  GYM98_INPUT:['Provjeri odabir i potvrdu.','Review the selection and confirmation.'],
  GYM98_CLOSED:['Ulazak je obustavljen. Provjeri stanje teretane.','Entry suspended. Check gym status.'],
  GYM98_CHANGED:['Stanje se promijenilo. Provjeri planer.','Status changed. Check the planner.'],
  GYM98_DUPLICATE:['Ovaj je slučaj već otvoren. Provjeri popis.','Already reported. Review open items.'],
  GYM98_CUSTODY:['Za tu osobu nema domske zadržane zbog teretane.','No residence ID held for this person at the gym.'],
  GYM98_RETURN_ID:['Prvo evidentiraj fizički povrat domske studentu.','Record physical ID return first.'],
  GYM98_RETURN_KEY:['Prvo evidentiraj povrat kartice teretane.','Record gym card return first.'],
  CLOSURE_NOT_ALLOWED:['Zatvaranje nije omogućeno.','Closures are disabled.']
 });
 const regular=k=>['fault','cleaning','other'].includes(k);
 const caseTitle=k=>L(...({
  fault:['Kvar opreme','Equipment fault'],cleaning:['Izvanredno čišćenje','Unscheduled cleaning'],
  other:['Izvanredna stanka','Unscheduled break'],card:['Nestala kartica teretane','Missing gym card'],
  id_left:['Zaboravljena domska','ID left at reception'],id_missing:['Izgubljena domska','Missing residence ID']
 })[k]);
 const eventsOK=v=>v&&Array.isArray(v.events)&&Array.isArray(v.waiting)&&
  v.events.every(e=>uid(e.id)&&(regular(e.kind)||['card','id_left','id_missing'].includes(e.kind))&&
   (e.kind.startsWith('id_')?uid(e.student):e.student===null)&&tsOK(e.start)&&
   (e.until===null||tsOK(e.until))&&typeof e.note==='string')&&
  v.waiting.every(w=>uid(w.booking)&&uid(w.student)&&tsOK(w.since));
 const notices=()=>desk.ops?.events||[];
 const stopped=()=>notices().some(e=>!e.student);
 const waitFor=b=>desk.ops?.waiting.find(x=>x.booking===b.id&&x.student===b.student_id);
 const pendingWait=()=>desk.pending.filter(b=>due(b)&&waitFor(b));
 const canWait=b=>!!b&&!!desk.ops&&due(b)&&!waitFor(b)&&!stopped()&&desk.o.is_open&&
  desk.present.length===desk.o.capacity&&byId(b.student_id)?.active&&
  !desk.present.some(x=>x.student_id===b.student_id)&&!desk.holds.get(b.student_id)?.needs_verification;
 const untilText=e=>e.until?L('do ','until ')+(timeDate(e.until)===wall().date?locTime(e.until):stamp(e.until)):L('do ručnog otvaranja','until manually reopened');
 function waitDialog(b){
  const valid=()=>canWait(desk.pending.find(x=>x.id===b.id&&x.student_id===b.student_id));
  if(!valid()||!enabled())return invalid();
  const m=open(L('Evidentiraj čekanje','Record wait'),valid);
  m.body.append(badge(b.student_id),hint(clock(b.slot_minute)+' – '+clock(b.slot_minute+b.duration_minutes)),
    hint(L('Čekanje ne mijenja zaduženje domske. Kad se oslobodi mjesto, provjeri domsku i potvrdi ulazak u planeru.','Waiting does not change ID custody. Check the ID and confirm entry when a place opens.')),
    hint(L('Termin se ne produljuje. Ako istekne bez ulaska, rezervacija se otkazuje bez nedolaska.','The time slot stays the same. If it expires without entry, the booking is cancelled without a no-show.')),
    confirmBtn(L('Student je stigao i čeka','Student is here and waiting'),()=>commit('igk_gym_record_wait',
     {p_booking:b.id,p_student:b.student_id,p_confirmed:true},L('Čekanje je zabilježeno.','Wait recorded.'),x=>x===b.id)));
 }
 function contextRows(){
  const target=view.events, waiting=pendingWait(),full=desk.present.length===desk.o.capacity;
  const conflicts=desk.pending.filter(canWait);
  const items=notices(),problems=items.filter(e=>!regular(e.kind)),pause=items.find(e=>regular(e.kind));
  const enabledNow=enabled();
  target.hidden=!!desk.ops&&!pause&&!problems.length&&!waiting.length&&!conflicts.length;
  paint(target,[desk.ops,enabledNow,full,waiting.map(x=>x.id),conflicts.map(x=>x.id),desk.o.is_open,desk.present.length,problems.map(e=>byId(e.student))],()=>{
   const out=[];
   function row(label,info,action,go,style=''){
    const a=node('div','g98-line '+style,node('div','g98-copy',el('strong','',label),el('small','',info)));
    if(go){const c=button('soft g98-link',action,go);c.disabled=!enabledNow;a.append(c);}
    out.push(a);
   }
   if(!desk.ops)row(L('Dodatna evidencija nije dostupna','Desk details unavailable'),L('Provjeri vezu i SQL 98. Izlasci su i dalje dostupni.','Check connection and SQL 98. Check-out remains available.'),L('Osvježi','Refresh'),()=>update(new Set(['sync'])));
   if(pause)row(caseTitle(pause.kind),L('Ulazak obustavljen ','Entry suspended ')+untilText(pause)+(desk.present.length?L('. Provjeri izlaske.','. Check departures.'):'.'),L('Završi stanku','End break'),()=>finishCase(pause),'stop');
   if(problems.length){
    const card=problems.find(e=>e.kind==='card');
    const head=card?L('Kartica teretane nije dostupna','Gym card unavailable'):problems.length===1?caseTitle(problems[0].kind)+' · '+person(problems[0].student):L('Neriješene prijave · ','Open reports · ')+problems.length;
    row(head,card?L('Ulazak je obustavljen do potvrde pronalaska kartice.','Entry suspended until the card is found.'):L('Provjeri zaduženja i evidentiraj rješenje.','Review the holds and record resolution.'),L('Pregledaj','Review'),cardCases,card?'stop':'');
   }
   if(waiting.length){
    const free=!full&&entry();
    row(free?L('Oslobodilo se mjesto','Space available'):L('Na čekanju · ','Waiting · ')+waiting.length,
      free?L('Preuzmi domsku i potvrdi ulazak uz ime studenta.','Take the ID and check the student in by name.'):L('Kad se oslobodi mjesto, prvo pozovi studente koji čekaju.','Invite waiting students first when space opens.'),null,null,free?'ready':'');
   }else if(conflicts.length) row(L('Sva mjesta su zauzeta','All places occupied'),L('Ako je student stigao na svoj termin, evidentiraj čekanje uz njegovo ime.','When a student arrives for a booked session, record the wait by their name.'));
   return out;
  });
 }
 function cardCases(){
  const m=open(L('Problemi s karticama','Card issues'));
  m.refresh=()=>{
   const list=el('div','gx-menu');
   m.body.replaceChildren(list);
   const cases=notices().filter(e=>!regular(e.kind));
   for(const e of cases){
    const c=button('gx-action',caseTitle(e.kind)+(e.student?' · '+person(e.student):''),()=>finishCase(e));
    c.append(el('small','',[stamp(e.start),e.note,L('Pregled i rješenje','Review and resolve')].filter(Boolean).join(' · ')));
    list.append(c);
   }
   if(!cases.some(e=>e.kind==='card')){
    const lost=button('gx-action',L('Nestala kartica teretane','Report missing gym card'),()=>newCase('card'));
    lost.dataset.tool='missing';lost.append(el('small','',L('Prijava zaustavlja nove ulaske do pronalaska kartice.','Suspend entry until the card is found.')));list.append(lost);
   }
   const id=button('gx-action',L('Prijavi problem s domskom','Report residence ID issue'),()=>studentForm('incident'));
   id.dataset.tool='id';id.append(el('small','',L('Zaboravljena ili izgubljena iskaznica studenta.','An ID left at reception or reported missing.')));list.append(id);
  };m.refresh();
 }
 function confirmedAction(m,label,consent,fn){
  const ack=check(consent),save=confirmBtn(label,()=>{
   if(!ack.field.checked||!m.valid()||!enabled())return invalid();
   fn();
  });
  save.disabled=true;ack.field.onchange=()=>{save.disabled=!ack.field.checked;};
  m.body.append(ack.label,save);
  return ()=>{ack.field.checked=false;save.disabled=true;};
 }
 function newCase(mode,id=null){
  const pause=mode==='pause',gym=mode==='card',stop=pause||gym;
  const valid=()=>!!desk.ops&&!notices().some(e=>pause?regular(e.kind):gym?e.kind==='card':e.student===id)&&(!id||!!byId(id)?.active);
  if(!valid()){close();toast(L('Prijava već postoji. Otvori pregled problema s karticama.','Already reported. Review open card issues.'));return;}
  const title=pause?L('Privremeno zatvori teretanu','Pause gym entry'):gym?caseTitle('card'):L('Problem s domskom','Residence ID issue');
  const m=open(title,valid);
  const types=pause?['fault','cleaning','other']:gym?['card']:['id_left','id_missing'];
  const type=pick(L('Razlog','Reason'),types.map(k=>[k,caseTitle(k)]),types[0]);
  const duration=pick(L('Trajanje od potvrde','Duration from confirmation'),
   [[15,'15 min'],[30,'30 min'],[60,'60 min'],[120,'120 min'],[0,L('Do ručnog otvaranja','Until manually reopened')]],30);
  const note=textField(L('Interna bilješka (neobavezno)','Private note (optional)'),300,L('Što treba provjeriti u sljedećoj smjeni?','What should the next shift check?'));
  if(id)m.body.append(badge(id));
  if(!gym)m.body.append(type.label);
  if(pause)m.body.append(duration.label);
  if(stop)m.body.append(hint(L('Ulazak i rezervacije za vrijeme obustave bit će blokirani. Izlazak i povrat kartica ostaju dostupni. Studenti s pogođenim terminima dobit će obavijest.','Suspend entry and overlapping bookings. Check-out and returns remain available. Affected students receive a notification.')),
   hint(L('Postojeći termini ostaju važeći. Ako isteknu bez ulaska, otkazuju se bez nedolaska.','Existing bookings remain valid. If they expire without entry, they are cancelled without a no-show.')));
  else m.body.append(hint(L('Za zaboravljenu domsku potrebno je otvoreno zaduženje teretane. Prijava ne mijenja lokaciju iskaznice.','An ID left at reception requires an open gym hold. A report does not change ID custody.')));
  m.body.append(note.label);
  const reset=confirmedAction(m,stop?L('Obustavi ulaske','Suspend entry'):L('Spremi prijavu','Save report'),
   gym?L('Kartica nedostaje. Ulazak se obustavlja do potvrde pronalaska.','The card is missing. Suspend entry until found.'):
   pause?L('Potvrđujem razlog i trajanje obustave.','I confirm the reason and duration.'):L('Provjerio/la sam studenta i stanje iskaznice.','I verified the student and ID.'),()=>{
    commit('igk_gym_event_start',{p_kind:type.field.value,p_student:id,p_minutes:pause?Number(duration.field.value):0,
     p_note:note.input.value.trim(),p_confirmed:true},stop?L('Ulazak je obustavljen.','Entry suspended.'):L('Prijava je spremljena.','Report saved.'),uid);
   });
  type.field.onchange=duration.field.onchange=reset;
 }
 function finishCase(e){
  const pause=regular(e.kind),gym=e.kind==='card',valid=()=>notices().some(x=>x.id===e.id);
  if(!valid())return invalid();
  const m=open(pause?L('Završi stanku','End break'):L('Riješi prijavu','Resolve report'),valid);
  if(e.student)m.body.append(badge(e.student));
  m.body.append(node('div','gx-info',el('strong','',caseTitle(e.kind)),el('p','',stamp(e.start)+(pause?' · '+untilText(e):'')),el('p','',e.note)));
  if(gym&&desk.c.missing_owner||e.kind==='id_left'&&desk.holds.has(e.student)){
   m.body.append(hint(gym?L('Prvo evidentiraj povrat kartice teretane na glavnom prikazu.','Return the gym card on the main screen first.'):L('Najprije vrati domsku studentu i potvrdi povrat na glavnom prikazu.','Hand the ID back and confirm its return on the main screen first.')));return;
  }
  if(!e.student)m.body.append(hint(L('Radno vrijeme i sva druga aktivna zatvaranja i dalje vrijede.','Opening hours and other closures still apply.')));
  const note=textField(L('Bilješka o rješenju (neobavezno)','Resolution note (optional)'),300,L('Kratak opis','Short description'));
  m.body.append(note.label);
  confirmedAction(m,pause?L('Završi stanku','End break'):L('Označi riješenim','Mark resolved'),
    gym?L('Kartica teretane je pronađena. Provjerio/la sam lokaciju.','Gym card found. I checked its location.'):
    pause?L('Razlog za obustavu je otklonjen.','The reason for this pause is resolved.'):L('Provjerio/la sam da je problem riješen.','I verified the issue is resolved.'),
    ()=>commit('igk_gym_event_end',{p_id:e.id,p_resolution:note.input.value.trim(),p_confirmed:true},
     pause?L('Stanka je završila.','Break ended.'):L('Prijava riješena.','Issue resolved.'),x=>x===e.id));
 }


 function dropWait(b){
  const valid=()=>desk.pending.some(x=>x.id===b.id&&x.student_id===b.student_id&&due(x)&&waitFor(x));
  if(!valid()||!enabled())return invalid();
  const m=open(L('Odustajanje od čekanja','Leave the queue'),valid);
  m.body.append(badge(b.student_id),
    hint(L('Time se otkazuje rezervacija bez upisa nedolaska. Za ulazak zatvori ovaj prozor i potvrdi dolazak u planeru.','This cancels the booking without a no-show. To check in, close this dialog and confirm entry in the planner.')));
  confirmedAction(m,L('Otkaži rezervaciju','Cancel booking'),L('Student je odustao i nije ušao u teretanu.','The student left without training.'),
    ()=>commit('igk_gym_leave_wait',{p_booking:b.id,p_student:b.student_id,p_confirmed:true},L('Čekanje završeno. Termin je oslobođen.','Wait ended. Slot released.'),x=>x===b.id));
 }


  // The roster is scoped to this verified session only. Avoid loading every profile on each check-in.
 async function rosterRead(force=false){
  if(!force&&rosterCache&&rosterCache.until>Date.now())return rosterCache.value;
  const serial=api.serial(), value=await all('profiles','id,first_name,last_name,card_number,pavilion,room_number,active',q=>q.eq('role','student'));
  if(live()&&serial===api.serial()&&ok(value))rosterCache={value,until:Date.now()+180000};
  return value;
 }
  const tsOK=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
 const eventId=x=>Number.isSafeInteger(Number(x))&&Number(x)>0&&x!==null&&x!=='';
 const locNames={reception:['Na recepciji','At reception'],with_student:['Kod studenta','With student'],in_gym:['U teretani','In gym'],unknown:['Lokacija nije poznata','Location unknown'],missing:['Nije vraćena','Not returned']};
 const locName=x=>L(...(locNames[x]||['Nepoznato','Unknown']));
 const dayOK=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
  const clean=v=>String(v??'').trim();
 const norm=v=>clean(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('hr').replace(/đ/g,'d').replace(/\s+/g,' ');
 const name=p=>[clean(p.first_name),clean(p.last_name)].filter(Boolean).join(' ')||L('Student bez imena','Unnamed student');
 const room=p=>[clean(p.pavilion),clean(p.room_number)].filter(Boolean).join('-');
 const roomKeys=p=>{const a=norm(p.pavilion),b=norm(p.room_number),r=norm(room(p));return [a,b,r,a+' '+b,a+'/'+b].filter(x=>x.trim());};
 const roomNorm=v=>norm(v).replace(/\b(?:objekt|paviljon|soba|building|pavilion|room)\b/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').replace(/(^|-)0+(?=\d)/g,'$1');
  const matches=(p,q,mode)=>{if(!q)return true;const n=norm(name(p)),rev=norm([p.last_name,p.first_name].filter(Boolean).join(' ')),nameMatch=n.includes(q)||rev.includes(q),card=norm(p.card_number),cardMatch=!!card&&card.includes(q),rq=roomNorm(q),roomMatch=!!rq&&roomKeys(p).some(x=>norm(x).includes(q)||roomNorm(x).includes(rq));return mode==='first'?norm(p.first_name).includes(q):mode==='last'?norm(p.last_name).includes(q):mode==='name'?nameMatch:mode==='card'?cardMatch:mode==='room'?roomMatch:nameMatch||cardMatch||roomMatch;};
 const current=()=>live()&&api.serial()===serial&&host&&host.isConnected&&api.account().id===actor;
 const online=()=>navigator.onLine!==false&&!window.DormsyConnection?.offline;
 const fresh=()=>current()&&online()&&desk&&!stale&&desk.day===wall().date&&Date.now()-lastRead<45000;
 const enabled=()=>fresh()&&!busy&&!uncertain;
 const byId=id=>desk.people.get(id);
 const person=id=>byId(id)?name(byId(id)):L('Nepoznat student','Unknown student');
 const meta=id=>{const p=byId(id);return p?[clean(p.card_number)?'#'+clean(p.card_number):'',room(p)].filter(Boolean).join(' · '):'';};
 const columns='id,student_id,booking_date,slot_minute,duration_minutes,starts_at,ends_at,status,started_at';
 const bad=L('Podaci se nisu uskladili. Provjeri vezu i pokušaj ponovno.','Records are out of sync. Check your connection and try again.');
 const changed=L('Stanje se promijenilo. Provjeri podatke i pokušaj ponovno.','Records changed. Review the current details and try again.');
 const failed=()=>{throw new Error('incomplete snapshot');};
 // Only link current custody episodes to gym visits. Other activities'
 // IDs must not surface as gym returns.
 async function gymLinks(open){
  const ids=open.map(x=>x.id), map=new Map();
  for(let i=0;i<ids.length;i+=75){
   const part=ids.slice(i,i+75);
   const r=await all('card_custody_items','id,custody_id,gym_booking_id,confirmed_at',q=>q.in('custody_id',part));
   if(!ok(r))failed();
   for(const item of r.data){
    if(item.gym_booking_id==null)continue;
    if(item.card_custody?.residence_id!=='igk'||!uid(item.id)||!part.includes(item.custody_id)||
       !uid(item.gym_booking_id)||!tsOK(item.confirmed_at)||map.has(item.gym_booking_id))failed();
    map.set(item.gym_booking_id,item.custody_id);
   }
  }
  return map;
 }
 async function snapshot(changes){
  const day=wall().date, now=Date.now();
  // One extra slot is prefetched so that the time window can slide locally.
  const [roster,config,occ,card,bookings,active,custody,open,location,activity,calendar]=await Promise.all([
   rosterRead(),desk&&!['sync','check','rules'].some(k=>changes.has(k))?desk.config:
    query('residence_activities','mode,rules',q=>q.eq('activity_code','gym').limit(2)),
   rpc('gym_occupancy'),query('gym_access_card','card_held,missing_owner,issued_to,issued_at',q=>q.limit(2)),
   all('gym_bookings',columns,q=>q.eq('booking_date',day).eq('status','booked')
    .gte('ends_at',new Date(now).toISOString()).lte('starts_at',new Date(now+3600000).toISOString())),
   all('gym_bookings',columns,q=>q.eq('status','active')),
   rpc('card_custody_overview'),all('card_custody','id,student_id,returned_at',q=>q.is('returned_at',null)),
   rpc('get_igk_gym_card_location'),rpc('igk_gym_desk_events'),
   desk&&desk.day===day&&desk.schedule&&!['sync','check','rules','closures'].some(k=>changes.has(k))?{data:desk.schedule}:
    rpc('activity_closure_schedule',{p_from:day,p_through:add(day,1)})]);
  const ops=!activity?.error&&eventsOK(activity?.data)?activity.data:null;
  const schedule=ok(calendar)&&calendar.data.length<1000&&calendar.data.every(x=>tsOK(x.starts_at)&&tsOK(x.ends_at))?
    calendar.data.filter(x=>x.activity_code==='gym').sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at)):null;
  if(![roster,config,occ,card,bookings,active].every(ok)||!verifyCustody(custody,open))failed();
  const o=occ.data.length===1&&occ.data[0],c=card.data.length===1&&card.data[0],v=location&&!location.error?location.data:null;
  const rows=[...active.data,...bookings.data];
  if(!rows.every(b=>uid(b.id)&&uid(b.student_id)&&dayOK(b.booking_date)&&Number.isInteger(b.slot_minute)&&
    Number.isInteger(b.duration_minutes)&&tsOK(b.starts_at)&&tsOK(b.ends_at)&&Date.parse(b.starts_at)<Date.parse(b.ends_at))||
    new Set(rows.map(b=>b.id)).size!==rows.length||new Set(active.data.map(b=>b.student_id)).size!==active.data.length||
    bookings.data.some(b=>b.booking_date!==day||b.status!=='booked')||active.data.some(b=>b.status!=='active'))failed();
  const coherent=o&&c&&o.capacity===6&&o.active_count===active.data.length&&typeof o.is_open==='boolean'&&typeof c.card_held==='boolean';
    const consistent=coherent&&v&&Object.hasOwn(locNames,v.location)&&v.card_held===c.card_held&&
    v.missing_owner===c.missing_owner&&
    (v.issued_at===c.issued_at||tsOK(v.issued_at)&&tsOK(c.issued_at)&&Date.parse(v.issued_at)===Date.parse(c.issued_at))&&
    (v.latest_event_id===null||eventId(v.latest_event_id))&&
    (v.location!=='with_student'||uid(v.holder_student_id)&&active.data.some(b=>b.student_id===v.holder_student_id))&&
    (!v.card_held?v.location==='reception'&&o.active_count===0:v.location!=='reception');
  if(!consistent||o.active_count>6||day!==wall().date)failed();
  const links=await gymLinks(open.data),linked=new Set(links.values());
  const holds=new Map(custody.data.map(h=>[h.student_id,h]));
  const present=active.data.sort((a,b)=>Date.parse(a.ends_at)-Date.parse(b.ends_at));
  const pending=bookings.data.sort((a,b)=>a.slot_minute-b.slot_minute);
  const returns=custody.data.filter(h=>!present.some(b=>b.student_id===h.student_id)&&
   (linked.has(h.custody_id)||h.obligations.some(z=>['gym','gym_key'].includes(z.activity_code))));
  let list=roster;
  const known=new Set(roster.data.map(p=>p.id));
  if([...rows,...returns].some(b=>!known.has(b.student_id)))list=await rosterRead(true);
  if(!ok(list)||!list.data.every(p=>uid(p.id)&&typeof p.active==='boolean'))failed();
  const people=new Map(list.data.map(p=>[p.id,p]));
  const rules=config.data.length===1&&config.data[0].mode==='demo'&&config.data[0].rules;
  const prices=!!(rules&&rules.membershipCents===2000&&rules.singleCents===500&&rules.capacity===6);
  const booking=prices&&rules.booking===true&&rules.bookingDays===2&&rules.slotMinutes===30&&rules.maxMinutes===90&&rules.singleMinutes===120;
  const holder=v.location==='with_student'?v.holder_student_id:null;
  const key=JSON.stringify([v.location,holder,v.latest_event_id,v.issued_at,v.missing_owner,ops?.events.find(e=>e.kind==='card')?.id,present.map(b=>b.id).sort()]);
  return {day,ops,schedule,config,prices,booking,people,o,c,v,holder,key,present,pending,returns,holds,links};
 }
 function entry(){
  const {o,c,v,present}=desk;
  const now=Date.now();
  if(stopped()||wall().minute<360||desk.schedule?.some(x=>Date.parse(x.starts_at)<=now&&now<Date.parse(x.ends_at)))return false;
  return desk.booking&&o.is_open&&present.length<6&&!c.missing_owner&&v.location!=='missing'&&
   (present.length?c.card_held:!c.card_held);
 }
 function due(b){return b&&Date.parse(b.starts_at)<=Date.now()&&Date.now()<Date.parse(b.ends_at);}
 function eligible(b){return due(b)&&entry()&&byId(b.student_id)?.active&&!desk.holds.get(b.student_id)?.needs_verification&&
   !desk.present.some(p=>p.student_id===b.student_id);}
 function toast(text){clearTimeout(toastTimer);view.toast.textContent=text;toastTimer=setTimeout(()=>{if(view)view.toast.textContent='';},4400);}
 function notice(){
  const w=view.warning;
  const message=uncertain?L('Spremanje nije potvrđeno. Provjeri evidenciju prije ponavljanja radnje.','Save not confirmed. Verify records before repeating the action.'):
    !online()?L('Nema veze. Prikazani podaci mogu biti zastarjeli.','Offline. Displayed records may be outdated.'):
    stale?bad:!desk?.booking?L('Provjeri postavke teretane. Novi ulasci i rezervacije nisu dostupni.','Check gym settings. New arrivals and bookings are unavailable.'):'';
  w.hidden=!message;
  if(w.dataset.message!==message){
   w.dataset.message=message;w.replaceChildren(el('span','',message));
   if(message&&(stale||uncertain||!online()))w.append(button('',uncertain?L('Provjereno · osvježi','Verified · refresh'):L('Pokušaj ponovno','Retry'),()=>refresh(new Set(['sync']),true)));
  }
 }
 function close(restore=true){
  if(!modal)return;
  const m=modal;modal=null;m.shade.remove();
  document.getElementById('restored-app').inert=false;
  if(restore&&m.focus?.isConnected)m.focus.focus({preventScroll:true});
 }
 function reconnected(){if(current())void refresh(new Set(['sync']));}
 function hide(){
  window.removeEventListener('dormsy:reconnected',reconnected);
  if(actor&&(busy||uncertain))reviewActor=actor;
  ++gen;clearTimeout(toastTimer);clearInterval(timer);close(false);
  if(host){document.getElementById('restored-app').inert=false;host.removeAttribute('aria-busy');host.replaceChildren();}
  host=view=rosterCache=desk=actor=null;reading=busy=uncertain=false;stale=true;lastRead=0;minuteKey='';
 }
 function guide(){
  const m=open(L('Upute za recepciju','Reception guide'));
  const entries=[
   [L('Popunjenost','Occupancy'),L('Broj pokazuje koliko je studenata već ušlo. Rezervacija se broji tek nakon potvrde dolaska. U teretani istodobno može biti šest osoba.','Only checked-in students count towards the six places. A booking alone does not count.')],
   [L('Kartica teretane','Gym card'),L('Prvom studentu predaj karticu teretane. Ako izlazi dok su drugi još unutra, odaberi tko je preuzeo karticu. Posljednji je vraća na recepciju.','Give the gym card to the first student. If they leave while others are inside, select the new holder. The last student returns the card to reception.')],
   [L('Dolasci','Arrivals'),L('Ovdje su studenti čiji termin već traje ili počinje u sljedećih 30 minuta. Kad student dođe, provjeri ime i preuzmi domsku iskaznicu. Na početku termina pojavit će se gumb za potvrdu.','These bookings are in progress or start in the next 30 minutes. Check the name and take the residence ID when the student arrives. The check-in button appears at the start time.')],
   [L('U teretani','In the gym'),L('Uz ime piše do kada traje trening i gdje je domska. Odaberi Izlazak kad student izađe. Ako još ima zaduženja, zadrži domsku na recepciji.','Each row shows the end time and ID status. Select Check out when the student leaves. Keep the ID at reception if the student still has outstanding items.')],
   [L('Domske za povrat','Residence IDs at reception'),L('Ovaj se popis pojavljuje kad domska nakon izlaska ostane na recepciji. Odaberi Vrati domsku i potvrdi tek nakon što je predaš studentu.','This list appears when an ID remains at reception after check-out. Select Return ID and confirm only after handing it back.')],
   [L('Bez rezervacije','Walk-in'),L('Za studenta koji želi odmah trenirati. Pronađi ga, provjeri uplatu i odaberi trajanje. Ako je već rezervirao, dolazak potvrdi u rubrici Dolasci.','For a student who wants to start now. Find the student, verify payment and choose a duration. For existing bookings use Arrivals.')],
   [L('Uplata','Payment'),L('Odaberi mjesečnu članarinu od 20 € ili jednokratni trening od 120 minuta za 5 €. Za obje opcije odaberi gotovinu ili karticu. Kartično plaćanje prvo provedi na POS uređaju.','Choose a €20 monthly membership or one 120-minute session for €5. Both can be paid in cash or by card. Process card payments on the terminal first.')],
   [L('Radnje recepcije · ⋯','Reception tools · ⋯'),L('Provjeri članarinu, ispravi pogrešan dolazak ili uplatu i predaj smjenu. Neiskorišten termin s evidentiranim čekanjem ili izvanrednom obustavom otkazuje se bez nedolaska. Ostali se bilježe kao nedolasci.','Check membership, correct an entry or hand over your shift. Unused slots with recorded waits or emergency closures are cancelled without a no-show. Other unattended slots are marked missed.')],
   [L('Privremeno zatvaranje','Temporary closure'),L('U izborniku ⋯ odaberi razlog i trajanje. Za ručno otvaranje odaberi Završi stanku. Zadrži evidenciju svih izlazaka.','Use ⋯ to choose a reason and duration. Select End break to reopen manually. Continue recording departures.')],
   [L('Problemi s karticama','Card issues'),L('Prijave ostaju otvorene i nakon predaje smjene. Nestanak kartice teretane zaustavlja ulaske do potvrde pronalaska. Domske vraćaj kroz redovni postupak.','Reports persist across shifts. A missing gym card stops entry until found. Return IDs through the usual controls.')],
   [L('Čekanje','Waiting'),L('Kad je svih šest mjesta zauzeto, evidentiraj čekanje samo ako je student stigao. Potvrdi ulazak kad stvarno uđe. Termin se ne produljuje.','When all six places are taken, mark only students who are already here. Confirm entry separately. The slot is not extended.')],
   [L('Rezervacija','Booking'),L('Rezerviraj termin za danas, sutra ili prekosutra u ime studenta. Ovdje možeš i otkazati budući termin. Dolazak evidentiraš kad student dođe.','Book for today, tomorrow or the day after. You can also cancel an upcoming slot here. Check in the student when they arrive.')]
  ];
  m.body.append(node('div','gp-guide',...entries.map(([title,text])=>node('section','',el('h3','',title),el('p','',text)))));
 }
 function frame(){
  const label=document.getElementById('roleLabel');if(label)label.textContent=L('Recepcija','Reception');
  const time=node('strong','time',icon('clock'),el('span'));
  const help=button('gp-help',L('Upute','Guide'),guide,'help');
  const more=button('gx-more','⋯',moreMenu);
  more.setAttribute('aria-label',L('Radnje recepcije','Reception tools'));more.title=L('Smjena, članarina i ispravci','Shift, membership and corrections');
  more.disabled=true;
  const alert=el('div','gx-alert');alert.hidden=true;alert.setAttribute('role','status');
  const events=el('div','g98-events');events.hidden=true;events.setAttribute('aria-live','polite');
  const title=node('div','title-line',el('h1','',L('Teretana','Gym')),time,help,more);
  const walk=button('',L('Bez rezervacije','Walk-in'),()=>studentForm('walk'),'walk');
  const pay=button('',L('Uplata','Payment'),()=>studentForm('pay'),'pay');
  const book=button('',L('Rezervacija','Booking'),()=>studentForm('book'),'calendar');
  const warning=identify(el('div'),'gp-warning');warning.setAttribute('role','alert');warning.hidden=true;
  const gauge=node('div','gauge',icon('gauge')),fraction=identify(el('strong'),'fraction');gauge.append(fraction);
  const spots=identify(el('span'),'spots'),owner=identify(el('strong'),'owner');
  const note=text=>el('p','gp-note',text);
  const occupancy=node('div','occupancy',gauge,node('div','',el('h2','',L('Popunjenost','Occupancy')),spots,note(L('Broje se samo potvrđeni ulasci.','Only checked-in students count.'))));
  const card=node('div','cardline',icon('gymcard'),node('div','',el('p','',L('Kartica teretane','Gym card')),owner,note(L('Prvi student preuzima karticu, posljednji je vraća.','The first student takes the card. The last returns it.'))));
  const overview=identify(node('section','panel',occupancy,card),'overview');
  const range=identify(el('small'),'range'),plan=identify(el('div'),'plan'),inside=identify(el('div'),'inside');
  const returns=identify(el('div','aux'),'returns');returns.hidden=true;
  const head=(k,h,...extra)=>node('div','head',node('div','flex',node('span','chip-icon',icon(k)),h),...extra);
  const heading=node('h2','',L('Dolasci ','Arrivals '),el('span','window','· 30 min'));
  const intro=(header,text)=>node('div','gp-intro',header,note(text));
  const board=node('div','board',node('section','panel',intro(head('clock',heading,range),
    L('Kad student dođe, preuzmi domsku i potvrdi dolazak uz njegovo ime.','Take the residence ID on arrival and check in the student by name.')),plan),
    node('section','panel active-list',intro(head('users',el('h2','',L('U teretani','In the gym'))),
     L('Prati kraj treninga. Pri odlasku odaberi „Izlazak” pa potvrdi povrat domske.','Check the end time. On departure, select Check out and confirm the ID return.')),inside,returns));
  const t=identify(el('div'),'toast');t.setAttribute('role','status');
  host.replaceChildren(node('div','title',title,node('div','actions',walk,pay,book)),warning,events,overview,alert,board,t);
  view={events,more,alert,time,walk,pay,book,warning,overview,gauge,fraction,spots,owner,card,range,plan,inside,returns,toast:t};
  walk.disabled=pay.disabled=book.disabled=true;fraction.textContent='—';owner.textContent='—';
  plan.append(el('p','empty',L('Učitavanje…','Loading…')));
 }
 function identity(id,sub,...rest){
  const p=byId(id),initials=[p?.first_name,p?.last_name].map(v=>clean(v).slice(0,1)).join('').toUpperCase();
  const av=el('span','avatar a'+(parseInt(id.slice(-6),16)%6),initials||'·');av.setAttribute('aria-hidden','true');
  const info=node('div','person',el('strong','',person(id)),sub);
  info.title=meta(id);return node('article','row',av,info,...rest);
 }
 // Preserve focused controls and animations on unchanged realtime checks.
 const cache=new WeakMap();
 function paint(target,signature,build){
  const key=JSON.stringify(signature);if(cache.get(target)===key)return;
  const focus=document.activeElement,was=target.contains(focus)&&focus.dataset.ref;
  const old=new Set(Array.from(target.querySelectorAll('.row'),a=>a.dataset.row));
  const content=build();target.replaceChildren(...content);cache.set(target,key);
  if(was)Array.from(target.querySelectorAll('button')).find(b=>b.dataset.ref===was)?.focus({preventScroll:true});
  if(old.size&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
   for(const row of target.querySelectorAll('.row'))if(!old.has(row.dataset.row))row.animate?.([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:210,easing:'ease-out'});
 }
 function empty(k,msg){return node('div','empty',icon(k),el('p','',msg));}


 function draw(){
  notice();
  const w=wall(),now=Date.now();
  minuteKey=w.date+':'+w.minute;
  view.time.lastChild.textContent=clock(w.minute);
  if(!desk){
   if(stale)view.plan.replaceChildren(empty('clock',L('Čekam podatke iz teretane.','Waiting for gym records.')));
   return;
  }
  const {pending,present,returns,o,c,v,holder,holds,links}=desk;
  const count=present.length,left=6-count,enable=enabled(),enter=entry();
  view.walk.disabled=!enable||!enter||pendingWait().length>0;view.book.disabled=!enable||!desk.booking;view.pay.disabled=!enable||!desk.prices;
  if(view.fraction.dataset.value!==String(count)){
   view.fraction.dataset.value=String(count);
   view.fraction.replaceChildren(String(count),el('small','',' / 6'));
   const arc=view.gauge.querySelector('#arc');
   if(arc){arc.style.strokeDashoffset=String(100-count*100/6);arc.style.strokeLinecap=count?'round':'butt';}
  }
  view.more.disabled=!fresh()||busy;
  const reason=operating(w,now);
  const blocked=stopped()?L('Privremeno zatvoreno','Temporarily closed'):!o.is_open||w.minute<360||desk.schedule?.some(x=>Date.parse(x.starts_at)<=now&&now<Date.parse(x.ends_at))?reason:!left?L('Popunjeno','Full'):!enter?L('Ulaz na čekanju','Entry on hold'):'';
  view.spots.textContent=blocked||L(left===1?'1 slobodno mjesto':left<=4?left+' slobodna mjesta':left+' slobodnih mjesta',left+(left===1?' place free':' places free'));
  view.spots.className=blocked?'orange':'';
  const reported=notices().some(e=>e.kind==='card');
  const missing=c.missing_owner||v.location==='missing';
  view.owner.textContent=reported?L('Prijavljen nestanak','Reported missing'):missing?L('Nije vraćena','Not returned')+(c.missing_owner?' · '+person(c.missing_owner):''):holder?person(holder):locName(v.location);
  view.owner.className=reported||missing||v.location==='unknown'?'orange':'';
  const recover=count===0&&c.card_held,swap=count&&!reported&&!missing&&tsOK(v.issued_at)&&recipients().length>0;
  let transfer=view.card.querySelector('#transfer');
  const mode=recover?'recover':swap?'swap':'';
  if(transfer&&transfer.dataset.mode!==mode){transfer.remove();transfer=null;}
  if(mode&&!transfer){
   transfer=identify(button('soft',recover?L('Preuzmi karticu','Return card'):L('Predaj drugome','Change holder'),
     ()=>recover?recoverKey():handover(),recover?'check':'swap'),'transfer');
   transfer.dataset.mode=mode;view.card.append(transfer);
  }
  if(transfer)transfer.disabled=!enable;
  contextRows();
  const queue=pending.filter(b=>b.booking_date===w.date&&Date.parse(b.starts_at)<=now+1800000&&Date.parse(b.ends_at)>now);
  const rank=b=>Date.parse(waitFor(b)?.since)||Number.MAX_SAFE_INTEGER;
  queue.sort((a,b)=>rank(a)-rank(b));
  view.range.textContent=clock(w.minute)+' – '+clock(Math.min(1440,w.minute+30));
  const signature=b=>[b,byId(b.student_id),holds.get(b.student_id),links.get(b.id)];
  paint(view.plan,[queue.map(signature),desk.ops,enter,count===0,blocked,enable,minuteKey,queue.map(due)],()=>{
   let last=null;const list=[];
   for(const b of queue){
    const id=b.student_id,isDue=due(b),group=isDue?'now':b.slot_minute,h=holds.get(id);
    if(group!==last){
     const slot=node('div','slot',el('b',isDue?'now':'',isDue?L('Sada','Now'):clock(group)));
     if(!isDue)slot.append(el('small','',L('za ','in ')+(b.slot_minute-w.minute)+' min'));
     list.push(slot);last=group;
    }
    const end=clock(b.slot_minute+b.duration_minutes);
    const sub=el('p','sub',[(isDue?clock(b.slot_minute)+' – ':L('Do ','Until '))+end,byId(id)&&room(byId(id))].filter(Boolean).join(' · '));
    const waiting=waitFor(b);
    if(waiting){
     const leave=button('g98-leave',L('Prekini čekanje','Leave queue'),()=>dropWait(b));leave.disabled=!enable;
     sub.append(node('span','g98-tag',L('Čeka od ','Waiting since ')+locTime(waiting.since)+' · ',leave));
    }
    let action;
    if(eligible(b)){
     action=button('primary arrival',!count?L('Prvi dolazak','First arrival'):h?L('Potvrdi dolazak','Check in'):L('Domska preuzeta','ID received'),
       ()=>checkIn(b.id),'check');
     action.dataset.ref=b.id;action.disabled=!enable;
     action.setAttribute('aria-label',L('Potvrdi dolazak i preuzimanje domske za ','Confirm arrival and residence ID receipt for ')+person(id));
    }else if(canWait(b)){
     action=button('soft g98-register',L('Evidentiraj čekanje','Record wait'),()=>waitDialog(b));
     action.dataset.ref=b.id;action.disabled=!enable;
    }else if(waiting||stopped()){
     action=el('span','status future',h?L('Domska na recepciji','ID at reception'):L('Domska kod studenta','Student has ID'));
    }else{
     const check=h?.needs_verification||!byId(id)?.active;
     action=el('span','status future'+(isDue||check?' orange':''),check?L('Provjeri podatke','Check records'):isDue?blocked||L('Provjeri termin','Check slot'):
      h?L('Domska na recepciji','ID at reception'):L('Domska kod studenta','Student has ID'));
    }
    const row=identity(id,sub,action);row.dataset.row=b.id;if(waiting)row.className+=' g98-waiter';list.push(row);
   }
   return list.length?list:[empty('calendar',L('Nema najavljenih dolazaka u sljedećih 30 min.','No arrivals in the next 30 min.'))];
  });
  paint(view.inside,[present.map(signature),enable,present.map(b=>Math.max(-1,Math.floor((now-Date.parse(b.ends_at))/60000)))],()=>{
   if(!count)return [empty('users',L('Teretana je prazna.','The gym is empty.'))];
   return present.map(b=>{
    const id=b.student_id,h=holds.get(id),held=h&&!h.needs_verification&&links.get(b.id)===h.custody_id;
    const sub=el('div','status'+(held?'':' orange'),held?L('Domska na recepciji','ID at reception'):L('Provjeri domsku','Check residence ID'));
    const exit=button('exit',L('Izlazak','Check out'),()=>checkOut(b.id));
    exit.disabled=!enable||!byId(id);exit.dataset.ref=b.id;exit.setAttribute('aria-label',L('Izlazak za ','Check out ')+person(id));
    const overtime=Math.floor((now-Date.parse(b.ends_at))/60000);
    const end=el('span','end'+(overtime>=0?' late':''));
    if(overtime<0)end.append(L('Do ','Until '),el('b','',clock(b.slot_minute+b.duration_minutes)));
    else end.append(el('b','',overtime?'+'+overtime+' min':L('Termin završio','Time up')));
    if(tsOK(b.started_at))end.title=L('Dolazak u ','Arrival at ')+new Date(b.started_at).toLocaleTimeString('hr-HR',{timeZone:'Europe/Zagreb',hour:'2-digit',minute:'2-digit'});
    const row=identity(id,sub,node('div','right',end,exit));row.dataset.row=b.id;
    if(overtime>=0)row.className+=' gx-over';return row;
   });
  });
  view.returns.hidden=!returns.length;
  paint(view.returns,[returns,returns.map(h=>byId(h.student_id)),enable,c.missing_owner],()=>[
   el('h3','',L('Domske za povrat','Residence IDs at reception')),
   ...returns.map(h=>{
    const id=h.student_id;
    const action=canReturn(h)?button('',L('Vrati domsku','Return ID'),()=>returnID(h)):
     el('span','status orange',c.missing_owner===id?L('Čeka karticu','Gym card due'):
      h.needs_verification?L('Provjeri domsku','Verify ID'):L('Zaduženje','On hold'));
    action.disabled=!enable;action.dataset.ref=h.custody_id;
    const row=identity(id,el('div','sub',L('Na recepciji','At reception')),action);row.dataset.row=h.custody_id;return row;
   })]);
 }
 function canReturn(h){
  return h&&h.status==='ready'&&!h.needs_verification&&!!byId(h.student_id)&&desk.c.missing_owner!==h.student_id&&
    !desk.present.some(b=>b.student_id===h.student_id)&&desk.returns.some(x=>x.custody_id===h.custody_id);
 }
 function open(title,valid=()=>true){
  const restoreFocus=modal?.focus||document.activeElement;
  close(false);
  const x=button('round','',()=>close(),'x');x.setAttribute('aria-label',L('Zatvori','Close'));x.lastChild.remove();
  const body=el('div'),problem=el('p','problem');problem.setAttribute('role','alert');
  const h=identify(el('h2','',title),'dialog-title');
  const box=identify(node('section','gp-modal',node('div','head',h,x),body,problem),'gym-staff-confirm');
  box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-labelledby',h.id);
  const shade=node('div','gp-shade',box);
  const m=modal={shade,body,problem,valid,focus:restoreFocus};
  document.body.append(shade);document.getElementById('restored-app').inert=true;
  shade.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!busy)close();
   if(e.key==='Tab'){
    const items=Array.from(box.querySelectorAll('button,input,select,textarea,summary')).filter(a=>!a.disabled&&!a.hidden&&!a.closest('[hidden]')&&!a.closest('details:not([open]) > :not(summary)'));
    const last=items[items.length-1];
    if(e.shiftKey&&document.activeElement===x){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();x.focus();}
   }
  });
  x.focus();return m;
 }
 const hint=t=>el('p','hint',t);
 const badge=id=>identity(id,el('p','sub',meta(id)));
 const confirmBtn=(text,fn,cls='primary')=>button(cls+' confirm',text,fn);
 function pick(label,list,value){
  const field=el('select');
  for(const [k,t] of list){const opt=el('option','',t);opt.value=String(k);field.append(opt);}
  field.value=String(value);return {field,label:node('label','',label,field)};
 }
 function check(label){
  const field=el('input');field.type='checkbox';
  return {field,label:node('label','check gp-question',field,el('span','',label))};
 }
 function invalid(){close();toast(changed);void update(new Set(['sync']));}
 function checkIn(id){
  const find=()=>desk.pending.find(x=>x.id===id);
  const b=find();if(!enabled()||!eligible(b))return invalid();
  const first=!desk.present.length;
  const valid=()=>eligible(find())&&first===!desk.present.length&&find().student_id===b.student_id;
  const save=()=>valid()?commit('gym_check_in',{p_id:id,p_card_confirmed:true,p_key_confirmed:first},person(b.student_id)+L(' · Dolazak evidentiran.',' · Checked in.')):invalid();
  if(!first)return save();
  const m=open(L('Prvi ulazak u teretanu','First gym arrival'),valid);
  m.body.append(badge(b.student_id),hint(L('Preuzmi domsku iskaznicu i predaj studentu karticu teretane.','Take the residence ID and hand the gym card to the student.')),
    confirmBtn(L('Domska preuzeta i kartica predana','ID received and gym card issued'),save));
 }
 const recipients=()=>desk.present.filter(b=>b.student_id!==desk.holder&&byId(b.student_id)?.active);
 function handover(exitId){
  const key=desk.key,valid=()=>key===desk.key&&!!recipients().length;
  if(!enabled()||!valid())return invalid();
  const m=open(L('Predaja kartice teretane','Gym card handover'),valid);
  const options=recipients().map(b=>[b.student_id,[person(b.student_id),meta(b.student_id)].filter(Boolean).join(' · ')]);
  const who=pick(L('Tko je preuzeo karticu?','Who received the card?'),[['',L('Odaberi studenta','Select a student')],...options],'');
  const save=confirmBtn(L('Potvrdi predaju','Confirm handover'),async()=>{
   const student=who.field.value;
   if(!valid()||!recipients().some(x=>x.student_id===student))return invalid();
   const done=await commit('record_gym_card_location',{p_location:'with_student',p_student:student,
    p_expected_issued_at:desk.v.issued_at,p_expected_event_id:desk.v.latest_event_id,p_confirmed:true,p_note:''},
    L('Predaja kartice evidentirana.','Gym card handover recorded.'),eventId);
   if(done&&exitId&&enabled()&&desk.holder===student&&desk.present.some(b=>b.id===exitId))checkOut(exitId);
  });
  save.disabled=true;who.field.onchange=()=>{save.disabled=!who.field.value;};
  if(exitId)m.body.append(hint(L('Prije izlaska predaj karticu drugom studentu u teretani. Zatim potvrdi izlazak.','Hand the card to another student in the gym before confirming check-out.')));
  m.body.append(who.label,save);
 }
 function checkOut(id){
  const b=desk.present.find(x=>x.id===id),key=desk.key;
  if(!enabled()||!b)return invalid();
  const last=desk.present.length===1;
  if(!last&&desk.holder===b.student_id&&!notices().some(e=>e.kind==='card'))return handover(id);
  const m=open(L('Evidentiraj izlazak','Check out'),()=>desk.key===key);
  const save=async returned=>{
   const episode=desk.holds.get(b.student_id)?.custody_id;
   const done=await commit('gym_check_out',{p_id:id,p_key_returned:returned},L('Izlazak evidentiran.','Check-out recorded.'));
   if(!done||modal||!enabled()||last&&!returned)return;
   // A check-out does not prove that the student physically collected the ID.
   const h=desk.holds.get(b.student_id);
   if(h&&h.custody_id===episode&&canReturn(h))returnID(h,true);
  };
  m.body.append(badge(b.student_id),hint(L('Nakon izlaska vrati domsku kad sustav potvrdi da nema otvorenih zaduženja.','After check-out, return the residence ID once all holds are cleared.')));
  if(!last){m.body.append(confirmBtn(L('Potvrdi izlazak','Confirm check-out'),()=>save(false)));return;}
  m.body.append(hint(L('Posljednji izlazak. Je li kartica teretane vraćena na recepciju?','Last check-out. Has the gym card been returned to reception?')),
    confirmBtn(L('Kartica vraćena · potvrdi izlazak','Card returned · check out'),()=>save(true)),
    confirmBtn(L('Kartica nije vraćena','Card not returned'),()=>{
     m.body.replaceChildren(badge(b.student_id),hint(L('Otvorit će se prijava nestanka kartice teretane. Ulazak se obustavlja do rješenja. Domska ostaje na recepciji.','A missing card report suspends entry until resolved. The ID stays at reception.')),
       confirmBtn(L('Potvrdi izlazak bez kartice','Check out without gym card'),()=>save(false),'alert'));
    },'soft'));
 }
 function recoverKey(){
  const key=desk.key;
  const m=open(L('Povrat kartice teretane','Return gym card'),()=>desk.key===key&&!desk.present.length&&desk.c.card_held);
  m.body.append(hint(L('Potvrdi tek kada je kartica teretane ponovno na recepciji.','Confirm only after the gym card is back at reception.')),
   confirmBtn(L('Preuzeo/la sam karticu teretane','I received the gym card'),()=>commit('return_gym_access_card',{},L('Kartica teretane vraćena.','Gym card returned.'))));
 }
 function returnID(h,afterExit=false){
  const valid=()=>canReturn(desk.holds.get(h.student_id))&&desk.holds.get(h.student_id).custody_id===h.custody_id;
  if(!valid())return invalid();
  const m=open(afterExit?L('Izlazak evidentiran','Checked out'):L('Povrat domske iskaznice','Return residence ID'),valid);
  m.body.append(badge(h.student_id),hint(L('Provjeri identitet studenta i potvrdi fizički povrat domske iskaznice.','Verify the student’s identity and confirm physical return of the residence ID.')),
    confirmBtn(L('Domska vraćena studentu','Residence ID returned'),()=>commit('return_residence_card',{p_custody_id:h.custody_id,p_physical_confirmed:true},
     L('Povrat domske evidentiran.','Residence ID return recorded.'),x=>x===h.custody_id)));
  if(afterExit)m.body.append(confirmBtn(L('Domska ostaje na recepciji','Keep ID at reception'),()=>close(),'soft'));
 }


 // Fetch financial data only for a selected student. Use the date and
 // payment references to check entitlements instead of scanning the home.
 async function entitlements(id,d,schedule){
  const [p,b,av]=await Promise.all([
   all('gym_payments','id,kind,valid_from,valid_until',q=>q.eq('student_id',id).lte('valid_from',d).or('kind.eq.single,valid_until.gt.'+d)),
   all('gym_bookings','id,payment_id,kind,booking_date,slot_minute,duration_minutes,status,starts_at,ends_at,started_at,ended_at',q=>q.eq('student_id',id).eq('booking_date',d).in('status',['booked','active','done'])),
   schedule?rpc('gym_availability',{p_date:d}):{data:[]}]);
   const avOK=ok(av)&&av.data.length===36&&new Set(av.data.map(x=>x.slot_minute)).size===36&&av.data.every(x=>Number.isInteger(x.slot_minute)&&x.slot_minute>=360&&x.slot_minute<=1410&&x.slot_minute%30===0&&x.capacity===6&&Number.isInteger(x.available)&&x.available>=0&&x.available<=6&&['free','closed','past','full'].includes(x.status));
 const rowsOK=ok(p)&&ok(b)&&p.data.every(x=>uid(x.id)&&['month','single'].includes(x.kind)&&dayOK(x.valid_from)&&(x.kind==='single'||dayOK(x.valid_until)))&&b.data.every(x=>uid(x.id)&&uid(x.payment_id)&&dayOK(x.booking_date)&&['month','single'].includes(x.kind)&&['booked','active','done','cancelled','missed'].includes(x.status)&&Number.isInteger(x.slot_minute)&&Number.isInteger(x.duration_minutes)&&(x.status!=='done'||tsOK(x.started_at)&&tsOK(x.ended_at)&&Date.parse(x.ended_at)>=Date.parse(x.started_at)));
  if(!rowsOK||(schedule&&!avOK))failed();
  const paid=p.data.filter(x=>x.kind==='single'&&x.valid_from<=d).map(x=>x.id),spent=new Set();
  for(let i=0;i<paid.length;i+=75){
   const part=paid.slice(i,i+75);
   const other=await all('gym_bookings','id,payment_id',q=>q.eq('student_id',id).in('payment_id',part).in('status',['booked','active','done']));
   if(!ok(other)||other.data.some(x=>!part.includes(x.payment_id)))failed();
   for(const x of other.data)spent.add(x.payment_id);
  }
   const used=b.data.filter(x=>x.booking_date===d&&!['cancelled','missed'].includes(x.status)),usedMinutes=used.reduce((sum,x)=>sum+Math.max(x.duration_minutes,x.status==='done'?Math.ceil((Date.parse(x.ended_at)-Date.parse(x.started_at))/60000):0),0),slots=new Map(av.data.map(x=>[x.slot_minute,x]));
  const months=p.data.filter(x=>x.kind==='month'&&x.valid_from<=d&&d<x.valid_until);
  return {month:months.length>0,until:months.map(x=>x.valid_until).sort().pop()||null,
   single:paid.some(x=>!spent.has(x)),used,usedMinutes,slots,availability:av.data};
 }
 function studentForm(mode,selected=''){
  const walk=mode==='walk',book=mode==='book',pay=mode==='pay';
  const baseDay=wall().date;
  let id=selected,day=baseDay,token=0,previous='',len=0,slot='',payType='',way='',first=null;
  const incident=mode==='incident',info=mode==='lookup',reverse=mode==='void';
  const title=incident?L('Problem s domskom','Residence ID issue'):info?L('Provjeri članarinu','Check membership'):reverse?L('Storniraj uplatu','Reverse payment'):walk?L('Bez rezervacije','Walk-in'):book?L('Rezervacija','Booking'):L('Uplata','Payment');
  const valid=()=>baseDay===wall().date&&(incident||info||reverse||(pay?desk.prices:desk.booking))&&(!id||!!byId(id)?.active);
  const m=open(title,valid),body=m.body;
  const fields=el('div'),results=el('div','options'),search=el('input');search.type='search';search.autocomplete='off';
  search.placeholder=L('Ime, prezime, broj domske ili objekt-soba','Name, residence ID or building-room');
  function filter(){
   const q=norm(search.value);results.replaceChildren();if(!q)return;
   for(const p of desk.people.values()){
    if(!p.active||!matches(p,q,'all'))continue;
    const a=button('',name(p),()=>{id=p.id;selectStudent();});
    a.append(el('span','sub',meta(p.id)));results.append(a);
    if(results.childElementCount===8)break;
   }
   if(!results.childElementCount)results.append(hint(L('Nema aktivnih studenata za ovu pretragu.','No active students found.')));
  }
  search.oninput=filter;
  function lookup(){
   token++;id='';previous='';slot='';len=0;payType=way='';day=baseDay;first=null;
   const intro=incident?L('Odaberi studenta čija je domska zaboravljena ili izgubljena.','Find the student whose ID was left behind or lost.'):info?L('Pretraži studente za pregled važeće članarine i neiskorištenog treninga.','Find a student to check membership and available sessions.'):
    reverse?L('Pronađi studenta i odaberi pogrešnu uplatu. Storno je moguć samo ako uplata nije vezana uz rezervaciju.','Find the student and select the incorrect payment. Only unlinked payments can be reversed.'):
    pay?L('Ovdje evidentiraš primljenu uplatu za članarinu ili jedan trening. Dolazak se potvrđuje zasebno.','Record a received membership or single-session payment here. Check in separately.'):
    book?L('Odaberi studenta i termin za danas ili sljedeća dva dana. Dolazak potvrdi tek kad student dođe.','Book for today or the next two days. Check in only when the student arrives.'):
    L('Za studenta koji dolazi odmah bez rezervacije. Provjeri uplatu i preuzmi domsku prije potvrde ulaska.','For a walk-in now. Check payment and take the residence ID before confirming entry.');
   body.replaceChildren(hint(intro),node('label','',L('Pronađi studenta','Find a student'),search),results);
   filter();search.focus();
  }
  function selectStudent(){
   if(!valid())return invalid();
   if(incident)return newCase('id',id);
   const change=button('soft',L('Promijeni','Change'),lookup);
   const who=badge(id);who.className+=' identity';who.append(change);
   body.replaceChildren(who);
   if(book){
    const choices=[0,1,2].map(n=>[add(baseDay,n),L(...[['Danas','Today'],['Sutra','Tomorrow'],['Prekosutra','In two days']][n])+' · '+dateFmt(add(baseDay,n))]);
    const date=pick(L('Datum treninga','Workout date'),choices,day);
    date.field.onchange=()=>{day=date.field.value;len=0;slot='';void load(true);};body.append(date.label);
   }
   body.append(fields);void load(true);
  }
  m.refresh=()=>id?load(false):filter();
  async function load(reset){
   const seq=++token;
   if(reset){previous='';fields.replaceChildren(hint(L('Provjera podataka…','Checking records…')));}
   const alive=()=>modal===m&&seq===token&&current()&&!busy;
   try{
    const data=reverse?await recentPayments(id):await entitlements(id,day,book);
    if(!alive())return;
    if(!valid())return invalid();
    const sig=JSON.stringify([id,day,data,walk&&[entry(),desk.present.some(b=>b.student_id===id),desk.present.length===0,desk.holds.get(id)],pay?'':wall().minute]);
    if(sig===previous)return;
    previous=sig;
    const active=document.activeElement,controls=Array.from(fields.querySelectorAll('select'));
    const index=controls.indexOf(active);
    if(info)membership(fields,data);else if(reverse)voidResults(fields,data);else if(pay)payments(data);else training(data);
    if(index>=0)fields.querySelectorAll('select')[index]?.focus({preventScroll:true});
   }catch{
    if(!alive())return;
    previous='';fields.replaceChildren(el('p','problem',bad),button('soft confirm',L('Pokušaj ponovno','Retry'),()=>load(true)));
   }
  }
  function payments(data){
   const cost=k=>k==='month'?'20 €':'5 €';
   const plans=['month','single'],methods=['cash','card'];
   const available=k=>plans.includes(k)&&!data[k];
   if(!available(payType)){payType='';way='';}
   const group=(title,style)=>{
    const g=el('div','gp-choice '+style);
    const heading=identify(el('h3','gp-choice-label',title),style+'-label');
    g.setAttribute('role','group');g.setAttribute('aria-labelledby',heading.id);
    g.append(heading);return g;
   };
   const types=group(L('Što student plaća?','What is the student paying for?'),'gp-types');
   const how=group(L('Način plaćanja','Payment method'),'gp-methods');
   const options=new Map();
   function choice(group,key,label,svg,fn){
    const option=button('gp-option',label,fn,svg);
    option.dataset.option=key;
    option.setAttribute('aria-pressed','false');
    options.set(key,option);group.append(option);
    return option;
   }
   for(const k of plans){
    const month=k==='month';
    const title=month?L('Mjesečna članarina','Monthly membership'):L('Jednokratni trening','Single session');
    const opt=choice(types,k,title,null,()=>{
     if(!available(k)||payType===k)return;
     payType=k;way='';received.field.checked=false;sync();
    });
    const details=month?L('Mjesec dana od uplate, do 90 min dnevno.','Valid for one month from payment. Up to 90 min a day.'):
     L('Jedan trening od 120 minuta.','One 120-minute workout.');
    opt.append(el('strong','gp-price',cost(k)),el('small','',details));
    if(data[k]){
     opt.disabled=true;
     opt.append(el('b','gp-paid',month?L('Članarina je aktivna','Membership active'):L('Već plaćeno · neiskorišteno','Paid · unused')));
    }
   }
   fields.replaceChildren(types);
   if(!plans.some(available)){
    fields.append(hint(L('Obje su opcije već plaćene. Možeš prijeći na dolazak ili rezervaciju.','Both options are paid. You can proceed to check-in or booking.')));
    return;
   }
   for(const k of methods)choice(how,k,method(k),k==='cash'?'cash':'pay',()=>{
    if(!available(payType)||way===k)return;
    way=k;received.field.checked=false;sync();
   });
   const info=el('p','gp-paynote');info.setAttribute('role','status');
   const received=check(L('Potvrđujem da je uplata primljena.','I confirm that payment was received.'));
   const submit=confirmBtn(L('Evidentiraj uplatu','Record payment'),()=>{
    if(!valid()||!received.field.checked||!available(payType)||!methods.includes(way))return;
    commit('record_gym_payment',{p_student:id,p_kind:payType,p_method:way},
     person(id)+' · '+kind(payType)+' · '+cost(payType)+' · '+method(way),uid);
   });
   function sync(){
    for(const [key,a] of options){
     a.setAttribute('aria-pressed',String(key===payType||key===way));
     if(methods.includes(key))a.disabled=!available(payType);
    }
    const ready=available(payType)&&methods.includes(way);
    received.field.disabled=!ready;
    submit.disabled=!ready||!received.field.checked;
    submit.lastChild.textContent=L('Evidentiraj uplatu','Record payment')+(payType?' · '+cost(payType):'');
    info.textContent=way==='card'?L('Potvrdi tek kad POS uređaj odobri plaćanje. Dormsy samo bilježi uplatu.','Wait for the terminal to approve payment. Dormsy only records it.'):
     way==='cash'?L('Preuzmi gotovinu i provjeri iznos prije potvrde.','Collect the cash and verify the amount before confirming.'):
     payType?L('Odaberi kako je student platio.','Select how the student paid.'):
      L('Odaberi vrstu uplate pa način plaćanja.','Choose the payment type, then the payment method.');
   }
   received.field.onchange=sync;
   fields.append(how,info,received.label,submit);sync();
  }
  // Keep the existing per-booking staff actions within student lookup.
  // No completed or cancelled visits are rendered in the planner.
  function reservation(b){
   if(b.status!=='booked'||!tsOK(b.starts_at)||!tsOK(b.ends_at))return;
   const card=el('div','gp-booked');
   card.append(el('strong','',L('Rezervirano ','Booked ')+clock(b.slot_minute)+' – '+clock(b.slot_minute+b.duration_minutes)));
   fields.append(card);
   const cancel=Date.now()<Date.parse(b.starts_at);
   if(!cancel&&Date.now()<Date.parse(b.ends_at)){
    card.append(hint(L('Dolazak potvrdi u planeru.','Check in using the planner.')));return;
   }
   const label=cancel?L('Otkaži rezervaciju','Cancel booking'):L('Obradi istekli termin','Process expired slot');
   const actions=el('div');
   function ask(){
    const confirm=confirmBtn(cancel?L('Potvrdi otkazivanje','Confirm cancellation'):L('Potvrdi obradu','Process'),()=>{
     if(!valid()||day!==b.booking_date||(cancel?Date.now()>=Date.parse(b.starts_at):Date.now()<Date.parse(b.ends_at)))return invalid();
     commit(cancel?'cancel_gym_session':'mark_gym_missed',{p_id:b.id},cancel?L('Rezervacija otkazana.','Booking cancelled.'):L('Termin obrađen.','Slot processed.'));
    },'alert');
    actions.replaceChildren(hint(cancel?L('Osloboditi ovaj termin?','Release this slot?'):L('Evidentirano čekanje ili izvanredno zatvaranje sprječava upis nedolaska. Obraditi termin?','Recorded waits and emergency closures prevent a no-show. Process this slot?')),
     confirm,button('ghost',L('Odustani','Back'),reset));
   }
   function reset(){actions.replaceChildren(button('soft',label,ask));}
   reset();card.append(actions);
  }
  function training(data){
   const {used,usedMinutes,slots}=data;
   const w=wall(),wasFirst=first;first=!desk.present.length;
   fields.replaceChildren();
   if(book)used.forEach(reservation);
   if(walk){
    if(desk.present.some(b=>b.student_id===id))return fields.append(hint(L('Student je već u teretani.','Already checked in.')));
    if(desk.holds.get(id)?.needs_verification)return fields.append(hint(L('Prvo provjeri domsku iskaznicu.','Verify the residence ID first.')));
    if(!entry()||pendingWait().length)return fields.append(hint(L('Ulazak trenutačno nije moguć. Provjeri radno vrijeme, karticu i popunjenost.','Entry unavailable. Check opening hours, gym card and capacity.')));
    const existing=used.find(b=>b.status==='booked'&&b.slot_minute<=w.minute&&w.minute<b.slot_minute+b.duration_minutes);
    if(existing)return fields.append(hint(L('Student već ima termin. Potvrdi dolazak u planeru.','Already booked. Check in from the planner.')),
     button('soft confirm',L('Povratak na dolaske','Back to arrivals'),()=>{close();void update(new Set(['bookings']));}));
   }
   if(!data.month&&!data.single){
    fields.append(hint(L('Za odabrani datum nema važeće uplate.','No valid payment for the selected date.')),
     button('soft confirm',L('Evidentiraj uplatu','Record payment'),()=>studentForm('pay',id)));return;
   }
   const available=[...(data.month?[60,90]:[]),...(data.single?[120]:[])];
   const trainingKind=n=>n===120?'single':'month';
   function fits(start,n){
    const k=trainingKind(n),now=wall();
    if(!available.includes(n)||!Number.isInteger(start)||start<360||start+n>1440||
     usedMinutes+n>(k==='single'?120:90)||used.some(x=>x.kind==='single'||k==='single'||(x.slot_minute<start+n&&x.slot_minute+x.duration_minutes>start)))return false;
    if(walk)return day===now.date&&start===now.minute&&entry()&&!pendingWait().length;
    if(start%30!==0||day<now.date||day>add(now.date,2)||day===now.date&&start<=now.minute)return false;
    for(let i=start;i<start+n;i+=30){const s=slots.get(i);if(!s||s.status!=='free'||s.available<1)return false;}
    return true;
   }
   const durations=available.filter(n=>walk?fits(w.minute,n):[...slots.keys()].some(t=>fits(t,n)));
   if(!durations.length){
    fields.append(hint(L('Nema dostupnih termina. Provjeri dnevni limit, postojeće rezervacije i radno vrijeme.','No available sessions. Check the daily limit, existing bookings and opening hours.')));return;
   }
   if(!durations.includes(len)){len=0;slot='';}
   const duration=pick(L('Trening','Workout'),[['',L('Odaberi trajanje','Select duration')],...durations.map(n=>[n,kind(trainingKind(n))+' · '+n+' min'])],len||'');
   const choices=el('div');fields.append(duration.label,choices);
   function options(){
    choices.replaceChildren();if(!len)return;
    const n=len,k=trainingKind(n);
    if(walk){
     const isFirst=first;
     const text=isFirst?L('Domska preuzeta i kartica predana','ID received and gym card issued'):L('Domska preuzeta · potvrdi dolazak','ID received · check in');
     choices.append(hint(L('Trening do ','Workout until ')+clock(w.minute+n)+'. '+(isFirst?
      L('Prvom studentu predaj karticu teretane.','Hand the gym card to the first student.'):L('Potvrdi kada je domska na recepciji.','Confirm when the residence ID is at reception.'))),
      confirmBtn(text,()=>{
       if(!valid()||isFirst!==!desk.present.length||!fits(wall().minute,n)||wall().minute!==w.minute)return invalid();
       commit('gym_walk_in',{p_student:id,p_kind:k,p_duration:n,p_card_confirmed:true,p_key_confirmed:isFirst},L('Dolazak evidentiran.','Arrival recorded.'),uid);
      }));
     if(wasFirst!==null&&isFirst!==wasFirst)choices.prepend(hint(L('Promijenilo se stanje kartice. Provjeri prije potvrde.','Gym card status changed. Review before confirming.')));
    }else{
     const hits=[...slots.keys()].filter(start=>fits(start,n)).sort((a,b)=>a-b);
     if(!hits.includes(Number(slot)))slot='';
     const start=pick(L('Slobodan termin','Available slot'),[['',L('Odaberi termin','Select a slot')],...hits.map(t=>[t,clock(t)+' – '+clock(t+n)])],slot);
     const submit=confirmBtn(L('Potvrdi rezervaciju','Confirm booking'),()=>{
      if(!valid()||!slot||!fits(Number(slot),n))return invalid();
      commit('book_gym_session',{p_student:id,p_date:day,p_minute:Number(slot),p_duration:n,p_kind:k},
       L('Rezervacija spremljena. Dolazak potvrdi zasebno.','Booked. Check in separately.'),uid);
     });
     submit.disabled=!slot;start.field.onchange=()=>{slot=start.field.value;submit.disabled=!slot;};
     choices.append(start.label,submit);
    }
   }
   duration.field.onchange=()=>{len=Number(duration.field.value);slot='';options();};options();
  }
  if(id)selectStudent();else lookup();
 }


 let revision=0;
 async function refresh(changes,ack=false){
  if(!current())return true;
  if(busy||reading)return false;
  const epoch=++revision,n=gen;
  const alive=()=>epoch===revision&&gen===n&&current();
  reading=true;
  try{
   if(!online())failed();
   let next;
   try{next=await snapshot(changes);}
   catch(error){
    // A check-in or a transfer may commit between two parallel SELECTs.
    // Allow one reconciliation before showing a stale snapshot.
    if(!alive()||!online()||error.message!=='incomplete snapshot')throw error;
    await new Promise(resolve=>setTimeout(resolve,150+Math.random()*90));
    if(!alive()||!online())throw error;
    next=await snapshot(new Set(['sync']));
   }
   if(!alive())return true;
   if(!online())failed();
   desk=next;lastRead=Date.now();stale=false;
   if(ack){uncertain=false;reviewActor=null;}
   draw();
   if(modal&&!modal.valid()){close();toast(changed);}
   else if(modal?.refresh)await modal.refresh();
   return true;
  }catch{
   if(alive()){
    stale=true;close();draw();
   }
   return true;
  }finally{if(alive())reading=false;}
 }
 // Never replay an ambiguous write. Invalidate older reads and retrieve a
 // server snapshot even when a write did not return a known result.
 async function commit(methodName,args,success,accept=x=>x===true){
  if(busy||!current())return false;
  if(!enabled()||modal&&!modal.valid()){invalid();return false;}
  const n=gen;
  ++revision;reading=false;busy=true;close(false);
  const app=document.getElementById('restored-app');app.inert=true;
  host.setAttribute('aria-busy','true');toast(L('Spremanje…','Saving…'));
  let response;
  try{response=await write(methodName,args);}catch{response=null;}
  if(n!==gen||!current())return false;
  const done=!!response&&!response.error&&accept(response.data);
  const code=response?.error?.message;
  const known=Object.hasOwn(errors,code)?errors[code]:
    ['PGRST202','42883'].includes(response?.error?.code)?[needsSQL(),needsSQL()]:null;
  uncertain=!done&&!known;
  busy=false;stale=true;
  toast(done?success:known?L(...known):L('Ishod spremanja nije potvrđen.','Could not confirm the save.'));
  await refresh(new Set(['sync']));
  if(n===gen&&current()){app.inert=false;host.removeAttribute('aria-busy');}
  return n===gen&&current()&&done&&!stale;
 }
 function tick(){
  if(!current()||busy)return;
  const w=wall(),next=w.date+':'+w.minute;
  if(!online()||lastRead&&Date.now()-lastRead>=45000){
   if(!stale){stale=true;close();draw();}
   return;
  }
  if(!desk||stale||next===minuteKey)return;
  if(w.date!==desk.day){stale=true;close();draw();void refresh(new Set(['sync']));return;}
  draw();
  const boundary=t=>Date.parse(t)>lastRead&&Date.parse(t)<=Date.now();
  if(!reading&&(w.minute===360||desk.schedule?.some(e=>boundary(e.starts_at)||boundary(e.ends_at)))){
   void refresh(new Set(['check']));return;
  }
  if(modal&&!modal.valid()){close();toast(changed);}
  else if(modal?.refresh&&!reading)void modal.refresh();
 }
 async function render(target){
  hide();if(!live())return;
  host=target;serial=api.serial();actor=api.account().id;uncertain=reviewActor===actor;
  window.addEventListener('dormsy:reconnected',reconnected);
  frame();timer=setInterval(tick,1000);
  await refresh(new Set(['sync']));
 }
 async function update(changes=new Set(['sync'])){
  if(!current())return true;
  if(busy||reading)return false;
  if(!stale&&changes.size===1&&changes.has('payments')){
   if(modal?.refresh)await modal.refresh();
   return true;
  }
  return refresh(changes);
 }
 return {render,update,hide};
};
})();

