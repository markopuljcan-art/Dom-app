/* V2.4.8.11 - automatic due arrivals, one-click physical ID receipt. */
(()=>{'use strict';
window.createDomGymReception=function(api){
 const {L,el,btn,panel,wall,add,dateFmt,stamp,clock,query,rpc,write}=api;
 let gen=0,busy=false,dialog=null,latest=null,selected='',day='',notice=null,search='',searchMode='all',uncertain=false;
 let queueTimer=null, refreshDesk=null, rosterCache=null;
 // The roster is scoped to this verified session only. Avoid loading every profile on each check-in.
 async function rosterRead(force=false){
  if(!force&&rosterCache&&rosterCache.until>Date.now())return rosterCache.value;
  const serial=api.serial(), value=await all('profiles','id,first_name,last_name,card_number,pavilion,room_number,active',q=>q.eq('role','student'));
  if(live()&&serial===api.serial()&&ok(value))rosterCache={value,until:Date.now()+180000};
  return value;
 }
 function stopQueue(){if(queueTimer!==null){clearInterval(queueTimer);queueTimer=null;}}
 let deskActor=null,folds=Object.create(null),arrivalState={mode:'all',text:'',id:''},bookingState={mode:'all',text:'',id:'',date:'',kind:'month',duration:60};
 function resetDesk(){folds=Object.create(null);arrivalState={mode:'all',text:'',id:''};bookingState={mode:'all',text:'',id:'',date:'',kind:'month',duration:60};selected='';search='';searchMode='all';day='';notice=null;uncertain=false;}
 function fold(host,id,title,subtitle,initial=false,nested=false){const root=el('details',nested?'gs-subfold':'dc-panel gs-fold');root.id=id;root.open=Object.hasOwn(folds,id)?folds[id]:initial;const sum=el('summary','gs-fold-head'),text=el('div','gs-fold-label'),meta=el('span','gs-fold-meta',subtitle),chev=el('span','gs-fold-chevron');chev.setAttribute('aria-hidden','true');text.append(el('strong','',title),meta);sum.append(text,chev);const body=el('div','gs-fold-body');root.append(sum,body);root.addEventListener('toggle',()=>{if(root.isConnected)folds[id]=root.open;});host.append(root);return{root,body,meta};}
 function fixedPanel(host,id,title,subtitle){const root=el('section','dc-panel gs-fold gs-fixed-panel');root.id=id;const head=el('div','gs-fixed-head'),text=el('div','gs-fold-label'),meta=el('span','gs-fold-meta',subtitle);text.append(el('strong','',title),meta);head.append(text);const body=el('div','gs-fold-body');root.append(head,body);host.append(root);return{root,body,meta};}
 const searchOptions=()=>[['all',L('Sva polja','All fields')],['first',L('Ime','First name')],['last',L('Prezime','Last name')],['name',L('Ime i prezime','Full name')],['card',L('Broj domske iskaznice','Residence ID number')],['room',L('Broj objekta – sobe','Building – room number')]];
 const searchHint=mode=>({all:L('Ime, prezime, broj domske ili objekt-soba','First name, last name, ID or building-room'),first:L('Upiši ime','Enter first name'),last:L('Upiši prezime','Enter last name'),name:L('Upiši ime i prezime','Enter full name'),card:L('Upiši broj domske iskaznice','Enter residence ID number'),room:L('Npr. 001-203','E.g. 001-203')})[mode]||'';
 function lookup(host,st,roster,norm,matches,person,onChange,{allowAll=false,compact=false}={}){const field=input('search',st.text),mode=select(searchOptions(),st.mode),choose=select([],'');field.autocomplete='off';const result=el('p','restored-muted gs-search-result');result.setAttribute('aria-live','polite');const row=el('div','gs-form gs-search');row.append(label(L('Filtriraj prema','Filter by'),mode),label(L('Pronađi studenta','Find student'),field));const chooseLabel=label(L('Student','Student'),choose);host.append(row,chooseLabel,result);
 function update(changed){st.text=field.value;st.mode=mode.value;field.placeholder=searchHint(st.mode);const q=norm(st.text),hits=roster.filter(p=>matches(p,q,st.mode));if(changed)st.id=q&&hits.length===1?hits[0].id:'';else if(!hits.some(p=>p.id===st.id))st.id='';choose.replaceChildren(...[['',allowAll&&!q?L('Svi studenti','All students'):L('Odaberi studenta','Select student')],...hits.map(p=>[p.id,person(p.id)])].map(([v,t])=>{const o=el('option','',t);o.value=v;return o;}));choose.value=st.id;choose.disabled=!hits.length;if(compact){chooseLabel.hidden=!q||hits.length<=1;result.hidden=!!st.id||!q;}result.textContent=!hits.length?L('Nema studenata koji odgovaraju pretrazi.','No students match the search.'):st.id?L('Student je odabran.','Student selected.'):q?L(`Pronađeno: ${hits.length}. Odaberi točnog studenta.`,`Matches: ${hits.length}. Select the correct student.`):allowAll?L('Prikaz svih studenata.','Showing all students.'):L(`Aktivnih studenata: ${hits.length}.`,`Active students: ${hits.length}.`);onChange();}
 field.oninput=()=>update(true);mode.onchange=()=>update(true);choose.onchange=()=>{st.id=choose.value;update(false);};update(false);return {field,mode,choose};}

 const live=()=>api.ready()&&api.account()?.role==='reception'&&api.account()?.residenceId==='igk';
 const valid=(n,s,h)=>live()&&n===gen&&s===api.serial()&&h.isConnected;
 const uid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
 const ok=r=>r&&!r.error&&Array.isArray(r.data);
 const cash=x=>new Intl.NumberFormat(L('hr-HR','en-IE'),{style:'currency',currency:'EUR'}).format(x/100);
 const kind=x=>x==='month'?L('Članarina','Membership'):L('Jednokratno','Single session');
 const method=x=>x==='cash'?L('Gotovina','Cash'):L('Kartica','Card');
 const state=x=>L(...({booked:['Rezervirano','Booked'],active:['U tijeku','In progress'],done:['Završeno','Completed'],cancelled:['Otkazano','Cancelled'],missed:['Nije došao','No-show']}[x]||['Nepoznato','Unknown']));
 const errors={MEMBERSHIP_ALREADY_PAID:['Članarina još vrijedi.','Membership is still valid.'],SINGLE_ALREADY_PAID:['Postoji neiskorištena jednokratna uplata.','An unused single payment already exists.'],ACCESS_DENIED:['Nemaš ovlasti.','Access denied.'],GYM_NOT_AVAILABLE:['Teretana nije dostupna.','Gym unavailable.'],GYM_RULES_NOT_CONFIGURED:['Pravila nisu potvrđena.','Rules not configured.'],STUDENT_NOT_AVAILABLE:['Student nije aktivan ili nije iz ovog doma.','Student is inactive or outside this residence.'],BOOKING_NOT_AVAILABLE:['Rezervacija više nije dostupna.','Booking is no longer available.'],ARRIVAL_OUTSIDE_SLOT:['Dolazak je izvan rezerviranog termina ili je teretana zatvorena.','Arrival outside the booked slot or gym closed.'],GYM_CAPACITY_REACHED:['Kapacitet je popunjen.','Capacity reached.'],PAYMENT_REQUIRED:['Nema valjane uplate.','Valid payment required.'],RESIDENCE_CARD_REQUIRED:['Potvrdi preuzimanje domske iskaznice.','Confirm residence card custody.'],ACCESS_CARD_CONFIRMATION_REQUIRED:['Potvrdi izdavanje kartice teretane.','Confirm gym access card issue.'],ACCESS_CARD_NOT_RETURNED:['Kartica teretane nije vraćena.','Gym access card not returned.'],ACCESS_CARD_STATE_INVALID:['Stanje kartice nije valjano.','Invalid access card state.'],OTHER_STUDENTS_STILL_INSIDE:['Drugi studenti su još unutra.','Other students are still inside.'],ACCESS_CARD_ALREADY_RETURNED:['Kartica je već vraćena.','Card already returned.'],ACTIVITY_CLOSED:['Teretana je zatvorena.','Gym is closed.'],OUTSTANDING_ACTIVITIES:['Student još ima aktivna zaduženja. Iskaznica se ne smije vratiti.','The student still has outstanding activities. Do not return the residence ID.'],PHYSICAL_CONFIRMATION_REQUIRED:['Potrebna je potvrda fizičkog povrata iskaznice.','Physical confirmation of the residence ID return is required.'],CUSTODY_NOT_OPEN:['Iskaznica više nije u otvorenoj evidenciji. Provjeri stanje.','This custody record is no longer open. Check the current records.']};
 Object.assign(errors,{STUDENT_ALREADY_INSIDE:['Student je već evidentiran u teretani.','Student is already checked in.'],USE_EXISTING_BOOKING:['Student ima aktualnu rezervaciju. Potvrdi dolazak za nju.','Student has a current booking. Check in using that booking.'],DATE_OUT_OF_RANGE:['Rezervacija je moguća samo danas i dva dana unaprijed.','Bookings are available today and two days ahead.'],INVALID_SLOT:['Neispravan termin ili trajanje.','Invalid time or duration.'],GYM_CLOSED:['Teretana je zatvorena u tom terminu.','Gym is closed during that slot.'],SLOT_IN_PAST:['Termin je već počeo. Odaberi sljedeći slobodan termin.','Slot has already started. Select the next available slot.'],DAILY_LIMIT_REACHED:['Dosegnuto je dnevno ograničenje treninga.','Daily workout limit reached.'],OVERLAPPING_BOOKING:['Student već ima rezervaciju u tom terminu.','Student already has an overlapping booking.'],
 GYM_CARD_STATE_CHANGED:['Stanje kartice se promijenilo. Provjeri osvježene podatke.','Card state changed. Check refreshed data.'],GYM_CARD_NOT_IN_USE:['Kartica trenutačno nije u uporabi.','Card is not currently in use.'],STUDENT_NOT_INSIDE:['Student više nije evidentiran u teretani.','Student is no longer recorded as present.'],CONFIRMATION_REQUIRED:['Potrebna je potvrda lokacije.','Location confirmation required.'],INVALID_CARD_LOCATION:['Neispravna lokacija kartice.','Invalid card location.'],NOTE_REQUIRED:['Potrebna je napomena.','A note is required.'],INVALID_GYM_OPERATION:['Neispravan događaj ili opis.','Invalid event or description.'],OVERLAPPING_CLOSURE:['Zatvaranje se preklapa s postojećim.','Closure overlaps an existing closure.'],INVALID_CLOSURE:['Neispravan interval zatvaranja.','Invalid closure interval.'],INVALID_RECURRENCE:['Neispravno ponavljanje.','Invalid recurrence.'],CLOSURE_NOT_ALLOWED:['Zatvaranje nije dopušteno.','Closure not allowed.'],CLOSURE_ALREADY_ENDED:['Zatvaranje je već završilo.','Closure already ended.'],CLOSURE_NOT_FOUND_OR_STALE:['Pravilo više nije dostupno.','Closure rule no longer available.'],INVALID_OCCURRENCE:['Termin više nije valjan.','Occurrence no longer valid.']});
 function verifyCustody(custody,openCustody){
 const units=x=>(typeof x==='number'||typeof x==='string'&&/^\d+$/.test(x))&&Number.isSafeInteger(Number(x))&&Number(x)>=0;
 return ok(custody)&&ok(openCustody)&&custody.data.length===openCustody.data.length&&new Set(custody.data.map(x=>x.custody_id)).size===custody.data.length&&new Set(custody.data.map(x=>x.student_id)).size===custody.data.length&&custody.data.every(x=>uid(x.custody_id)&&uid(x.student_id)&&openCustody.data.some(y=>y.id===x.custody_id&&y.student_id===x.student_id&&y.returned_at===null)&&units(x.outstanding_units)&&typeof x.needs_verification==='boolean'&&Array.isArray(x.obligations)&&x.obligations.every(z=>typeof z.activity_code==='string'&&units(z.remaining)&&Number(z.remaining)>0)&&x.obligations.reduce((a,z)=>a+Number(z.remaining),0)===Number(x.outstanding_units)&&x.status===(Number(x.outstanding_units)===0?'ready':'held'));
 }
 function close(){if(dialog){const d=dialog;dialog=null;if(d.open)d.close();d.remove();}}
 function hide(){++gen;refreshDesk=rosterCache=null;stopQueue();close();latest=null;deskActor=null;resetDesk();}
 // Stable pagination, with a hard cap that fails closed instead of silently omitting rows.
 async function all(table,cols,filter){let data=[];for(let i=0;i<50;i++){const r=await query(table,cols,q=>filter(q).order('id').range(i*200,i*200+199));if(!ok(r)||r.data.length>200)return {error:true};data.push(...r.data);if(r.data.length<200)return new Set(data.map(x=>x.id)).size===data.length?{data}:{error:true};}return{error:true};}
 // The linked custody episode records an actual return, not just absence of an open record.
 async function linkedCustody(visits){
  const ids=[...new Set(visits.filter(b=>b.status==='done'&&uid(b.id)&&tsOK(b.started_at)).map(b=>b.id))];
  const links=[],episodes=[];
  for(let i=0;i<ids.length;i+=100){const part=ids.slice(i,i+100),r=await all('card_custody_items','id,custody_id,gym_booking_id,confirmed_at',q=>q.in('gym_booking_id',part));if(!ok(r))return null;links.push(...r.data);}
  if(links.some(x=>x.card_custody?.residence_id!=='igk'||!uid(x.id)||!uid(x.custody_id)||!ids.includes(x.gym_booking_id)||!tsOK(x.confirmed_at))||new Set(links.map(x=>x.gym_booking_id)).size!==links.length)return null;
  const episodeIds=[...new Set(links.map(x=>x.custody_id))];
  for(let i=0;i<episodeIds.length;i+=100){const part=episodeIds.slice(i,i+100),r=await all('card_custody','id,student_id,opened_at,returned_at,returned_by,needs_verification',q=>q.in('id',part));if(!ok(r))return null;episodes.push(...r.data);}
  if(episodes.length!==episodeIds.length||new Set(episodes.map(x=>x.id)).size!==episodes.length||episodes.some(x=>!episodeIds.includes(x.id)||!uid(x.student_id)||!tsOK(x.opened_at)||typeof x.needs_verification!=='boolean'||(x.returned_at!==null&&(!tsOK(x.returned_at)||!uid(x.returned_by)||Date.parse(x.returned_at)<Date.parse(x.opened_at)))))return null;
  return new Map(links.map(x=>[x.gym_booking_id,{link:x,episode:episodes.find(y=>y.id===x.custody_id)}]));
 }
 const label=(title,field)=>{field.setAttribute('aria-label',title);const a=el('label','dc-field');a.append(el('span','',title),field);return a;};
 function select(options,value){const s=el('select');for(const [v,t] of options){const o=el('option','',t);o.value=v;s.append(o);}s.value=value;return s;}
 const warning=(host,hr,en)=>{const p=el('p','gs-error',L(hr,en));p.setAttribute('role','alert');host.append(p);};
 function action(host,n,s,title,body,checks,go){if(!valid(n,s,host)||busy||uncertain)return;close();const d=dialog=el('dialog','gs-dialog');d.id='gym-staff-confirm';d.setAttribute('aria-labelledby','gym-staff-confirm-title');const h=el('h2','',title);h.id='gym-staff-confirm-title';d.append(h,el('p','',body));const fields=[];for(const txt of checks){const cb=el('input');cb.type='checkbox';const l=el('label','gs-check');l.append(cb,el('span','',txt));fields.push(cb);d.append(l);}const bar=el('div','dc-actions'),cancel=btn('dc-btn',L('Odustani','Cancel'),close),confirm=btn('dc-btn primary gs-primary',L('Potvrdi','Confirm'),()=>{if(!valid(n,s,host)||busy||uncertain||fields.some(c=>!c.checked))return;close();void go();});confirm.disabled=fields.length>0;fields.forEach(c=>c.onchange=()=>confirm.disabled=fields.some(f=>!f.checked));bar.append(cancel,confirm);d.append(bar);d.addEventListener('close',()=>{if(dialog===d){dialog=null;d.remove();}});document.body.append(d);d.showModal();cancel.focus();}
 async function mutate(host,n,s,name,args,message,check){if(!valid(n,s,host)||busy||uncertain)return;const actor=api.account().id;busy=true;notice=null;await render(host,false);if(!live()||api.serial()!==s||api.account().id!==actor){busy=false;if(latest&&live())void render(latest);return;}let r;try{r=await write(name,args);}catch(e){r={error:e};}busy=false;if(r?.error){const code=String(r.error.message||''),known=errors[code]||(code.startsWith('CLOSURE_CONFLICTS')?['Postoje rezervirani ili aktivni treninzi. Zatvaranje nije spremljeno.','Booked or active workouts conflict. Closure not saved.']:null);if(known)notice=['error',known];else{uncertain=true;notice=['error',['Ishod zahtjeva nije potvrđen. Provjeri stanje u bazi prije ponavljanja.','Request outcome not confirmed. Verify database records before repeating.']];}}else if(check(r?.data)){notice=['success',message];if(['gym_check_in','gym_walk_in'].includes(name)){arrivalState.text='';arrivalState.id='';folds['gym-schedule']=true;}}else{uncertain=true;notice=['error',['Odgovor servera nije potvrđen. Provjeri evidenciju.','Server response unconfirmed. Verify records.']];}if(latest&&live()&&api.account().id===actor){await render(latest);if(notice?.[0]==='success'&&name==='gym_walk_in')latest.querySelector('#gym-schedule input[type=search]')?.focus({preventScroll:true});}else if(latest&&live()){notice=null;uncertain=false;await render(latest);}}
 // V2.4.8.1: reception-only operational recording; current state is still server-owned.
 const tsOK=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
 const eventId=x=>Number.isSafeInteger(Number(x))&&Number(x)>0&&x!==null&&x!=='';
 const locNames={reception:['Na recepciji','At reception'],with_student:['Kod studenta','With student'],in_gym:['U teretani','In gym'],unknown:['Lokacija nije poznata','Location unknown'],missing:['Nije vraćena','Not returned']};
 const locName=x=>L(...(locNames[x]||['Nepoznato','Unknown']));
 const dayOK=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
 const zfmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Zagreb',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 function wallISO(d,m){if(!dayOK(d)||!Number.isInteger(m)||m<0||m>1440)return null;const t=Date.parse(d+'T00:00:00Z')+m*60000,target=new Date(t).toISOString().slice(0,16),hits=[];for(let off=-180;off<=180;off+=30){const at=new Date(t+off*60000),p=Object.fromEntries(zfmt.formatToParts(at).map(x=>[x.type,x.value]));if(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`===target)hits.push(at.toISOString());}return hits.length===1?hits[0]:null;}
 const input=(type,value='')=>{const f=el('input');f.type=type;f.value=value;return f;};
 const textNote=(max=500)=>{const f=el('textarea');f.rows=3;f.maxLength=max;return f;};
 function drawCardLocation(ctx){
  const {host,n,s,locBody,location,active,activeOK,coherent,c,person,shortPerson,peopleOK,keyValue,keyHint,topMeta,o}=ctx;
  const can=()=>valid(n,s,host)&&!busy&&!uncertain;
  const confirm=(title,body,checks,name,args,msg,check)=>action(host,n,s,title,body,checks,()=>mutate(host,n,s,name,args,msg,check));
  const v=location&&!location.error?location.data:null;
  const consistent=coherent&&v&&Object.hasOwn(locNames,v.location)&&v.card_held===c.card_held&&v.missing_owner===c.missing_owner&&(v.issued_at===c.issued_at||tsOK(v.issued_at)&&tsOK(c.issued_at)&&Date.parse(v.issued_at)===Date.parse(c.issued_at))&&(v.latest_event_id===null||eventId(v.latest_event_id))&&(v.location!=='with_student'||uid(v.holder_student_id)&&active.data.some(b=>b.student_id===v.holder_student_id))&&(!v.card_held?v.location==='reception'&&o.active_count===0:v.location!=='reception');
  const row=el('div','gs-card-options');row.setAttribute('role','group');row.setAttribute('aria-label',L('Evidentiraj lokaciju kartice','Record card location'));
  const atDesk=btn('dc-btn gs-card-choice',L('Na recepciji','At reception'),()=>{
   if(!can()||!consistent||!v.card_held||o.active_count!==0)return;
   confirm(L('Potvrdi povrat kartice teretane','Confirm gym access card return'),L('Kartica je fizički vraćena na recepciju. Domsku iskaznicu vrati zasebno.','The gym card has physically been returned to reception. Return the residence ID separately.'),[L('Karticu teretane sam fizički preuzeo/la.','I have physically received the gym card.')],'return_gym_access_card',{},L('Povrat kartice evidentiran.','Card return recorded.'),x=>x===true);
  });
  const handed=btn('dc-btn gs-card-choice',L('Predano','Handed over'),()=>{
   if(!can()||!consistent)return;
   if(!v.card_held){const target=host.querySelector('#gym-schedule');if(target){target.open=true;folds[target.id]=true;target.scrollIntoView({block:'start',behavior:'smooth'});target.querySelector('input[type="search"]')?.focus({preventScroll:true});}return;}
   if(!o.active_count||v.missing_owner||!peopleOK||!tsOK(v.issued_at))return;
   form.hidden=false;holder.focus();
  });
  const form=el('div','gs-card-form');form.hidden=true;
  const holder=select([['',L('Odaberi prisutnog studenta','Choose present student')],...(activeOK?active.data.map(b=>[b.student_id,person(b.student_id)]):[])],v?.holder_student_id||'');
  const error=el('p','gs-error');error.setAttribute('role','alert');
  const submit=btn('dc-btn primary gs-primary',L('Potvrdi predaju','Confirm handover'),()=>{
   if(!can()||!consistent||!v.card_held||v.missing_owner||!peopleOK||!tsOK(v.issued_at))return;
   const student=holder.value;if(!active.data.some(b=>b.student_id===student)){error.textContent=L('Odaberi studenta koji je trenutačno u teretani.','Select a student who is currently in the gym.');return;}
   confirm(L('Potvrdi predaju kartice','Confirm card handover'),person(student),[L('Potvrđujem da je kartica teretane predana ovom studentu.','I confirm the gym card was handed to this student.')],'record_gym_card_location',{p_location:'with_student',p_student:student,p_expected_issued_at:v.issued_at,p_expected_event_id:v.latest_event_id,p_confirmed:true,p_note:''},L('Predaja kartice evidentirana.','Card handover recorded.'),eventId);
  });
  holder.onchange=()=>{error.textContent='';submit.disabled=!holder.value;};submit.disabled=!holder.value;
  const formActions=el('div','dc-actions');formActions.append(btn('dc-btn',L('Odustani','Cancel'),()=>{form.hidden=true;handed.focus();}),submit);form.append(label(L('Kartica predana studentu','Card handed to student'),holder),error,formActions);
  const hint=el('p','gs-card-help');hint.setAttribute('aria-live','polite');
  row.append(atDesk,handed);locBody.append(el('div','gs-card-control-label',L('Evidentiraj lokaciju kartice','Record card location')),row,hint,form);
  if(!consistent){keyValue.textContent=L('Nije potvrđeno','Unconfirmed');keyHint.textContent='';topMeta.textContent=L('Potrebno osvježenje podataka','Refresh required');atDesk.disabled=handed.disabled=true;hint.textContent=L('Podaci o kartici nisu dostupni ili usklađeni. Osvježi podatke.','Card records are unavailable or inconsistent. Refresh records.');return;}
  const isAtDesk=!v.card_held;
  keyValue.textContent=isAtDesk?L('Na recepciji','At reception'):L('Predano','Handed over');
  keyValue.dataset.location=isAtDesk?'reception':'handed';
  topMeta.textContent=L('Trenutno stanje teretane','Current gym status');
  const details=[];
  if(v.missing_owner){details.push(L('Nije vraćena: ','Not returned: ')+shortPerson(v.missing_owner));keyHint.classList.add('gs-key-warning');}
  else if(v.holder_student_id)details.push(shortPerson(v.holder_student_id));
  else if(!isAtDesk){details.push(v.location==='in_gym'?L('Posljednja potvrda: u teretani','Last confirmed: in gym'):L('Trenutna lokacija nije potvrđena','Current location unconfirmed'));}
  if(v.observed_at&&tsOK(v.observed_at))details.push(L('Evidentirano: ','Recorded: ')+stamp(v.observed_at));
  keyHint.textContent=details.join(' · ');
  atDesk.dataset.current=String(isAtDesk);handed.dataset.current=String(!isAtDesk);
  atDesk.setAttribute('aria-pressed',String(isAtDesk));handed.setAttribute('aria-pressed',String(!isAtDesk));
  atDesk.disabled=!can()||isAtDesk||o.active_count!==0;
  handed.disabled=!can()||(!isAtDesk&&(!o.active_count||!!v.missing_owner||!peopleOK||!tsOK(v.issued_at)));
  if(isAtDesk)hint.textContent=L('Predaju evidentiraj pri prvom dolasku studenta.','Record handover at the first student check-in.');
  else if(o.active_count>0)hint.textContent=L('Predaju drugom prisutnom studentu možeš evidentirati odmah. Povrat na recepciju potvrđuje se nakon izlaska posljednjeg studenta.','Record handover to another present student here. Confirm return after the last student checks out.');
  else hint.textContent=L('Kartica još nije vraćena. Odaberi „Na recepciji” kada je fizički preuzmeš.','Card has not been returned. Choose “At reception” once physically received.');
 }
 function drawReceptionBooking(ctx){const {host,n,s,safe,body,peopleOK,roster,rules,pricesOK,today,norm,matches,person}=ctx;
 if(!peopleOK||!pricesOK||rules.booking!==true||rules.bookingDays!==2||rules.slotMinutes!==30||rules.maxMinutes!==90||rules.singleMinutes!==120){warning(body,'Popis studenata ili pravila rezervacija nisu dostupni.','Student list or booking rules unavailable.');return;}
 const st=bookingState;if(!st.date||st.date<today||st.date>add(today,2))st.date=today;const lookupBody=el('div'),form=el('div','gs-reservation-form');body.append(lookupBody,form);let ticket=0,backgroundId=0;
 function renderForm(background=false){
 const batch=++backgroundId,token=background?ticket:++ticket,id=st.id;
 if(!background)form.replaceChildren();if(!id){form.append(el('p','restored-muted',L('Odaberi aktivnog studenta za kojeg želiš rezervirati termin.','Select an active student to book a session.')));return;}const chosen=roster.find(p=>p.id===id&&p.active);if(!chosen)return;const identity=el('div','gs-student-identity');identity.append(el('strong','',person(id)));if(!background)form.append(identity);const date=select([0,1,2].map(i=>[add(today,i),`${L(...[['Danas','Today'],['Sutra','Tomorrow'],['Prekosutra','In two days']][i])} · ${dateFmt(add(today,i))}`]),st.date);if(!background)form.append(label(L('Datum treninga','Workout date'),date));date.onchange=()=>{st.date=date.value;renderForm();};const fields=background?form.querySelector('.gs-available-fields'):el('div','gs-available-fields');if(!fields)return;if(!background){form.append(fields);fields.append(el('p','restored-muted',L('Provjera uplate i slobodnih termina…','Checking payment and available slots…')));}
 const d=st.date;return (async()=>{const [p,b,av]=await Promise.all([all('gym_payments','id,kind,valid_from,valid_until',q=>q.eq('student_id',id)),all('gym_bookings','id,payment_id,kind,booking_date,slot_minute,duration_minutes,status,started_at,ended_at',q=>q.eq('student_id',id)),rpc('gym_availability',{p_date:d})]);if(!safe()||token!==ticket||id!==st.id||d!==st.date||batch!==backgroundId)return;
 if(background&&dialog)return false;
 const old=background?Array.from(fields.querySelectorAll('select'),x=>x.value):[];
 const previousFocus=background?Array.from(fields.querySelectorAll('select')).indexOf(document.activeElement):-1;
 fields.replaceChildren();
 const avOK=ok(av)&&av.data.length===36&&new Set(av.data.map(x=>x.slot_minute)).size===36&&av.data.every(x=>Number.isInteger(x.slot_minute)&&x.slot_minute>=360&&x.slot_minute<=1410&&x.slot_minute%30===0&&x.capacity===6&&Number.isInteger(x.available)&&x.available>=0&&x.available<=6&&['free','closed','past','full'].includes(x.status));
 const rowsOK=ok(p)&&ok(b)&&p.data.every(x=>uid(x.id)&&['month','single'].includes(x.kind)&&dayOK(x.valid_from)&&(x.kind==='single'||dayOK(x.valid_until)))&&b.data.every(x=>uid(x.id)&&uid(x.payment_id)&&dayOK(x.booking_date)&&['month','single'].includes(x.kind)&&['booked','active','done','cancelled','missed'].includes(x.status)&&Number.isInteger(x.slot_minute)&&Number.isInteger(x.duration_minutes)&&(x.status!=='done'||tsOK(x.started_at)&&tsOK(x.ended_at)&&Date.parse(x.ended_at)>=Date.parse(x.started_at)));
 if(!avOK||!rowsOK){warning(fields,'Uplate ili termini nisu dostupni. Rezervacija je onemogućena.','Payments or slots unavailable. Booking disabled.');return;}
 const month=p.data.some(x=>x.kind==='month'&&x.valid_from<=d&&d<x.valid_until),single=p.data.some(x=>x.kind==='single'&&x.valid_from<=d&&!b.data.some(z=>z.payment_id===x.id&&!['cancelled','missed'].includes(z.status)));const options=[...(month?[['month',L('Mjesečna članarina','Monthly membership')]]:[]),...(single?[['single',L('Jednokratni trening','Single workout')]]:[])];if(!options.length){fields.append(el('p','gs-error',L('Nema važeće uplate za odabrani datum. Prvo evidentiraj uplatu.','No valid payment for the selected date. Record a payment first.')));return;}
 if(!options.some(x=>x[0]===st.kind))st.kind=options[0][0];const kindSelect=select(options,st.kind),duration=select([],''),slot=select([],''),hint=el('p','restored-muted'),status=el('p','restored-muted'),submit=btn('dc-btn primary gs-primary',L('Potvrdi rezervaciju','Confirm booking'),()=>{if(!safe()||busy||uncertain||token!==ticket||st.id!==id||st.date!==d||submit.disabled)return;const m=Number(slot.value),minutes=Number(duration.value),k=kindSelect.value;if(!slot.value||!candidates(k,minutes).includes(m))return;action(host,n,s,L('Rezerviraj termin za studenta?','Book a session for this student?'),`${person(id)} · ${dateFmt(d)} · ${clock(m)}–${clock(m+minutes)} · ${kind(k)}. ${L('Ovo je rezervacija, a ne potvrda dolaska.','This is a booking, not a check-in.')}`, [L('Provjerio/la sam odabranog studenta i termin.','I verified the selected student and slot.')],()=>{if(token!==ticket||st.id!==id||st.date!==d)return;day=d;return mutate(host,n,s,'book_gym_session',{p_student:id,p_date:d,p_minute:m,p_duration:minutes,p_kind:k},L('Rezervacija je evidentirana. Dolazak potvrdi zasebno.','Booking recorded. Confirm arrival separately.'),uid);});});
 const formRow=el('div','gs-form');formRow.append(label(L('Vrsta treninga','Workout type'),kindSelect),label(L('Trajanje','Duration'),duration));fields.append(formRow,hint,label(L('Slobodan termin','Available slot'),slot),status,submit);
 const used=b.data.filter(x=>x.booking_date===d&&!['cancelled','missed'].includes(x.status)),usedMinutes=used.reduce((sum,x)=>sum+Math.max(x.duration_minutes,x.status==='done'?Math.ceil((Date.parse(x.ended_at)-Date.parse(x.started_at))/60000):0),0),slots=new Map(av.data.map(x=>[x.slot_minute,x]));
 function candidates(k,len){if(!options.some(x=>x[0]===k)||!(k==='month'?[60,90]:[120]).includes(len)||usedMinutes+len>(k==='single'?120:90)||used.some(x=>x.kind==='single'||k==='single'))return [];const hits=[];for(let m=360;m+len<=1440;m+=30){const at=wallISO(d,m);if(!at||Date.parse(at)<=Date.now()||used.some(x=>x.slot_minute<m+len&&x.slot_minute+x.duration_minutes>m))continue;let free=true;for(let j=m;j<m+len;j+=30){const a=slots.get(j);if(!a||a.status!=='free'||a.available<1){free=false;break;}}if(free)hits.push(m);}return hits;}
 function updateDuration(){const k=kindSelect.value,options=k==='single'?[120]:[60,90];st.kind=k;if(!options.includes(st.duration))st.duration=options[0];duration.replaceChildren(...options.map(v=>{const o=el('option','',`${v} min`);o.value=String(v);return o;}));duration.value=String(st.duration);updateSlots();}
 function updateSlots(){st.duration=Number(duration.value);const hits=candidates(kindSelect.value,st.duration);slot.replaceChildren(...[['',L('Odaberi termin','Choose slot')],...hits.map(m=>[String(m),`${clock(m)} – ${clock(m+st.duration)}`])].map(([v,t])=>{const o=el('option','',t);o.value=v;return o;}));slot.value='';slot.disabled=!hits.length;hint.textContent=L(`Već iskorišteno / rezervirano: ${usedMinutes} min.`,`Already used / booked: ${usedMinutes} min.`);status.textContent=hits.length?L(`${hits.length} slobodnih termina.`,`Available slots: ${hits.length}.`):L('Nema dostupnih termina za ovaj odabir (dnevni limit, zatvaranje ili popunjenost).','No available slots for this selection (daily limit, closure or capacity).');submit.disabled=true;}
 kindSelect.onchange=updateDuration;duration.onchange=updateSlots;slot.onchange=()=>{submit.disabled=!slot.value||uncertain;};updateDuration();
 if(old.length===3&&old[0]===kindSelect.value&&old[1]===duration.value&&old[2]){
  slot.value=old[2];if(slot.value!==old[2])slot.value='';slot.onchange();
 }
 if(previousFocus>=0)[kindSelect,duration,slot][previousFocus].focus({preventScroll:true});
 })();}
 lookup(lookupBody,st,roster.filter(x=>x.active),norm,matches,person,renderForm);
 return ()=>st.id?renderForm(true):undefined;
 }
 async function render(host,fetch=true){if(!live()||!host.isConnected)return;stopQueue();refreshDesk=null;latest=host;close();for(const f of host.querySelectorAll('details.gs-fold,details.gs-subfold'))folds[f.id]=f.open;if(deskActor!==api.account().id){resetDesk();deskActor=api.account().id;}const n=++gen,s=api.serial(),safe=()=>valid(n,s,host);host.replaceChildren();host.classList.add('gs-root');const today=wall().date;day=today;
 const heading=document.querySelector('.gym-title'),sub=document.querySelector('.gym-subtitle');if(heading)heading.textContent=L('Teretana','Gym');if(sub)sub.textContent=L('IGK · Recepcija','IGK · Reception');
 const tools=el('div','gs-desk-toolbar'),deskLabel=el('div','gs-desk-label');deskLabel.append(el('strong','',L('Teretana – recepcija','Gym – reception')),el('small','restored-muted',L('IGK · testno okruženje','IGK · test environment')));const refresh=btn('dc-btn',L('Osvježi podatke','Refresh records'),()=>{if(!busy){notice=null;uncertain=false;rosterCache=null;void render(host);}});refresh.disabled=busy;tools.append(deskLabel,refresh);host.append(tools);
 if(notice){const msg=el('p',notice[0]==='success'?'gs-success gs-notice':'gs-error gs-notice',Array.isArray(notice[1])?L(...notice[1]):notice[1]);msg.setAttribute('role','status');host.append(msg);}if(busy||!fetch){host.append(el('p','gs-notice',L('Spremanje…','Saving…')));return;}
 const topFold=fixedPanel(host,'gym-overview',L('Popunjenost i kartica teretane','Occupancy and gym card'),L('Trenutno stanje','Current status')),top=topFold.body,summary=el('div','gs-summary');top.append(summary);
 const locBody=el('div','gs-card-control');locBody.id='gym-key-location';top.append(locBody);
 const custodyFold=fold(host,'gym-ids',L('Domske iskaznice studenata','Student residence IDs'),L('Gdje se nalaze i kome ih vratiti','Custody and physical returns'),false),custodyBody=custodyFold.body;
 const arrivalFold=fold(host,'gym-schedule',L('Evidentiraj dolazak i odlazak','Record arrival and departure'),L('Očekivani dolasci i trenutačni treninzi','Expected arrivals and current visits'),true),arrivalBody=arrivalFold.body;
 const payFold=fold(host,'gym-payments',L('Evidentiraj uplatu','Record payment'),L('Članarina ili jednokratni trening · gotovina / kartica','Membership or single workout · cash / card')),payBody=payFold.body;
 const bookingFold=fold(host,'gym-new-booking',L('Rezerviraj termin za studenta','Book a session for a student'),L('Rezervacija preko recepcije','Booking through reception')),bookingBody=bookingFold.body;
 const dueBody=el('section','gs-due-list'),arrivalSearch=el('div','gs-quick-search'),quickBody=el('div','gs-quick-selection'),scheduleBody=el('div','gs-arrival-list');dueBody.id='gym-due-arrivals';dueBody.setAttribute('aria-label',L('Očekivani dolasci','Expected arrivals'));arrivalBody.append(dueBody,el('h3','gs-list-title gs-walk-in-title',L('Dolazak bez rezervacije','Walk-in without booking')),arrivalSearch,quickBody,scheduleBody);
 for(const a of [summary,payBody,scheduleBody,custodyBody,locBody,bookingBody,dueBody])a.append(el('p','restored-muted',L('Učitavanje…','Loading…')));
 const currentDay=day;
 const queueCols='id,student_id,payment_id,kind,booking_date,slot_minute,duration_minutes,starts_at,ends_at,status,started_at,ended_at';
 let snapshot, previousLinks, lastQueueRead=0, viewEpoch=0, redrawArrival, updateQueueNow, refreshPayment, refreshBooking;
 let lastMinute=wall().minute, quickChoice=null, reading=false;
 const searchCard=input('search'),statusFilter=select([['all',L('Sve iskaznice','All IDs')],['desk',L('Na recepciji','At reception')],['student',L('Kod studenta','With student')],['ready',L('Spremne za povrat','Ready for return')],['unknown',L('Potrebna provjera','Verification required')]],'all');
 searchCard.autocomplete='off';searchCard.placeholder=L('Ime, iskaznica ili objekt-soba','Name, card or building-room');
 const filters=el('div','gs-form'),listHost=el('div','gs-custody-list'),custodyStats=el('div'),cardWarning=el('div');
 filters.append(label(L('Pronađi studenta','Find student'),searchCard),label(L('Lokacija domske iskaznice','Residence ID location'),statusFilter));
 custodyBody.replaceChildren(custodyStats,filters,listHost);top.append(cardWarning);
 const has=(changes,...keys)=>keys.some(k=>changes.has(k));
 async function read(changes){
  const checking=has(changes,'check','sync');
  const [people,config,occ,card,bookings,active,custody,openCustody,location]=await Promise.all([
   rosterRead(), checking||changes.has('rules')||!snapshot?safeConfig():snapshot.config,
   rpc('gym_occupancy'),query('gym_access_card','card_held,missing_owner,issued_to,issued_at',q=>q.limit(2)),
   all('gym_bookings',queueCols,q=>q.eq('booking_date',currentDay)),
   all('gym_bookings',queueCols,q=>q.eq('status','active')),
   rpc('card_custody_overview'),all('card_custody','id,student_id,returned_at',q=>q.is('returned_at',null)),rpc('get_igk_gym_card_location')]);
  const visitRecords=[...(ok(active)?active.data:[]),...(ok(bookings)?bookings.data:[])];
  const missing=ok(people)&&visitRecords.some(b=>['active','booked'].includes(b.status)&&!people.data.some(p=>p.id===b.student_id));
  const signature=JSON.stringify([visitRecords.filter(b=>b.status==='done').map(b=>b.id),openCustody.data]);
  const refreshLinks=!previousLinks?.map||previousLinks.key!==signature||has(changes,'custody','sync')||previousLinks.until<Date.now();
  const returnedEpisodes=refreshLinks?await linkedCustody(visitRecords):previousLinks.map;
  if(refreshLinks)previousLinks={key:signature,map:returnedEpisodes,until:Date.now()+120000};
  return {people:missing?await rosterRead(true):people,config,occ,card,bookings,active,custody,openCustody,location,visitRecords,returnedEpisodes};
 }
 function safeConfig(){return query('residence_activities','mode,rules',q=>q.eq('activity_code','gym').limit(2));}
 function signature(x){
  const {people,returnedEpisodes,visitRecords,...rest}=x;
  return JSON.stringify([rest,returnedEpisodes?[...returnedEpisodes]:null]);
 }
 function paint(data,firstPaint){
  const epoch=++viewEpoch;
  const {people,config,occ,card,bookings,active,custody,openCustody,location,visitRecords,returnedEpisodes}=data,todays=bookings;
  const holder=locBody.querySelector('.gs-card-form:not([hidden]) select');
  const holding=holder?.value, focusHolder=holder&&document.activeElement===holder;
  for(const fold of host.querySelectorAll('details.gs-subfold'))folds[fold.id]=fold.open;
  for(const node of [summary,scheduleBody,custodyStats,locBody,cardWarning,dueBody,quickBody])node.replaceChildren();
  if(firstPaint){payBody.replaceChildren();bookingBody.replaceChildren();arrivalSearch.replaceChildren();}
  updateQueueNow=redrawArrival=null;
 const peopleOK=ok(people)&&people.data.every(p=>uid(p.id)&&typeof p.active==='boolean'), roster=peopleOK?people.data.slice().sort((a,b)=>(a.last_name+' '+a.first_name).localeCompare(b.last_name+' '+b.first_name,'hr')):[];
 const clean=v=>String(v??'').trim();
 const norm=v=>clean(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('hr').replace(/đ/g,'d').replace(/\s+/g,' ');
 const name=p=>[clean(p.first_name),clean(p.last_name)].filter(Boolean).join(' ')||L('Student bez imena','Unnamed student');
 const room=p=>[clean(p.pavilion),clean(p.room_number)].filter(Boolean).join('-');
 const roomKeys=p=>{const a=norm(p.pavilion),b=norm(p.room_number),r=norm(room(p));return [a,b,r,a+' '+b,a+'/'+b].filter(x=>x.trim());};
 const roomNorm=v=>norm(v).replace(/\b(?:objekt|paviljon|soba|building|pavilion|room)\b/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').replace(/(^|-)0+(?=\d)/g,'$1');
 const shortPerson=id=>{const p=roster.find(x=>x.id===id);return p?name(p):L('Nepoznat student','Unknown student');};
 const personById=new Map(roster.map(x=>[x.id,x]));
 const person=id=>{const p=personById.get(id);return p?[name(p),clean(p.card_number)?L('Iskaznica ','Card ')+clean(p.card_number):L('Iskaznica nije upisana','Card not recorded'),room(p)?L('Objekt/soba ','Building/room ')+room(p):L('Soba nije upisana','Room not recorded')].join(' · '):L('Nepoznat student','Unknown student');};
 const matches=(p,q,mode)=>{if(!q)return true;const n=norm(name(p)),rev=norm([p.last_name,p.first_name].filter(Boolean).join(' ')),nameMatch=n.includes(q)||rev.includes(q),card=norm(p.card_number),cardMatch=!!card&&card.includes(q),rq=roomNorm(q),roomMatch=!!rq&&roomKeys(p).some(x=>norm(x).includes(q)||roomNorm(x).includes(rq));return mode==='first'?norm(p.first_name).includes(q):mode==='last'?norm(p.last_name).includes(q):mode==='name'?nameMatch:mode==='card'?cardMatch:mode==='room'?roomMatch:nameMatch||cardMatch||roomMatch;};
 const rules=ok(config)&&config.data.length===1&&config.data[0].mode==='demo'?config.data[0].rules:null;
 const pricesOK=rules&&rules.membershipCents===2000&&rules.singleCents===500&&rules.capacity===6;
 const o=ok(occ)&&occ.data.length===1?occ.data[0]:null,c=ok(card)&&card.data.length===1?card.data[0]:null;
 const activeOK=ok(active)&&active.data.every(b=>uid(b.id)&&b.status==='active');const coherent=!!(o&&c&&activeOK&&typeof c.card_held==='boolean'&&o.active_count===active.data.length&&o.capacity===6);
 const kpi=el('div','gs-kpi');kpi.append(el('small','',L('Trenutna popunjenost','Current occupancy')),el('strong','',o?`${o.active_count} / ${o.capacity}`:'—'),el('p','',o?(o.is_open?L('Ulazak moguć prema rasporedu','Open according to schedule'):L('Ulazak trenutačno nije moguć','Entry currently unavailable')):L('Stanje nije dostupno','Status unavailable')));summary.append(kpi);
 const key=el('div','gs-kpi'),keyValue=el('strong','',c?(c.card_held?L('Izdana','Issued'):L('Na recepciji','At reception')):'—'),keyHint=el('p','gs-key-hint');key.append(el('small','',L('Trenutna pozicija kartice teretane','Current gym card location')),keyValue,keyHint);summary.append(key);
 if(!coherent)warning(cardWarning,'Stanje popunjenosti i kartice nije usklađeno ili nije dostupno. Osvježi podatke prije ulaska ili izlaska.','Occupancy and card state unavailable or inconsistent. Refresh before check-in or check-out.');

 drawCardLocation({host,n,s,locBody,location,active,activeOK,coherent,c,person,shortPerson,peopleOK,keyValue,keyHint,topMeta:topFold.meta,o});
 // Verify the overview is complete against the paginated, RLS-scoped open records.
 const custodyOK=verifyCustody(custody,openCustody);
 const open=custodyOK?custody.data:[];
 const openByStudent=new Map(open.map(x=>[x.student_id,x]));
 const activeByStudent=new Map((activeOK?active.data:[]).map(b=>[b.student_id,b]));
 const attended=b=>['active','done'].includes(b.status)&&uid(b.student_id)&&tsOK(b.started_at);
 // The current location is per student, regardless of which workout is displayed.
 // A later open custody episode takes precedence over a previously returned ID.
 const latestVisit=new Map();
 for(const b of visitRecords.filter(attended)){const prev=latestVisit.get(b.student_id);if(!prev||Date.parse(b.started_at)>Date.parse(prev.started_at))latestVisit.set(b.student_id,b);}
 function residenceState(student,b){
  if(!custodyOK)return {state:'unknown',label:L('Provjeri evidenciju','Verify records'),detail:L('Evidencija iskaznica nije dostupna.','Residence ID records unavailable.')};
  const held=openByStudent.get(student);
  if(held)return {state:held.needs_verification?'unknown':'desk',label:held.needs_verification?L('Potrebna provjera','Verification required'):L('Na recepciji','At reception'),detail:held.needs_verification?L('Potvrdi fizičku lokaciju iskaznice.','Verify the physical ID location.'):held.status==='ready'?L('Spremna za povrat','Ready for return'):L('Zadržana zbog zaduženja','Held due to obligations'),held};
  if(!activeOK||!ok(todays)||activeByStudent.has(student))return {state:'unknown',label:L('Potrebna provjera','Verification required'),detail:L('Nema potvrđenog otvorenog zapisa ili raspored nije dostupan.','No confirmed open record or schedule unavailable.')};
  const recent=latestVisit.get(student)||b;
  const linked=recent&&returnedEpisodes?.get(recent.id),e=linked?.episode;
  if(recent?.status==='done'&&e&&e.student_id===student&&e.returned_at&&tsOK(recent.ended_at)&&Date.parse(e.returned_at)>=Date.parse(recent.ended_at)&&Date.parse(e.returned_at)>=Date.parse(linked.link.confirmed_at))return {state:'student',label:L('Kod studenta','With student'),detail:L('Povrat evidentiran: ','Return recorded: ')+stamp(e.returned_at)};
  if(recent&&attended(recent))return {state:'unknown',label:L('Potrebna provjera','Verification required'),detail:L('Fizički povrat nije potvrđen u dostupnoj evidenciji.','Physical return not confirmed in available records.')};
  return {state:'unrecorded',label:L('Nije evidentirana','Not recorded'),detail:L('Dolazak još nije evidentiran.','Arrival not yet recorded.')};
 }
 function residenceBadge(status){const badge=el('span','gs-id-badge',status.label);badge.dataset.location=status.state;badge.title=status.detail;return badge;}
 const identity=x=>{const p=roster.find(a=>a.id===x.student_id);return [name(x),clean(x.card_number)?L('Iskaznica ','Card ')+clean(x.card_number):L('Iskaznica nije upisana','Card not recorded'),p&&room(p)?L('Objekt/soba ','Building/room ')+room(p):null].filter(Boolean).join(' · ');};
 function returnIdButton(x){return btn('dc-btn primary gs-primary gs-id-return',L('Vrati domsku iskaznicu','Return residence ID'),()=>action(host,n,s,L('Potvrdi povrat domske iskaznice','Confirm residence ID return'),identity(x)+'. '+L('Ova radnja potvrđuje stvarni povrat domske iskaznice, ne kartice teretane. Sustav ponovno provjerava sva zaduženja.','This confirms physical return of the residence ID, not the gym access card. The server checks all obligations again.'),[L('Provjerio/la sam identitet i fizički vratio/la domsku iskaznicu studentu.','I verified the identity and physically handed the residence ID back to the student.')],()=>mutate(host,n,s,'return_residence_card',{p_custody_id:x.custody_id,p_physical_confirmed:true},L('Povrat domske iskaznice evidentiran.','Residence ID return recorded.'),v=>v===x.custody_id)));}
 const canReturn=x=>x?.status==='ready'&&!uncertain&&activeOK&&ok(todays)&&!activeByStudent.has(x.student_id)&&(clean(x.first_name)||clean(x.last_name)||clean(x.card_number));
 const todayByStudent=new Map();
 for(const b of (ok(todays)?todays.data:[]).filter(attended)){const prev=todayByStudent.get(b.student_id);if(!prev||Date.parse(b.started_at)>Date.parse(prev.started_at))todayByStudent.set(b.student_id,b);}
 for(const b of activeByStudent.values())if(attended(b))todayByStudent.set(b.student_id,b);
 const entries=[...todayByStudent.values()].sort((a,b)=>(a.status==='active'?0:1)-(b.status==='active'?0:1)||Date.parse(b.started_at)-Date.parse(a.started_at));
 const otherOpen=open.filter(x=>!todayByStudent.has(x.student_id)).sort((a,b)=>name(a).localeCompare(name(b),'hr'));
 if(!custodyOK||!ok(todays)||!activeOK)warning(custodyStats,'Evidencija iskaznica ili dolazaka nije dostupna. Osvježi podatke prije fizičkog povrata.','Residence ID or arrival records unavailable. Refresh before physically returning an ID.');
 custodyFold.meta.textContent=custodyOK&&ok(todays)&&activeOK?L(`${entries.length} evidentiranih · ${open.length} zadržanih · ${open.filter(x=>x.status==='ready').length} spremnih za povrat`,`${entries.length} recorded · ${open.length} held · ${open.filter(x=>x.status==='ready').length} ready for return`):L('Potrebno osvježenje podataka','Refresh required');
 const stats=el('div','gs-custody-stats');if(custodyOK)for(const [v,t] of [[open.filter(x=>x.status==='ready').length,L('Spremne za povrat','Ready for return')],[open.filter(x=>x.status==='held').length,L('Sa zaduženjima','With obligations')]]){const box=el('div','gs-kpi');box.append(el('small','',t),el('strong','',String(v)));stats.append(box);}if(open.length)custodyStats.append(stats);
 if(holding&&location?.data?.card_held&&!location.data.missing_owner&&activeOK&&active.data.some(x=>x.student_id===holding)){
  const form=locBody.querySelector('.gs-card-form'),next=form.querySelector('select');
  if(!locBody.querySelectorAll('.gs-card-choice')[1].disabled){form.hidden=false;next.value=holding;next.onchange();if(focusHolder)next.focus({preventScroll:true});}
 }
 function drawCustody(){listHost.replaceChildren();const q=norm(searchCard.value);let count=0;
 function row(student,b,x){const status=residenceState(student,b),p=roster.find(a=>a.id===student),title=p?name(p):x?name(x):shortPerson(student);if(q&&!(p?matches(p,q,'all'):x&&norm(identity(x)).includes(q)))return false;if(statusFilter.value!=='all'&&(statusFilter.value==='ready'?status.held?.status!=='ready':statusFilter.value!==status.state))return false;
 const a=el('article','gs-id-person'),head=el('div','gs-id-person-head'),who=el('div','gs-id-person-name');a.dataset.student=student;who.append(el('strong','',title),el('small','',p?[clean(p.card_number)?L('Iskaznica ','Card ')+clean(p.card_number):L('Broj iskaznice nije upisan','Card number not recorded'),room(p)?room(p):null].filter(Boolean).join(' · '):x?identity(x):''));head.append(who,residenceBadge(status));a.append(head);
 if(b){const detail=el('p','gs-id-visit');detail.append(el('span','gs-id-recorded',L('Evidentiran','Recorded')),el('span','',L('Dolazak: ','Arrival: ')+stamp(b.started_at)+(b.ended_at&&tsOK(b.ended_at)?' · '+L('Izlazak: ','Departure: ')+stamp(b.ended_at):' · '+L('U teretani','In gym'))));a.append(detail);}
 a.append(el('p','gs-id-detail',status.detail));if(status.held?.status==='held'&&status.held.obligations.length){a.append(el('p','gs-id-detail',status.held.obligations.map(z=>L(z.label_hr||z.activity_code,z.label_en||z.activity_code)+(Number(z.remaining)>1?' × '+z.remaining:'')).join(' · ')));}
 if(canReturn(status.held))a.append(returnIdButton(status.held));listHost.append(a);count++;return true;}
 if(entries.length){listHost.append(el('h3','gs-list-title',L('Danas evidentirani studenti','Students recorded today')));entries.forEach(b=>row(b.student_id,b,openByStudent.get(b.student_id)));}
 if(otherOpen.length){const h=el('h3','gs-list-title',L('Ostale zadržane iskaznice','Other held IDs'));listHost.append(h);const before=count;otherOpen.forEach(x=>row(x.student_id,null,x));if(count===before)h.remove();}
 if(!count)listHost.replaceChildren(el('p','gs-empty',q||statusFilter.value!=='all'?L('Nema iskaznica za odabrani filter.','No IDs match the filter.'):L('Nema evidentiranih dolazaka ni zadržanih iskaznica.','No recorded arrivals or held IDs.')));}
 searchCard.oninput=drawCustody;statusFilter.onchange=drawCustody;
 filters.hidden=!(entries.length||open.length);drawCustody();
 if(firstPaint){
 if(!peopleOK||!pricesOK){warning(payBody,'Popis studenata ili pravila uplata nisu dostupni. Evidentiranje je onemogućeno.','Student list or payment rules unavailable. Payment entry disabled.');}else{
 const students=roster.filter(p=>p.active);if(!students.some(p=>p.id===selected))selected='';const field=el('input');field.type='search';field.autocomplete='off';field.value=search;const filter=select(searchOptions(),searchMode);const chooser=select([['',L('Odaberi studenta','Select student')]],'');const details=el('div','gs-pay-detail'),result=el('p','restored-muted gs-search-result');result.setAttribute('aria-live','polite');let pn=0;
 function list(changed=false){search=field.value;searchMode=filter.value;field.placeholder=searchHint(searchMode);const q=norm(search),hits=students.filter(p=>matches(p,q,searchMode)),before=selected;
 // A new query must never silently retain a different student. Select a unique hit only.
 if(changed)selected=q&&hits.length===1?hits[0].id:'';
 else if(!hits.some(p=>p.id===selected))selected='';
 chooser.replaceChildren(...[['',L('Odaberi studenta','Select student')],...hits.map(p=>[p.id,person(p.id)])].map(([v,t])=>{const o=el('option','',t);o.value=v;return o;}));chooser.value=selected;chooser.disabled=!hits.length;
 result.textContent=!hits.length?L('Nema studenata koji odgovaraju pretrazi.','No students match the search.'):q?L(`Pronađeno: ${hits.length}.`, `Matches: ${hits.length}.`)+(selected?' '+L('Student je odabran.','Student selected.'):' '+L('Odaberi studenta s popisa.','Choose a student from the list.')):L(`Aktivnih studenata: ${hits.length}.`, `Active students: ${hits.length}.`);
 if(changed&&(before!==selected||!selected))void student();
 }
 async function student(silent=false){const ticket=++pn,id=selected;if(!silent)details.replaceChildren();if(!id){details.append(el('p','restored-muted',L('Odaberi studenta za pregled i evidentiranje uplata.','Select a student to view and record payments.')));return;}if(!silent)details.append(el('p','',L('Učitavanje uplata…','Loading payments…')));const [p,b]=await Promise.all([all('gym_payments','id,kind,method,amount_cents,paid_at,valid_from,valid_until',q=>q.eq('student_id',id)),all('gym_bookings','id,payment_id,status',q=>q.eq('student_id',id).eq('kind','single'))]);if(!safe()||ticket!==pn||id!==selected)return;
 if(silent&&dialog)return false;
 const draft=silent?[...details.querySelectorAll('select')].map(x=>x.value):[];
 const focused=silent?[...details.querySelectorAll('select')].indexOf(document.activeElement):-1;
 const expanded=silent&&!!details.querySelector('details[open]');details.replaceChildren();if(!ok(p)||!ok(b)){warning(details,'Uplate nisu dostupne. Nije moguće sigurno evidentirati novu uplatu.','Payments unavailable. New payment entry disabled.');return;}
 const chosen=roster.find(x=>x.id===id);const identity=el('div','gs-student-identity');identity.append(el('strong','',name(chosen)),el('span','',L('Domska iskaznica: ','Residence ID: ')+(clean(chosen.card_number)||L('Nije upisano','Not recorded'))),el('span','',L('Objekt – soba: ','Building – room: ')+(room(chosen)||L('Nije upisano','Not recorded'))));details.append(identity);
 const activeMonth=p.data.find(x=>x.kind==='month'&&x.valid_from<=today&&x.valid_until>today);const single=p.data.find(x=>x.kind==='single'&&!b.data.some(z=>z.payment_id===x.id&&!['cancelled','missed'].includes(z.status)));const statuses=el('div','gs-summary');for(const [title,desc] of [[L('Mjesečna članarina','Monthly membership'),activeMonth?L('Vrijedi do ','Expires ')+dateFmt(activeMonth.valid_until)+' · 00:00':L('Nema važeće članarine','No valid membership')],[L('Jednokratna uplata','Single payment'),single?L('Dostupna','Available'):L('Nema slobodne uplate','No unused payment')]]){const box=el('div','gs-kpi');box.append(el('small','',title),el('b','',desc));statuses.append(box);}details.append(statuses);
 const type=select([['month',`${L('Mjesečna članarina','Monthly membership')} · ${cash(rules.membershipCents)}`],['single',`${L('Jednokratni trening','Single workout')} · ${cash(rules.singleCents)}`]],'month'),payMethod=select([['cash',L('Gotovina','Cash')],['card',L('Kartica','Card')]],'cash');const row=el('div','gs-form');row.append(label(L('Vrsta uplate','Payment type'),type),label(L('Način plaćanja','Payment method'),payMethod));details.append(row);const submit=btn('dc-btn primary gs-primary',L('Evidentiraj uplatu','Record payment'),()=>{const k=type.value,m=payMethod.value;if(id!==selected||submit.disabled||!matches(chosen,norm(search),searchMode))return;action(host,n,s,L('Potvrdi uplatu','Confirm payment'),`${person(id)} · ${kind(k)} · ${cash(k==='month'?rules.membershipCents:rules.singleCents)} · ${method(m)}. ${L('Ovo je evidencija već primljene uplate, ne naplata.','This records a payment already received; it does not charge money.')}`,[L('Uplata je primljena.','Payment received.')],()=>{if(id!==selected||!matches(chosen,norm(search),searchMode))return;return mutate(host,n,s,'record_gym_payment',{p_student:id,p_kind:k,p_method:m},L('Uplata evidentirana.','Payment recorded.'),uid);});});const help=el('p','restored-muted');function controls(){const blocked=type.value==='month'?!!activeMonth:!!single;submit.disabled=blocked||uncertain;help.textContent=blocked?type.value==='month'?L('Student već ima važeću članarinu.','Student already has a valid membership.'):L('Student već ima neiskorištenu jednokratnu uplatu.','Student already has an unused single payment.'):L('Iznos određuje konfiguracija teretane.','Amount is set by gym configuration.');}if(draft.length===2){type.value=draft[0];payMethod.value=draft[1];}
 type.onchange=controls;controls();details.append(help,submit);
 const history=el('details');history.append(el('summary','',L('Povijest uplata','Payment history')));for(const x of p.data.sort((a,b)=>Date.parse(b.paid_at)-Date.parse(a.paid_at)).slice(0,30)){history.append(el('p','',`${stamp(x.paid_at)} · ${kind(x.kind)} · ${cash(x.amount_cents)} · ${method(x.method)}`));}if(!p.data.length)history.append(el('p','',L('Nema uplata.','No payments.')));if(p.data.length>30)history.append(el('p','',L('Prikaz posljednjih 30 uplata.','Latest 30 payments shown.')));history.open=expanded;details.append(history);if(focused>=0)[type,payMethod][focused].focus({preventScroll:true});}
 refreshPayment=()=>selected?student(true):undefined;
 field.oninput=()=>list(true);filter.onchange=()=>list(true);chooser.onchange=()=>{selected=chooser.value;result.textContent=selected?L('Student je odabran.','Student selected.'):L('Odaberi studenta s popisa.','Choose a student from the list.');void student();};list();const searchRow=el('div','gs-form gs-search');searchRow.append(label(L('Filtriraj prema','Filter by'),filter),label(L('Pronađi studenta','Find student'),field));payBody.append(searchRow,label(L('Student','Student'),chooser),result,details);void student();}
 refreshBooking=drawReceptionBooking({host,n,s,safe,body:bookingBody,peopleOK,roster,rules,pricesOK,today,norm,matches,person});
 }
 if(!ok(bookings)||!activeOK||!peopleOK){warning(scheduleBody,'Raspored nije dostupan. Radnje su onemogućene.','Schedule unavailable. Actions disabled.');warning(dueBody,'Očekivani dolasci nisu dostupni. Osvježi podatke.','Expected arrivals unavailable. Refresh records.');return;}
 const rows=[...active.data,...bookings.data.filter(b=>!active.data.some(a=>a.id===b.id))].sort((a,b)=>(a.status==='active'?0:1)-(b.status==='active'?0:1)||Date.parse(a.starts_at)-Date.parse(b.starts_at));
 function bookingRow(b,target){const a=el('article','gs-booking'),info=el('div'),stateEl=el('span','gs-status',state(b.status));stateEl.dataset.state=b.status;const identityRow=el('div','gs-id-person-head'),who=el('div','gs-id-person-name'),idState=residenceState(b.student_id,b);who.append(el('strong','',shortPerson(b.student_id)),el('small','',person(b.student_id).split(' · ').slice(1).join(' · ')));identityRow.append(who,residenceBadge(idState));info.append(identityRow,el('p','restored-muted',`${dateFmt(b.booking_date)} · ${kind(b.kind)}`));const times=el('div','gs-visit-times');const timeItems=b.status==='active'?[[L('Dolazak','Arrival'),b.started_at?stamp(b.started_at):'—'],[L('Izlazak do','Leave by'),clock(b.slot_minute+b.duration_minutes)]]:b.status==='done'?[[L('Dolazak','Arrival'),b.started_at?stamp(b.started_at):'—'],[L('Izlazak','Departure'),b.ended_at?stamp(b.ended_at):'—']]:[[L('Termin','Slot'),clock(b.slot_minute)+'–'+clock(b.slot_minute+b.duration_minutes)]];times.dataset.columns=String(timeItems.length);for(const [t,value] of timeItems){const k=el('div');k.append(el('small','',t),el('b','',value));times.append(k);}info.append(times);if(attended(b))info.append(el('p','gs-id-detail',L('Domska iskaznica: ','Residence ID: ')+idState.detail));a.append(info,stateEl);const bar=el('div','dc-actions gs-row-actions');const now=Date.now();const body=`${person(b.student_id)} · ${dateFmt(b.booking_date)} · ${clock(b.slot_minute)}–${clock(b.slot_minute+b.duration_minutes)}`;
 if(!uncertain&&uid(b.id)&&b.status==='booked'){

 if(now<Date.parse(b.starts_at))bar.append(btn('dc-btn danger',L('Otkaži rezervaciju','Cancel booking'),()=>action(host,n,s,L('Otkaži rezervaciju?','Cancel booking?'),body,[],()=>mutate(host,n,s,'cancel_gym_session',{p_id:b.id},L('Rezervacija otkazana.','Booking cancelled.'),v=>v===true))));
 if(now>=Date.parse(b.ends_at))bar.append(btn('dc-btn',L('Označi nedolazak','Mark no-show'),()=>action(host,n,s,L('Potvrdi nedolazak','Confirm no-show'),body,[L('Student nije došao na trening.','Student did not attend.')],()=>mutate(host,n,s,'mark_gym_missed',{p_id:b.id},L('Nedolazak evidentiran.','No-show recorded.'),v=>v===true))));}
 if(!uncertain&&uid(b.id)&&b.status==='active'&&coherent){if(now>=Date.parse(b.ends_at))info.append(el('p','gs-error',L('Termin je istekao, student je još evidentiran kao prisutan.','Slot expired; student still recorded as present.')));const out=(returned)=>action(host,n,s,L('Potvrdi izlazak','Confirm check-out'),body+'. '+L('Domska iskaznica vraća se zasebno, samo ako nema aktivnih zaduženja.','Return the residence ID separately, only when no obligations remain.'),[L('Student je fizički izašao iz teretane.','Student has physically left the gym.'),...(returned?[L('Kartica teretane fizički je vraćena.','Gym access card physically returned.')]:o.active_count===1&&c.card_held?[L('Posljednji student nije vratio karticu teretane. Kartica će biti evidentirana kao nevraćena.','The last student did not return the gym access card. It will be recorded as missing.')]:[])],()=>mutate(host,n,s,'gym_check_out',{p_id:b.id,p_key_returned:returned},L('Izlazak evidentiran. Provjeri odjeljak Domske iskaznice prije fizičkog povrata.','Check-out recorded. Check the Residence IDs section before physically returning the ID.'),v=>v===true));if(o.active_count===1&&c.card_held)bar.append(btn('dc-btn primary gs-primary',L('Izlazak + povrat kartice teretane','Check out + gym card return'),()=>out(true)));bar.append(btn('dc-btn',o.active_count===1&&c.card_held?L('Izlazak bez povrata kartice teretane','Check out without gym card return'):L('Evidentiraj izlazak','Check out'),()=>out(false)));}
 if(b.status==='done'&&canReturn(idState.held))bar.append(returnIdButton(idState.held));if(bar.childElementCount)a.append(bar);target.append(a);}

 arrivalFold.meta.textContent=L(`${active.data.length} trenutačno u teretani`,`${active.data.length} currently in gym`);
 // Search remains a secondary arrival path for walk-ins. Server decides time and capacity.
 let arrivalTicket=0;
 function drawArrivals(){
  const ticket=++arrivalTicket,id=arrivalState.id;quickBody.replaceChildren();if(!safe()||epoch!==viewEpoch||!id)return;
  const chosen=roster.find(p=>p.id===id&&p.active);if(!chosen)return;
  const box=el('section','gs-quick-card'),head=el('div','gs-id-person-head'),identity=el('div','gs-id-person-name');identity.append(el('strong','',name(chosen)),el('small','',person(id).split(' · ').slice(1).join(' · ')));head.append(identity,residenceBadge(residenceState(id)));box.append(head);quickBody.append(box);
  if(activeByStudent.has(id)){box.append(el('p','gs-quick-good',L('Student je već evidentiran. Izlazak evidentiraj u popisu ispod.','Student is already checked in. Record departure in the list below.')));return;}
  if(!coherent||!custodyOK||!pricesOK||uncertain||busy||!ok(todays)){warning(box,'Stanje nije potvrđeno. Osvježi podatke prije dolaska.','Status unconfirmed. Refresh records before check-in.');return;}
  if(!o.is_open||o.active_count>=o.capacity||(!o.active_count&&c.card_held)||c.missing_owner||o.active_count>0&&!c.card_held){warning(box,'Ulazak trenutačno nije moguć: provjeri popunjenost, radno vrijeme i karticu teretane.','Entry currently unavailable: check occupancy, opening hours and gym card.');return;}
  const now=Date.now(),current=todays.data.filter(b=>b.student_id===id&&b.status==='booked'&&Date.parse(b.starts_at)<=now&&now<Date.parse(b.ends_at));
  const first=o.active_count===0;
  const goLabel=first?L('Preuzmi iskaznicu, predaj karticu i evidentiraj dolazak','Receive ID, issue gym card and check in'):L('Preuzmi iskaznicu i evidentiraj dolazak','Receive ID and check in');
  const physical=el('p','gs-quick-hint',first?L('Klikni tek kada je domska iskaznica na recepciji, a kartica teretane predana studentu.','Click only once the residence ID is at reception and the gym card has been handed to the student.'):L('Klikni tek kada je domska iskaznica fizički na recepciji.','Click only once the residence ID is physically at reception.'));
  const stillSelected=()=>epoch===viewEpoch&&safe()&&!busy&&!uncertain&&arrivalTicket===ticket&&arrivalState.id===id&&wall().date===today;
  if(current.length>1){warning(box,'Pronađeno je više aktualnih rezervacija. Potrebna je provjera.','Multiple current bookings found. Verification required.');return;}
  function pair(a,b){const times=el('div','gs-quick-times');for(const [t,v] of [a,b]){const k=el('div');k.append(el('small','',t),el('strong','',v));times.append(k);}return times;}
  if(current.length===1){const b=current[0];box.append(el('p','gs-quick-good',L('Aktualna rezervacija pronađena','Current booking found')),pair([L('Rezervirano od','Booked from'),clock(b.slot_minute)],[L('Izlazak do','Leave by'),clock(b.slot_minute+b.duration_minutes)]),physical);const go=btn('dc-btn primary gs-primary gs-quick-submit',goLabel,()=>{if(!stillSelected())return;if(Date.now()<Date.parse(b.starts_at)||Date.now()>=Date.parse(b.ends_at)){void render(host);return;}void mutate(host,n,s,'gym_check_in',{p_id:b.id,p_card_confirmed:true,p_key_confirmed:first},L('Dolazak evidentiran.','Arrival recorded.'),v=>v===true);});box.append(go);return;}
  const fields=el('div','gs-quick-fields');fields.append(el('p','restored-muted',L('Provjera prava korištenja…','Checking access rights…')));box.append(fields);
  void (async()=>{
   const [p,b]=await Promise.all([all('gym_payments','id,kind,valid_from,valid_until',q=>q.eq('student_id',id)),all('gym_bookings','id,payment_id,kind,booking_date,slot_minute,duration_minutes,status,started_at,ended_at',q=>q.eq('student_id',id))]);
   if(!stillSelected())return;fields.replaceChildren();
   if(!ok(p)||!ok(b)||!p.data.every(x=>uid(x.id)&&['month','single'].includes(x.kind)&&dayOK(x.valid_from)&&(x.kind==='single'||dayOK(x.valid_until)))||!b.data.every(x=>uid(x.id)&&uid(x.payment_id)&&dayOK(x.booking_date)&&['month','single'].includes(x.kind)&&['booked','active','done','cancelled','missed'].includes(x.status)&&Number.isInteger(x.slot_minute)&&Number.isInteger(x.duration_minutes)&&(x.status!=='done'||tsOK(x.started_at)&&tsOK(x.ended_at)&&Date.parse(x.ended_at)>=Date.parse(x.started_at)))){warning(fields,'Članarina ili rezervacije nisu dostupne. Dolazak je onemogućen.','Payment or booking records unavailable. Check-in disabled.');return;}
   const eligible=b.data.filter(x=>!['cancelled','missed'].includes(x.status)),same=eligible.filter(x=>x.booking_date===today),used=same.reduce((a,x)=>a+Math.max(x.duration_minutes,x.status==='done'?Math.ceil((Date.parse(x.ended_at)-Date.parse(x.started_at))/60000):0),0);
   const month=p.data.find(x=>x.kind==='month'&&x.valid_from<=today&&today<x.valid_until),single=p.data.find(x=>x.kind==='single'&&x.valid_from<=today&&!eligible.some(y=>y.payment_id===x.id));
   if(eligible.some(x=>x.status==='active')){warning(fields,'Student je već evidentiran. Osvježi podatke.','Student already checked in. Refresh records.');return;}
   if(same.some(x=>x.status==='booked'&&x.slot_minute<=wall().minute&&wall().minute<x.slot_minute+x.duration_minutes)){warning(fields,'Pronađena je aktualna rezervacija. Osvježi podatke.','Current booking found. Refresh records.');return;}
   if(!month&&!single){warning(fields,'Nema važeće članarine ni slobodne jednokratne uplate.','No valid membership or unused single payment.');const pay=btn('dc-btn',L('Evidentiraj uplatu','Record payment'),()=>{if(!stillSelected())return;selected=id;search=clean(chosen.card_number)||name(chosen);searchMode=clean(chosen.card_number)?'card':'name';folds['gym-payments']=true;const panel=host.querySelector('#gym-payments');if(panel)panel.open=true;void render(host).then(()=>host.querySelector('#gym-payments')?.scrollIntoView({block:'start',behavior:'smooth'}));});fields.append(pay);return;}
   const durations=[...(month?[['month',60],['month',90]]:[]),...(single?[['single',120]]:[])];let picked=durations.find(x=>quickChoice?.id===id&&x[1]===quickChoice.duration)||null;
   const options=el('div','gs-quick-durations');options.setAttribute('role','group');options.setAttribute('aria-label',L('Trajanje treninga','Workout duration'));const status=el('p','gs-quick-good',month?L('Aktivna članarina','Active membership'):L('Jednokratna uplata dostupna','Single payment available'));
   const hint=el('p','gs-quick-hint'),preview=el('div'),choices=[];
   const allowed=(k,m)=>{const w=wall();return w.date===today&&w.minute>=360&&w.minute+m<=1440&&used+m<=(k==='single'?120:90)&&!same.some(x=>x.kind==='single'||k==='single')&&!same.some(x=>x.slot_minute<w.minute+m&&x.slot_minute+x.duration_minutes>w.minute);};
   const submit=btn('dc-btn primary gs-primary gs-quick-submit',goLabel,()=>{if(!stillSelected()||!picked||!allowed(picked[0],picked[1])){if(safe())void render(host);return;}void mutate(host,n,s,'gym_walk_in',{p_student:id,p_kind:picked[0],p_duration:picked[1],p_card_confirmed:true,p_key_confirmed:first},L('Dolazak evidentiran.','Arrival recorded.'),uid);});
   function drawChoice(){if(!picked||!allowed(...picked))picked=durations.find(x=>allowed(...x))||null;for(const [d,b] of choices){b.disabled=!allowed(...d);b.dataset.current=String(d===picked);b.setAttribute('aria-pressed',String(d===picked));}preview.replaceChildren();submit.disabled=!picked;const w=wall();if(picked){preview.append(pair([L('Dolazak sada','Arrival now'),clock(w.minute)],[L('Izlazak do (procjena)','Leave by (estimate)'),clock(w.minute+picked[1])]));hint.textContent=L('Raspoloživost i točan termin potvrđuje server pri evidentiranju.','The server confirms availability and the exact slot at check-in.');}else hint.textContent=L('Nema dopuštenog trajanja zbog dnevnog limita, rezervacije ili kraja radnog vremena.','No allowed duration due to the daily limit, another booking or closing time.');}
   for(const d of durations){const b=btn('dc-btn gs-card-choice',`${d[1]} min${d[0]==='single'?' · '+L('jednokratno','single'):''}`,()=>{if(!stillSelected()||!allowed(...d))return;picked=d;quickChoice={id,duration:d[1]};drawChoice();});choices.push([d,b]);options.append(b);}
   fields.append(status,el('div','gs-card-control-label',L('Dolazak bez rezervacije · trajanje','Walk-in · duration')),options,preview,hint,physical,submit);drawChoice();
  })().catch(()=>{if(stillSelected()){fields.replaceChildren();warning(fields,'Podaci nisu dostupni.','Records unavailable.');}});
 }
 redrawArrival=drawArrivals;
 if(firstPaint||!arrivalSearch.children.length){
  lookup(arrivalSearch,arrivalState,roster.filter(p=>p.active),norm,matches,person,()=>redrawArrival?.(),{compact:true});
 }else drawArrivals();
 const activeRows=rows.filter(b=>b.status==='active'),historyRows=rows.filter(b=>!['booked','active'].includes(b.status));
 scheduleBody.append(el('h3','gs-list-title',L(`Trenutačno u teretani (${activeRows.length})`,`Currently in gym (${activeRows.length})`)));if(activeRows.length)activeRows.forEach(b=>bookingRow(b,scheduleBody));else scheduleBody.append(el('p','gs-empty',L('Trenutačno nema studenata u teretani.','No students currently in the gym.')));
 const otherBookings=el('div','gs-other-bookings');scheduleBody.append(otherBookings);
 let queueState=null,queueSignature='',otherSignature='';
 function queueSnapshot(list,act,occupancy,key,holds,openRows,configOK,peopleList){
  const validRow=b=>uid(b.id)&&uid(b.student_id)&&dayOK(b.booking_date)&&Number.isInteger(b.slot_minute)&&Number.isInteger(b.duration_minutes)&&tsOK(b.starts_at)&&tsOK(b.ends_at)&&Date.parse(b.starts_at)<Date.parse(b.ends_at);
  if(!ok(list)||!ok(act)||!list.data.every(validRow)||!act.data.every(b=>validRow(b)&&b.status==='active')||!ok(occupancy)||occupancy.data.length!==1||!ok(key)||key.data.length!==1||!verifyCustody(holds,openRows)||!configOK||!peopleList||!peopleList.every(p=>uid(p.id)&&typeof p.active==='boolean'))return null;
  const occupancyRow=occupancy.data[0],keyRow=key.data[0];
  if(!Number.isInteger(occupancyRow.active_count)||occupancyRow.active_count!==act.data.length||occupancyRow.capacity!==6||typeof occupancyRow.is_open!=='boolean'||typeof keyRow.card_held!=='boolean'||(occupancyRow.active_count>0&&!keyRow.card_held))return null;
  return {booked:list.data.filter(b=>b.status==='booked').sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at)),active:act.data,occupancy:occupancyRow,key:keyRow,holds:holds.data,people:peopleList};
 }
 function updateQueue(force=false){
  if(!safe()||!dueBody.isConnected)return;
  const now=Date.now(),fresh=queueState&&now-lastQueueRead<=25000&&wall().date===today;
  if(!fresh){if(queueSignature!=='unavailable'||force){queueSignature='unavailable';dueBody.replaceChildren(el('h3','gs-due-title',L('Očekivani dolasci','Expected arrivals')));warning(dueBody,'Aktualni dolasci nisu potvrđeni. Podaci se ponovno učitavaju.','Current arrivals unconfirmed. Retrying records.');otherBookings.replaceChildren();otherSignature='';}arrivalFold.meta.textContent=L('Provjera aktualnih dolazaka…','Checking current arrivals…');return;}
  const v=queueState,waiting=v.booked.filter(b=>Date.parse(b.starts_at)<=now&&now<Date.parse(b.ends_at)),others=v.booked.filter(b=>!waiting.includes(b));
  const first=v.occupancy.active_count===0,entry=v.occupancy.is_open&&v.occupancy.active_count<v.occupancy.capacity&&!v.key.missing_owner&&(first?!v.key.card_held:v.key.card_held)&&!uncertain&&!busy;
  const peopleById=new Map(v.people.map(p=>[p.id,p])),holdsById=new Map(v.holds.map(p=>[p.student_id,p]));
  const signature=JSON.stringify([waiting,v.active.map(b=>b.student_id),entry,first,waiting.map(b=>[peopleById.get(b.student_id),holdsById.get(b.student_id)])]);
  arrivalFold.meta.textContent=L(`${waiting.length} čeka dolazak · ${v.active.length} u teretani`,`${waiting.length} expected · ${v.active.length} in gym`);
  if(force||signature!==queueSignature){
   queueSignature=signature;dueBody.replaceChildren();const head=el('div','gs-due-head');head.append(el('h3','gs-due-title',L(`Očekivani dolasci (${waiting.length})`,`Expected arrivals (${waiting.length})`)),el('small','gs-due-live',L('Automatski','Automatic')));dueBody.append(head);
   if(!waiting.length)dueBody.append(el('p','gs-empty',L('Trenutačno nema rezerviranih studenata koji čekaju dolazak.','No booked students currently waiting to check in.')));
   else if(!entry)warning(dueBody,'Ulazak trenutačno nije moguć. Provjeri popunjenost, radno vrijeme i karticu teretane.','Entry currently unavailable. Check occupancy, opening hours and gym card.');
   for(const b of waiting){
    const p=peopleById.get(b.student_id),held=holdsById.get(b.student_id),duplicate=v.active.some(a=>a.student_id===b.student_id)||waiting.filter(a=>a.student_id===b.student_id).length!==1;
    const row=el('article','gs-due-row');row.dataset.bookingId=b.id;
    const top=el('div','gs-due-person'),who=el('div','gs-id-person-name');who.append(el('strong','',p?name(p):L('Nepoznat student','Unknown student')),el('small','',p?[clean(p.card_number)?L('Iskaznica ','ID ')+clean(p.card_number):null,room(p)?L('Objekt/soba ','Building/room ')+room(p):null].filter(Boolean).join(' · '):''));top.append(who,el('span','gs-due-wait',L('Čeka dolazak','Awaiting arrival')));row.append(top);
    const time=el('div','gs-due-slot');time.append(el('strong','',`${clock(b.slot_minute)} – ${clock(b.slot_minute+b.duration_minutes)}`),el('span','',L('Rezervirano','Booked')));row.append(time);
    if(held)row.append(el('p','gs-quick-hint',held.needs_verification?L('Lokaciju domske iskaznice treba provjeriti.','Verify the residence ID location.'):L('Domska iskaznica već je na recepciji.','Residence ID is already at reception.')));
    if(!p?.active||duplicate||held?.needs_verification)warning(row,'Potrebna je provjera identiteta ili evidencije studenta.','Student identity or records require verification.');
    const text=first?L('Preuzeta domska + predana kartica teretane','ID received + gym card issued'):L('Preuzeta domska iskaznica','Residence ID received');
    const submit=btn('dc-btn primary gs-primary gs-due-submit',text,()=>{
     if(!safe()||busy||uncertain||queueState!==v||Date.now()-lastQueueRead>25000||wall().date!==today||Date.now()<Date.parse(b.starts_at)||Date.now()>=Date.parse(b.ends_at)||!entry||!p?.active||duplicate||held?.needs_verification){void refreshDesk?.(new Set(['check']));return;}
     void mutate(host,n,s,'gym_check_in',{p_id:b.id,p_card_confirmed:true,p_key_confirmed:first},L('Dolazak evidentiran.','Arrival recorded.'),x=>x===true);
    });submit.disabled=!entry||!p?.active||duplicate||!!held?.needs_verification;row.append(submit);dueBody.append(row);
   }
   if(waiting.length&&entry)dueBody.append(el('p','gs-quick-hint gs-due-hint',first?L('Klikni nakon fizičkog preuzimanja domske iskaznice i predaje kartice teretane prvom studentu.','Click after receiving the ID and issuing the gym card to the first student.'):L('Klikni tek kada je domska iskaznica fizički na recepciji.','Click only when the residence ID is physically at reception.')));
  }
  const otherKey=JSON.stringify(others.map(b=>[b,now>=Date.parse(b.ends_at)]));
  if(force||otherKey!==otherSignature){otherSignature=otherKey;const previous=otherBookings.querySelector('details');if(previous)folds[previous.id]=previous.open;otherBookings.replaceChildren();if(others.length){const h=fold(otherBookings,'gym-booked-today',L('Ostale današnje rezervacije','Other bookings today'),L(`${others.length} termina`,`${others.length} slots`),false,true);others.forEach(b=>bookingRow(b,h.body));}}
 }
 queueState=queueSnapshot(bookings,active,occ,card,custody,openCustody,pricesOK,roster);updateQueueNow=updateQueue;updateQueue(true);
 if(historyRows.length){const h=fold(scheduleBody,'gym-visit-history',L('Današnja povijest','Today’s history'),L(`${historyRows.length} zapisa`,`${historyRows.length} records`),false,true);historyRows.forEach(b=>bookingRow(b,h.body));}
 }
 async function refreshData(changes){
  if(!safe()||reading||busy||dialog||document.hidden)return false;
  if(wall().date!==today){await render(host);return;}
  reading=true;
  try{
   const onlyPayment=changes.size===1&&changes.has('payments');
   const next=onlyPayment?snapshot:await read(changes);
   if(!safe())return;
   if(dialog||busy)return false;
   if(!onlyPayment)lastQueueRead=Date.now();
   if(snapshot&&((next.people!==snapshot.people&&JSON.stringify(snapshot.people)!==JSON.stringify(next.people))||
                 JSON.stringify(snapshot.config)!==JSON.stringify(next.config))){
    await render(host);return;
   }
   const changed=!snapshot||signature(next)!==signature(snapshot)||!updateQueueNow;
   snapshot=next;
   if(changed)paint(next,false);
   else{updateQueueNow();if(arrivalState.id&&has(changes,'bookings','payments','sync','check','clock'))redrawArrival?.();}
   if(has(changes,'bookings','payments','closures','rules','clock','check','sync')){
    const results=await Promise.all([refreshPayment?.(),refreshBooking?.()]);
    if(results.includes(false))return false;
   }
   return true;
  }finally{reading=false;}
 }
 snapshot=await read(new Set(['sync']));
 if(!safe())return;
 lastQueueRead=Date.now();paint(snapshot,true);
 refreshDesk=refreshData;
 queueTimer=setInterval(()=>{
  if(!safe()){stopQueue();return;}
  if(document.hidden||busy||dialog)return;
  updateQueueNow?.();
  const w=wall();
  if(w.minute!==lastMinute){lastMinute=w.minute;redrawArrival?.();}
  // Rescue stale snapshots even if a channel or an earlier read has failed.
  if(Date.now()-lastQueueRead>22000)void refreshData(new Set(['check'])).catch(()=>{});
 },1000);
 }
 return {render,hide,update:changes=>refreshDesk?refreshDesk(changes):false};
};
})();
