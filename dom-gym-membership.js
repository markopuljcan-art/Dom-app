/* V2.4.8.19: IGK gym membership, booking, cancellation and server-state workout timer.
 * All writes use the existing booking/cancellation RPCs; no local demo or payment writes.
 */
(()=>{'use strict';
const pending=new Map(),notices=new Map();
window.renderDomGymMembership=async function(host,api){
 const {L,el,btn,wall,add,dateFmt,clock,stamp,rpc,query,account,serial,ready,write,cancelBooking,refreshUnread}=api;
 const owner=account()?.id,session=serial();
 if(!owner)return;
 const root=el('div','gym-layout da-gym-live');
 const alive=()=>ready()&&session===serial()&&account()?.id===owner&&host.contains(root);
 const panel=(title,wide=false,cls='')=>{const p=el('section','dc-panel gym-panel '+cls+(wide?' gym-wide':''));p.append(el('h2','',title));root.append(p);return p;};
 api.stream?.watchDay(wall().date);
 const liveBanner=el('section','gym-wide igk-live-alert');
 liveBanner.hidden=true;liveBanner.setAttribute('role','status');root.append(liveBanner);
 async function liveState(){
  const r=await rpc('igk_gym_live');
  if(r.error)return r;
  return {data:[r.data]};
 }
 function showLive(x){
  const pause=x?.pause,wait=x?.waiting;
  liveBanner.replaceChildren();liveBanner.hidden=!pause&&!wait;
  if(pause){
   const label=L(...({fault:['Kvar opreme','Equipment fault'],cleaning:['Izvanredno čišćenje','Unscheduled cleaning'],
    card:['Kartica teretane nije dostupna','Gym card unavailable'],other:['Izvanredna stanka','Unscheduled break']}[pause.kind]||['Stanka','Break']));
   liveBanner.append(el('strong','',L('Teretana je privremeno zatvorena','Gym temporarily closed')),
    el('p','',label+(pause.until?L(' do ',' until ')+stamp(pause.until):L(' · do ponovnog otvaranja',' · until further notice'))),
    el('p','',L('Ako se teretana otvori prije kraja tvog termina, javi se recepciji. Ako termin istekne bez ulaska zbog zatvaranja, neće ti se upisati nedolazak.','If the gym reopens before your slot ends, see reception. If it expires without entry because of the closure, no absence will be recorded.')));
  }
  if(wait){
   const free=!pause&&x.is_open&&x.free_count>0;
   liveBanner.append(el('strong','',free?L('Oslobodilo se mjesto. Javi se recepciji.','Space available. See reception.'):L('Recepcija je evidentirala čekanje','Reception has recorded your wait')),
    el('p','',L('Čekaš od ','Waiting since ')+localTime(wait.since)+L('. Termin završava u ','. Your slot ends at ')+localTime(wait.ends)+L('. Ako ne uđeš do tada, neće ti se upisati nedolazak.','. If you cannot enter by then, no absence will be recorded.')));
  }
 }

 const timerPanel=panel(L('Moj trening','My workout'),true,'da-gym-timer-panel');
 timerPanel.id='gym-workout-timer';timerPanel.hidden=true;
 const timerTop=el('div','da-gym-timer-top');
 const timerDate=el('strong','da-gym-timer-date');
 const timerState=el('span','gym-membership-state');timerState.id='gym-timer-state';timerState.setAttribute('role','status');
 timerTop.append(timerDate,timerState);
 const timerBody=el('div','da-gym-timer-body');
 const dial=el('div','da-gym-timer-dial');dial.setAttribute('aria-hidden','true');
 const dialNS='http://www.w3.org/2000/svg',svg=document.createElementNS(dialNS,'svg');svg.setAttribute('viewBox','0 0 220 220');
 const ring=(cls)=>{const x=document.createElementNS(dialNS,'circle');x.setAttribute('cx','110');x.setAttribute('cy','110');x.setAttribute('r','96');x.setAttribute('fill','none');x.setAttribute('stroke-width','10');x.setAttribute('class',cls);return x;};
 const track=ring('da-gym-timer-track'),arc=ring('da-gym-timer-arc');arc.setAttribute('transform','rotate(-90 110 110)');arc.setAttribute('stroke-linecap','round');arc.setAttribute('pathLength','100');arc.setAttribute('stroke-dasharray','100');arc.setAttribute('stroke-dashoffset','100');svg.append(track,arc);
 const dialText=el('div','da-gym-timer-center');const timerCount=el('strong','da-gym-timer-count','—');timerCount.id='gym-timer-count';const timerLabel=el('span','da-gym-timer-label');dialText.append(timerCount,timerLabel);dial.append(svg,dialText);
 // The timer is not an aria-live clock: announce state changes only, not each second.
 dial.removeAttribute('aria-hidden');svg.setAttribute('aria-hidden','true');dialText.setAttribute('role','timer');
 const timerDetails=el('div','da-gym-timer-details');
 const timerMetric=(label)=>{const row=el('div','gym-membership-line'),val=el('strong','','—');row.append(el('span','',label),val);timerDetails.append(row);return val;};
 const timerStart=timerMetric(L('Rezervirani početak','Booked start')),timerArrival=timerMetric(L('Evidentirani dolazak','Recorded arrival')),timerEnd=timerMetric(L('Završetak termina','Booked end')),timerOccupancy=timerMetric(L('Trenutna popunjenost','Current occupancy'));
 const timerHint=el('p','da-gym-timer-hint');timerHint.id='gym-timer-hint';
 const timerFresh=el('p','gym-muted da-gym-timer-fresh');timerFresh.id='gym-timer-fresh';
 timerDetails.append(timerHint,timerFresh);timerBody.append(dial,timerDetails);timerPanel.append(timerTop,timerBody);
 const timerError=el('p','gym-muted',L('Status treninga nije dostupan. Osvježi podatke.','Workout status unavailable. Refresh data.'));timerError.hidden=true;timerPanel.append(timerError);
 const membership=panel(L('Moja članarina','My membership'),false,'gym-membership-panel');
 const art=el('div','gym-membership-art');art.setAttribute('aria-hidden','true');
 const ico=document.querySelector('.gym-brand .dc-icon svg');if(ico)art.append(ico.cloneNode(true));
 const artName=el('div','gym-membership-art-name');artName.append(el('strong','',L('Članstvo u teretani','Gym membership')),el('small','',L('Studentsko naselje IGK','IGK student residence')));art.append(artName,el('span','gym-membership-art-mark','Dormsy'));membership.append(art);
 const details=el('div','gym-membership-details');details.id='gym-membership-details';details.setAttribute('aria-live','polite');membership.append(details);
 const single=el('div','da-gym-single');single.id='gym-single-status';single.setAttribute('aria-live','polite');membership.append(single);
 const occupancy=panel(L('Trenutna popunjenost','Current occupancy'));
 const occ=el('div','da-gym-occ');occ.id='gym-live-occupancy';occ.setAttribute('aria-live','polite');occupancy.append(occ);
 occupancy.append(el('p','gym-muted',L('Stvarna popunjenost prema evidentiranim ulascima i izlascima na recepciji, ne prema rezervacijama.','Actual occupancy based on reception check-ins and check-outs, not reservations.')));
 const price=el('div','da-gym-prices');
 const priceLine=(name,value)=>{const a=el('div','gym-membership-line');a.append(el('span','',name),el('strong','',value));return a;};
 price.append(priceLine(L('Mjesečno','Monthly'),'20,00 €'),priceLine(L('Jednokratno · 120 min','Single visit · 120 min'),'5,00 €'),el('p','gym-muted',L('Uplata na recepciji gotovinom ili karticom.','Pay at reception by cash or card.')));occupancy.append(price);
 const schedule=panel(L('Rezerviraj trening','Book a workout'),true,'da-gym-booking-panel');
 const dates=el('div','da-gym-date-choices');dates.id='gym-date-choices';schedule.append(dates);
 schedule.append(el('h3','',L('Trajanje treninga','Workout duration')));
 const durations=el('div','gym-choices da-gym-duration');durations.id='gym-duration';schedule.append(durations);
 const entitlement=el('p','gym-banner');entitlement.id='gym-entitlement';entitlement.setAttribute('aria-live','polite');schedule.append(entitlement);
 const scheduleBar=el('div','da-gym-schedule-bar');const scheduleTitle=el('h3','');
 const first=btn('dc-btn',L('Prvi slobodan termin','First available slot'),findFirst);first.id='gym-first-free';scheduleBar.append(scheduleTitle,first);schedule.append(scheduleBar);
 const slots=el('div','da-gym-schedule');slots.id='gym-booking-slots';schedule.append(slots);
 const selection=el('div','da-gym-selection');selection.id='gym-selection';schedule.append(selection);
 const reserve=btn('dc-btn primary',L('Potvrdi rezervaciju','Confirm booking'),openConfirm);reserve.id='gym-reserve';selection.append(reserve);
 const status=el('p','gym-status da-gym-notice');status.id='gym-booking-status';status.setAttribute('role','status');schedule.append(status);
 const note=el('p','gym-muted',L('Broj slobodnih mjesta odnosi se na cijelo odabrano trajanje. Prvi slobodan termin pretražuje danas, sutra i prekosutra. Rezervaciju potvrđuje server.','Free places refer to the full selected duration. First available searches today and the next two days. The server confirms bookings.'));schedule.append(note);
 const tools=el('div','gym-actions da-gym-refresh');const updated=el('span','gym-muted');updated.id='gym-last-refresh';updated.setAttribute('role','status');
 const refresh=btn('dc-btn',L('Osvježi podatke','Refresh data'),()=>{void load();});refresh.id='gym-refresh';tools.append(refresh,updated);schedule.append(tools);
 const ownPanel=panel(L('Moji treninzi','My workouts'),true);const ownList=el('div','da-gym-own-list');ownList.id='gym-own-bookings';ownPanel.append(ownList);
 const ownNotice=el('p','gym-status da-gym-notice');ownNotice.id='gym-cancel-status';ownNotice.setAttribute('role','status');ownPanel.append(ownNotice);
 const calendar=el('a','dc-link',L('Sve rezervacije i kalendar','All bookings and calendar'));calendar.href='moje-rezervacije.html?aktivnost=gym';ownPanel.append(calendar);
 const dialog=el('dialog','da-gym-confirm');dialog.id='gym-confirm';dialog.setAttribute('aria-labelledby','gym-confirm-title');
 const dialogTitle=el('h2','',L('Potvrdi trening','Confirm workout'));dialogTitle.id='gym-confirm-title';
 const dialogCopy=el('p','');const dialogInfo=el('p','gym-muted',L('Rezervacija zauzima jedno mjesto tijekom cijelog treninga. Za ulazak je potrebna domska iskaznica.','The booking reserves one place for the whole workout. Your residence card is required at check-in.'));
 const dialogActions=el('div','gym-actions');const back=btn('dc-btn',L('Odustani','Cancel'),()=>dialog.close());const confirm=btn('dc-btn primary',L('Rezerviraj','Book'),submit);confirm.id='gym-confirm-submit';dialogActions.append(back,confirm);dialog.append(dialogTitle,dialogCopy,dialogInfo,dialogActions);root.append(dialog);
 const cancelDialog=el('dialog','da-gym-confirm da-gym-cancel-confirm');cancelDialog.id='gym-cancel-confirm';cancelDialog.setAttribute('aria-labelledby','gym-cancel-title');
 const cancelTitle=el('h2','',L('Otkaži trening?','Cancel workout?'));cancelTitle.id='gym-cancel-title';
 const cancelCopy=el('p','');const cancelInfo=el('p','gym-muted');
 const cancelActions=el('div','gym-actions');const keep=btn('dc-btn',L('Zadrži rezervaciju','Keep booking'),()=>cancelDialog.close());keep.autofocus=true;
 const cancelSubmit=btn('dc-btn da-gym-cancel-button',L('Potvrdi otkazivanje','Confirm cancellation'),submitCancellation);cancelSubmit.id='gym-cancel-submit';
 cancelActions.append(keep,cancelSubmit);cancelDialog.append(cancelTitle,cancelCopy,cancelInfo,cancelActions);root.append(cancelDialog);
 cancelDialog.addEventListener('close',()=>{if(!cancelDialog.open)cancelTarget=null;});
 const rules=panel(L('Pravila korištenja','Gym rules'),true);
 rules.append(el('p','gym-muted',L('06:00 – 24:00 · najviše 6 osoba · trening 60 ili 90 min (najviše 90 min dnevno) · rezervacije do 2 dana unaprijed. Jednokratni trening traje 120 min. Čišćenje utorkom 07:00 – 08:00. Za ulazak je potrebna domska iskaznica.','06:00 – 24:00 · up to 6 people · 60 or 90 min workouts (max 90 min daily) · book up to 2 days ahead. A single visit lasts 120 min. Cleaning Tuesday 07:00 – 08:00. Residence card required at check-in.')));
 host.append(root);
 let loading=false,queued=false,day=wall().date,duration=90,picked=null,confirmation=null,cancelTarget=null,loadedToday=null,payments=null,bookings=null;
 const schedules=new Map();
 let revision=0, lastOcc=null, finding=false, periodicOK=true;
 function chooseDate(d){
  if(blocked()||d===day)return;
  revision++;day=d;picked=null;notices.delete(owner);schedules.clear();
  void readDay(d);
 }
 async function readDay(d){
  const revisionAtStart=revision;
  loading=true;drawControls();
  try{
   await api.stream?.watchDay(d,true);
   if(!alive()||revisionAtStart!==revision)return;
   const [r]=await Promise.allSettled([rpc('gym_availability',{p_date:d})]);
   if(alive()&&revisionAtStart===revision&&d===day)schedules.set(d,readSchedule(r));
  }finally{
   if(alive()&&revisionAtStart===revision){loading=false;drawControls();if(queued){queued=false;void load();}}
  }
 }
 // Read-only, session-bound snapshot. Never infer actual attendance from a scheduled start.
 let timerRows=null,timerOcc=null,timerReadAt=0,timerFailed=false,timerInterval=null;
 const setText=(node,value)=>{const text=String(value);if(node.textContent!==text)node.textContent=text;};
 const hms=(ms)=>{const sec=Math.max(0,Math.ceil(ms/1000));return [Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(n=>String(n).padStart(2,'0')).join(':');};
 const localTime=t=>Number.isFinite(Date.parse(t))?new Intl.DateTimeFormat('hr-HR',{timeZone:'Europe/Zagreb',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(t)):'—';
 function drawTimer(){
  if(!alive()){if(timerInterval!==null){clearInterval(timerInterval);timerInterval=null;}timerPanel.hidden=true;return;}
  if(timerFailed){timerPanel.hidden=false;timerTop.hidden=true;timerBody.hidden=true;timerError.hidden=false;timerPanel.dataset.state='unknown';return;}
  if(!timerRows){timerPanel.hidden=true;return;}
  const now=Date.now(),sorted=timerRows.filter(b=>b.status==='active'||b.status==='booked').slice().sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at));
  // Active attendance takes priority even when overdue; past unconfirmed reservations never become active locally.
  const active=sorted.find(b=>b.status==='active');
  const current=sorted.find(b=>b.status==='booked'&&Date.parse(b.starts_at)<=now&&now<Date.parse(b.ends_at));
  const future=sorted.find(b=>b.status==='booked'&&Date.parse(b.starts_at)>now);
  const missed=sorted.filter(b=>b.status==='booked'&&b.booking_date===wall().date&&Date.parse(b.ends_at)<=now).at(-1);
  const b=active||current||future||missed;
  if(!b){timerPanel.hidden=true;return;}
  timerPanel.hidden=false;timerTop.hidden=false;timerBody.hidden=false;timerError.hidden=true;
  const start=Date.parse(b.starts_at),end=Date.parse(b.ends_at),arrival=Date.parse(b.started_at);
  const mode=b.status==='active'?(now>=end?'overdue':'active'):now<start?'upcoming':now<end?'waiting':'unconfirmed';
  const fresh=now-timerReadAt<=120000&&now>=timerReadAt-5000;
  const stateText={upcoming:L('Rezervirano','Booked'),waiting:L('Čeka dolazak','Awaiting check-in'),active:L('U tijeku','In progress'),overdue:L('Vrijeme je isteklo','Time expired'),unconfirmed:L('Dolazak nije evidentiran','Check-in not recorded')}[mode];
  timerPanel.dataset.state=mode;timerState.dataset.state=mode==='active'?'active':mode==='overdue'||mode==='unconfirmed'?'unknown':'reserved';
  setText(timerDate,`${dateFmt(b.booking_date)} · ${clock(b.slot_minute)} – ${clock(b.slot_minute+b.duration_minutes)}`);
  setText(timerState,fresh?stateText:L('Zadnje potvrđeno: ','Last confirmed: ')+stateText);
  setText(timerStart,clock(b.slot_minute));setText(timerEnd,clock(b.slot_minute+b.duration_minutes));setText(timerArrival,b.status==='active'?localTime(b.started_at):'—');
  setText(timerOccupancy,fresh&&timerOcc?`${timerOcc.active_count} / ${timerOcc.capacity}`:'—');
  const remaining=mode==='upcoming'?start-now:mode==='active'||mode==='waiting'?end-now:0;
  const percent=mode==='upcoming'?100:mode==='active'||mode==='waiting'?100*Math.max(0,Math.min(1,(end-now)/(end-start))):0;
  // Use absolute server-provided timestamps, not decrementing local counters.
  arc.setAttribute('stroke-dashoffset',String(100-percent));setText(timerCount,hms(remaining));
  setText(timerLabel,mode==='upcoming'?L('Do početka termina','Until booked start'):mode==='waiting'?L('Do kraja termina','Until booked end'):L('Preostalo vrijeme','Time remaining'));
  const hint={upcoming:L('Za početak treninga javi se na recepciju s domskom iskaznicom.','Check in at reception with your residence card.'),waiting:L('Termin je počeo, ali recepcija još nije evidentirala tvoj ulazak.','Your booked time has begun, but reception has not recorded your check-in.'),active:L('Nakon treninga javi se na recepciju radi evidentiranja izlaska.','After training, return to reception to check out.'),overdue:L('Termin je završio. Javi se na recepciju radi izlaska. Još si evidentiran kao prisutan.','Your booked time has ended. Return to reception to check out. You are still recorded as present.'),unconfirmed:L('Termin je prošao bez evidentiranog ulaska. Ako je potrebno, javi se na recepciju.','The booked time passed without a recorded check-in. Contact reception if needed.')}[mode];
  const queuedHere=timerOcc?.waiting?.booking===b.id&&mode==='waiting';
  if(queuedHere&&fresh)setText(timerState,L('Čekanje evidentirano','Wait recorded'));
  setText(timerHint,queuedHere?L('Prije ulaska predaj domsku na recepciji.','Give reception your ID before entry.'):hint);
  setText(timerFresh,(fresh?L('Stanje potvrđeno: ','Status confirmed: '):L('Podaci možda nisu aktualni. Osvježi podatke. Zadnja provjera: ','Data may be out of date. Refresh data. Last check: '))+stamp(new Date(timerReadAt).toISOString()));
  timerFresh.dataset.stale=String(!fresh);
 }
 function timerSnapshot(rows,occResult){
  timerRows=rows?rows.slice():null;timerFailed=!rows;timerReadAt=Date.now();
  const x=occResult?.status==='fulfilled'&&!occResult.value.error&&Array.isArray(occResult.value.data)&&occResult.value.data.length===1?occResult.value.data[0]:null;
  timerOcc=x&&Number.isInteger(x.capacity)&&x.capacity>0&&x.capacity<=100&&Number.isInteger(x.active_count)&&x.active_count>=0?x:null;
  drawTimer();
 }
 timerInterval=setInterval(drawTimer,1000);
 const blocked=()=>loading||finding||pending.has(owner)||!alive();
 const kind=()=>duration===120?'single':'month';
 const showNotice=()=>{const n=notices.get(owner),op=pending.get(owner);
  for(const [node,scope] of [[status,'book'],[ownNotice,'cancel']]){
   const waiting=op===scope,visible=!op&&n&&(n.scope||'book')===scope;
   node.textContent=waiting?(scope==='cancel'?L('Otkazivanje treninga…','Cancelling workout…'):L('Potvrđivanje rezervacije…','Confirming booking…')):visible?L(...n.text):'';
   node.dataset.state=waiting?'pending':visible?n.state:'';node.hidden=!node.textContent;
  }
 };
 const message=(hr,en,state='info')=>{notices.set(owner,{text:[hr,en],state});showNotice();};
 const loadingText=()=>L('Učitavanje podataka…','Loading data…');
 const unavailable=()=>L('Podaci trenutno nisu dostupni. Pokušaj osvježiti.','Data is temporarily unavailable. Try refreshing.');
 const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T12:00:00Z'));
 const dateOrDash=d=>validDate(d)?dateFmt(d):'—';
 const line=(label,value,kind)=>{const row=el('div','gym-membership-line');const val=el('strong',kind?'gym-membership-state':'',value);if(kind)val.dataset.state=kind;row.append(el('span','',label),val);return row;};
 // Read every own row (not just the latest page) before deriving an unused single payment.
 async function all(table,cols,configure){
  const rows=[];const pageSize=250;
  for(let i=0;i<8;i++){
   if(!alive())throw Error('SESSION_CHANGED');
   const r=await query(table,cols,q=>configure(q.eq('student_id',owner)).order('id').range(i*pageSize,(i+1)*pageSize-1));
   if(r.error||!Array.isArray(r.data))throw Error('READ_FAILED');
   if(r.data.some(x=>x.student_id!==owner||x.residence_id!=='igk'))throw Error('ROW_SCOPE');
   rows.push(...r.data);
   if(r.data.length<pageSize){if(new Set(rows.map(x=>x.id)).size!==rows.length)throw Error('DUPLICATE_ROWS');return rows;}
  }
  throw Error('PAGE_LIMIT');
 }
 function drawMembership(payments,bookings){
  const today=wall().date;
  if(payments.status!=='fulfilled'||payments.value.some(p=>!['month','single'].includes(p.kind)||!validDate(p.valid_from)||(p.kind==='month'&&(!validDate(p.valid_until)||p.valid_until<=p.valid_from)))){
   details.replaceChildren(line(L('Status','Status'),L('Nije dostupno','Unavailable'),'unknown'),el('p','gym-muted',unavailable()));single.replaceChildren(el('strong','',L('Jednokratna uplata','Single-visit payment')),el('p','gym-muted',unavailable()));return false;
  }
  const p=payments.value;
  const months=p.filter(x=>x.kind==='month').sort((a,b)=>b.valid_from.localeCompare(a.valid_from)||String(b.paid_at).localeCompare(String(a.paid_at)));
  const current=months.find(x=>x.valid_from<=today&&today<x.valid_until),latest=current||months[0];
  const state=current?'active':latest?(latest.valid_from>today?'future':'expired'):'unpaid';
  const stateLabel={active:L('Plaćeno','Paid'),expired:L('Istekla','Expired'),future:L('Još ne vrijedi','Not yet valid'),unpaid:L('Nije plaćeno','Not paid')}[state];
  details.replaceChildren(line(L('Status','Status'),stateLabel,state),line(L('Vrijedi od','Valid from'),dateOrDash(latest?.valid_from)),line(L('Istječe (u 00:00)','Expires (at 00:00)'),dateOrDash(latest?.valid_until)));
  if(current)details.append(el('p','gym-muted',L(`Posljednji dan korištenja: ${dateFmt(add(current.valid_until,-1))}`,`Last valid day: ${dateFmt(add(current.valid_until,-1))}`)));
  else details.append(el('p','gym-muted',L('Za redovne treninge potrebna je važeća članarina.','Regular workouts require a valid membership.')));
  single.replaceChildren(el('strong','',L('Jednokratni trening','Single visit')));
  if(bookings.status!=='fulfilled'||bookings.value.some(b=>!b.payment_id||!['booked','active','done'].includes(b.status))){single.append(el('p','gym-muted',unavailable()));return false;}
  const paidSingles=p.filter(x=>x.kind==='single'&&x.valid_from<=today);
  const used=new Set(bookings.value.map(b=>b.payment_id));const unused=paidSingles.filter(x=>!used.has(x.id));
  if(unused.length){single.append(line(L('Uplata','Payment'),L('Dostupna','Available'),'active'),el('p','gym-muted',L('Plaćen jednokratni trening od 120 min još nije iskorišten.','A paid 120-minute single visit is still unused.')));}
  else if(paidSingles.some(x=>bookings.value.some(b=>b.payment_id===x.id&&['booked','active'].includes(b.status))))single.append(line(L('Uplata','Payment'),L('Vezana uz trening','Assigned to workout'),'reserved'));
  else single.append(line(L('Uplata','Payment'),paidSingles.length?L('Iskorištena','Used'):L('Nema uplate','No payment'),paidSingles.length?'expired':'unpaid'));
  return true;
 }
 function drawOcc(result){
  const x=result.status==='fulfilled'&&!result.value.error&&Array.isArray(result.value.data)&&result.value.data.length===1?result.value.data[0]:null;
  showLive(x);
  if(!x||!Number.isInteger(x.capacity)||x.capacity<1||x.capacity>100||!Number.isInteger(x.active_count)||x.active_count<0||!Number.isInteger(x.free_count)||x.free_count<0||typeof x.is_open!=='boolean'){occ.replaceChildren(el('p','gym-muted',unavailable()));return false;}
  const bar=el('div','gym-capacity');bar.setAttribute('aria-hidden','true');bar.style.gridTemplateColumns=`repeat(${Math.min(x.capacity,12)},minmax(0,1fr))`;
  for(let i=0;i<x.capacity;i++){const a=el('span');a.dataset.used=String(i<x.active_count);bar.append(a);}
  occ.replaceChildren(el('div','gym-big',`${x.active_count} / ${x.capacity}`),bar,el('p',x.is_open?(x.free_count>0?'gym-good':'gym-warn'):'gym-muted',x.is_open?L(`${x.free_count} slobodnih mjesta`,`${x.free_count} free places`):L('Trenutno zatvoreno / ulazak nije moguć','Currently closed / check-in unavailable')));
  return true;
 }
 function readSchedule(result){
  const rows=result.status==='fulfilled'&&!result.value.error?result.value.data:null;
  if(!Array.isArray(rows)||rows.length!==36||new Set(rows.map(x=>x.slot_minute)).size!==36||rows.some(x=>!Number.isInteger(x.slot_minute)||x.slot_minute<360||x.slot_minute>1410||x.slot_minute%30||!['closed','past','full','free'].includes(x.status)||!Number.isInteger(x.available)||!Number.isInteger(x.capacity)||!Number.isInteger(x.reserved)||x.reserved<0||x.available<0||x.available>x.capacity||x.capacity<1||x.capacity>100||(x.status==='free'&&(x.available<=0||x.available!==x.capacity-x.reserved))))return null;
  return rows.slice().sort((a,b)=>a.slot_minute-b.slot_minute);
 }
 function validBooking(b){return b.payment_id&&validDate(b.booking_date)&&['month','single'].includes(b.kind)&&['booked','active','done'].includes(b.status)&&Number.isInteger(b.slot_minute)&&b.slot_minute>=360&&(b.slot_minute%30===0||b.walk_in===true)&&[60,90,120].includes(b.duration_minutes)&&b.slot_minute+b.duration_minutes<=1440&&(b.kind==='single'?b.duration_minutes===120:b.duration_minutes!==120)&&Number.isFinite(Date.parse(b.starts_at))&&Number.isFinite(Date.parse(b.ends_at))&&Date.parse(b.ends_at)-Date.parse(b.starts_at)===b.duration_minutes*60000&&(b.status!=='active'||(Number.isFinite(Date.parse(b.started_at))&&Date.parse(b.started_at)>=Date.parse(b.starts_at)&&Date.parse(b.started_at)<Date.parse(b.ends_at)))&&(b.status!=='done'||(Number.isFinite(Date.parse(b.started_at))&&Number.isFinite(Date.parse(b.ended_at))&&Date.parse(b.ended_at)>=Date.parse(b.started_at)));}
 function allowed(d){
  if(!payments||!bookings)return {ok:false,text:unavailable()};
  if(d<wall().date||d>add(wall().date,2))return {ok:false,text:L('Datum je izvan raspona rezerviranja.','Date is outside the booking window.')};
  const k=kind(),same=bookings.filter(b=>b.booking_date===d),used=new Set(bookings.map(b=>b.payment_id));
  const paid=payments.some(p=>p.kind===k&&p.valid_from<=d&&(k==='month'?d<p.valid_until:!used.has(p.id)));
  if(!paid)return {ok:false,text:k==='month'?L('Za odabrani datum potrebna je važeća članarina. Uplata na recepciji.','A valid membership is required on the selected date. Pay at reception.'):L('Potrebna je neiskorištena jednokratna uplata od 5,00 € na recepciji.','An unused €5 single-visit payment is required. Pay at reception.')};
  const usedMinutes=same.reduce((n,b)=>n+Math.max(b.duration_minutes,b.status==='done'?Math.ceil((Date.parse(b.ended_at)-Date.parse(b.started_at))/60000):0),0);
  const limit=k==='single'?120:90;
  if(same.some(b=>b.kind==='single'||k==='single')||usedMinutes+duration>limit)return {ok:false,text:L('Odabrano trajanje prelazi preostali dnevni limit.','Selected duration exceeds the remaining daily limit.')};
  return {ok:true,text:k==='month'?L(`Članarina vrijedi za odabrani datum. Preostali dnevni limit: ${limit-usedMinutes} min.`,`Membership valid for the selected date. Remaining daily allowance: ${limit-usedMinutes} min.`):L('Jednokratna uplata dostupna · 120 min treninga.','Single-visit payment available · 120 min workout.')};
 }
 function freeRun(d,m){
  const now=wall(),rows=schedules.get(d);
  if(!rows||loadedToday!==now.date||d<now.date||d>add(now.date,2)||(d===now.date&&m<=now.minute)||m+duration>1440)return null;
  if(!allowed(d).ok||bookings.some(b=>b.booking_date===d&&b.slot_minute<m+duration&&b.slot_minute+b.duration_minutes>m))return null;
  const run=rows.filter(x=>x.slot_minute>=m&&x.slot_minute<m+duration);
  if(run.length!==duration/30||run.some(x=>x.status!=='free'||x.available<=0))return null;
  return {available:Math.min(...run.map(x=>x.available)),capacity:Math.min(...run.map(x=>x.capacity))};
 }
 function drawControls(){
  if(!alive())return;
  const now=wall().date;if(day<now||day>add(now,2)){day=now;picked=null;}
  dates.replaceChildren();for(let i=0;i<3;i++){const d=add(now,i),b=btn('dc-btn da-gym-date', '',()=>chooseDate(d));b.dataset.date=d;b.disabled=blocked();b.setAttribute('aria-pressed',String(day===d));b.append(el('strong','',[L('Danas','Today'),L('Sutra','Tomorrow'),L('Prekosutra','In 2 days')][i]),el('small','',dateFmt(d,{day:'numeric',month:'short'})));dates.append(b);}
  durations.replaceChildren();for(const n of [60,90,120]){const b=btn('dc-btn',`${n} min${n===120?' · '+L('jednokratno','single visit'):''}`,()=>{duration=n;picked=null;notices.delete(owner);drawControls();});b.dataset.duration=String(n);b.disabled=blocked();b.setAttribute('aria-pressed',String(n===duration));durations.append(b);}
  scheduleTitle.textContent=dateFmt(day,{dateStyle:'full'});
  const permission=allowed(day);entitlement.textContent=loading?loadingText():permission.text;entitlement.dataset.allowed=String(permission.ok&&!loading);
  first.disabled=blocked()||!payments||!bookings||loadedToday!==now||![now,add(now,1),add(now,2)].some(d=>allowed(d).ok);
  const rows=schedules.get(day);slots.replaceChildren();
  if(loading)slots.append(el('p','gym-muted',loadingText()));else if(!rows||loadedToday!==now)slots.append(el('p','gym-muted',unavailable()));else for(const x of rows){
   const run=freeRun(day,x.slot_minute);const enabled=!blocked()&&!!run;const b=btn('da-gym-slot','',()=>{if(!blocked()&&freeRun(day,x.slot_minute)){picked=x.slot_minute;notices.delete(owner);drawControls();}});b.dataset.minute=String(x.slot_minute);b.dataset.state=x.status;b.disabled=!enabled;b.setAttribute('aria-pressed',String(picked===x.slot_minute&&enabled));
   const label=x.status==='closed'?L('Zatvoreno','Closed'):x.status==='past'?L('Prošlo','Past'):x.status==='full'?L('Popunjeno','Full'):run?`${run.available}/${run.capacity} ${L('slobodno','free')}`:!permission.ok?`${x.available}/${x.capacity} ${L('slobodno / 30 min','free / 30 min')}`:L('Nedostupno','Workout unavailable');
   b.append(el('strong','',clock(x.slot_minute)),el('small','',label));slots.append(b);
  }
  if(!loading&&picked!==null&&!freeRun(day,picked))picked=null;
  selection.replaceChildren();const info=el('div','da-gym-selected-copy');
  if(picked!==null&&freeRun(day,picked)){info.append(el('small','gym-muted',L('Odabrani trening','Selected workout')),el('strong','',`${dateFmt(day)} · ${clock(picked)} – ${clock(picked+duration)}`),el('small','gym-muted',`${duration} min · ${kind()==='month'?L('Članarina','Membership'):L('Jednokratna uplata','Single visit')}`));}
  else info.append(el('strong','',L('Odaberi početak treninga','Choose a workout start')),el('small','gym-muted',L('Rezervirat ćeš jedno mjesto za cijeli trening.','You will reserve one place for the entire workout.')));
  reserve.disabled=blocked()||picked===null||!freeRun(day,picked);selection.append(info,reserve);refresh.disabled=blocked();syncCancelButtons();showNotice();
 }
 // Read only the displayed day in the background. Search other days on demand.
 async function findFirst(){
  if(blocked()||!payments||!bookings)return;
  const today=wall().date;
  finding=true;revision++;drawControls();
  try{
   for(let i=0;i<3;i++){
    const d=add(today,i);if(!allowed(d).ok)continue;
    const [r]=await Promise.allSettled([rpc('gym_availability',{p_date:d})]);
    if(!alive())return;
    if(wall().date!==today){queued=true;return;}
    const rows=readSchedule(r);schedules.set(d,rows);
    if(!rows){message('Nije moguće potvrditi najraniji termin. Osvježi podatke.','Cannot confirm the earliest slot. Refresh data.','warning');return;}
    const x=rows.find(row=>freeRun(d,row.slot_minute));
    if(x){
     day=d;picked=x.slot_minute;api.stream?.watchDay(d);
     message('Pronađen je prvi slobodan termin. Potvrdi ako ti odgovara.','First available slot found. Confirm if it suits you.');return;
    }
   }
   message('Nema dostupnog termina za odabrano trajanje i pravo korištenja.','No slot fits the selected duration and payment entitlement.','warning');
  }finally{
   finding=false;if(alive()){drawControls();if(queued){queued=false;void load();}}
  }
 }
 function canCancel(b){return !!b&&b.status==='booked'&&Date.parse(b.starts_at)>Date.now();}
 function syncCancelButtons(){for(const b of ownList.querySelectorAll('button[data-cancel-id]'))b.disabled=blocked()||!canCancel(bookings?.find(x=>x.id===b.dataset.cancelId));}
 function drawOwn(){
  ownList.replaceChildren();if(!bookings){ownList.append(el('p','gym-muted',unavailable()));return;}
  const rows=bookings.filter(b=>b.status==='active'||b.status==='booked').sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at));
  if(!rows.length){ownList.append(el('p','gym-muted',L('Nema rezerviranih treninga.','No booked workouts.')));return;}
  for(const b of rows){
   const row=el('div','gym-row da-gym-own-row'),copy=el('div','da-gym-own-copy');
   const label=`${dateFmt(b.booking_date)} · ${clock(b.slot_minute)} – ${clock(b.slot_minute+b.duration_minutes)}`;
   copy.append(el('strong','',label),el('small','gym-muted',`${b.duration_minutes} min · ${b.kind==='single'?L('Jednokratno','Single visit'):L('Članarina','Membership')}`));
   const actions=el('div','da-gym-own-actions');actions.append(el('span','gym-membership-state',b.status==='active'?(Date.parse(b.ends_at)<=Date.now()?L('Isteklo · čeka izlazak','Expired · awaiting check-out'):L('U tijeku','In progress')):Date.parse(b.ends_at)<=Date.now()?L('Čeka evidenciju recepcije','Awaiting reception record'):L('Rezervirano','Booked')));
   if(canCancel(b)){
    const cancel=btn('dc-btn da-gym-cancel-button',L('Otkaži','Cancel'),()=>openCancellation(b.id));cancel.dataset.cancelId=b.id;
    cancel.setAttribute('aria-label',`${L('Otkaži trening','Cancel workout')} ${label}`);cancel.disabled=blocked();actions.append(cancel);
   }
   row.append(copy,actions);ownList.append(row);
  }
 }
 function cancelMessage(hr,en,state='info'){notices.set(owner,{scope:'cancel',state,text:[hr,en]});showNotice();}
 function openCancellation(id){
  if(blocked()||dialog.open||cancelDialog.open)return;
  const b=bookings?.find(x=>x.id===id);
  if(!canCancel(b)){cancelMessage('Termin više nije moguće otkazati. Osvježi podatke.','This workout can no longer be cancelled. Refresh data.','warning');void load();return;}
  cancelTarget=b.id;
  cancelCopy.textContent=`${dateFmt(b.booking_date,{dateStyle:'full'})} · ${clock(b.slot_minute)} – ${clock(b.slot_minute+b.duration_minutes)} (${b.duration_minutes} min)`;
  cancelInfo.textContent=b.kind==='single'?L('Oslobodit ćeš mjesto za cijeli trening. Jednokratna uplata od 5,00 € ponovno će biti dostupna za rezerviranje.','The place will be released for the entire workout. The €5 single-visit payment will become available for another booking.'):L('Oslobodit ćeš mjesto za cijeli trening i vratiti dnevnu kvotu za taj datum.','The place will be released for the entire workout and your daily allowance for that date will be restored.');
  cancelDialog.showModal();keep.focus();
 }
 async function submitCancellation(){
  const id=cancelTarget;cancelTarget=null;cancelDialog.close();
  if(!id||blocked())return;
  const b=bookings?.find(x=>x.id===id);
  if(!canCancel(b)){cancelMessage('Termin je započeo ili više nije dostupan za otkazivanje.','This workout has started or can no longer be cancelled.','warning');await load();return;}
  if(typeof cancelBooking!=='function'){cancelMessage('Otkazivanje nije dostupno. Osvježi stranicu.','Cancellation unavailable. Refresh the page.','warning');return;}
  pending.set(owner,'cancel');notices.delete(owner);drawControls();let r;
  try{r=await cancelBooking({p_id:b.id});}catch(error){r={error};}
  const ok=!r?.error&&r?.data===true;
  const errors={BOOKING_NOT_AVAILABLE:['Termin više nije dostupan za otkazivanje. Možda je već otkazan ili započeo.','This workout can no longer be cancelled. It may have been cancelled or already started.'],ACCESS_DENIED:['Račun nema pravo otkazivanja.','This account cannot cancel the workout.'],GYM_NOT_AVAILABLE:['Otkazivanje treninga nije dostupno.','Workout cancellation is unavailable.']};
  const err=errors[String(r?.error?.message||'')];
  notices.set(owner,ok?{scope:'cancel',state:'success',text:[`Trening otkazan: ${dateFmt(b.booking_date)} · ${clock(b.slot_minute)} – ${clock(b.slot_minute+b.duration_minutes)}.`,`Workout cancelled: ${dateFmt(b.booking_date)} · ${clock(b.slot_minute)} – ${clock(b.slot_minute+b.duration_minutes)}.`]}:err?{scope:'cancel',state:'error',text:err}:{scope:'cancel',state:'warning',text:['Potvrda otkazivanja nije primljena. Provjeri Moje treninge prije novog pokušaja.','Cancellation confirmation was not received. Check My workouts before trying again.']});
  pending.delete(owner);
  if(alive()){await load();if(ok&&alive()&&refreshUnread)void refreshUnread();}else if(account()?.id===owner){void window.refreshDomGymMembership?.();if(ok&&refreshUnread&&ready())void refreshUnread();}
 }
 function openConfirm(){if(blocked()||dialog.open||cancelDialog.open||picked===null||!freeRun(day,picked))return;confirmation={date:day,minute:picked,duration,kind:kind()};dialogCopy.textContent=`${dateFmt(day,{dateStyle:'full'})} · ${clock(picked)} – ${clock(picked+duration)} (${duration} min) · ${duration===120?L('Jednokratna uplata','Single visit'):L('Članarina','Membership')}`;dialog.showModal();}
 async function submit(){
  const c=confirmation;dialog.close();confirmation=null;
  if(!c||blocked()||c.date!==day||c.minute!==picked||c.duration!==duration||!freeRun(c.date,c.minute))return;
  if(typeof write!=='function'){message('Rezerviranje nije dostupno. Osvježi stranicu.','Booking unavailable. Refresh the page.','warning');return;}
  pending.set(owner,'book');notices.delete(owner);drawControls();let r;
  try{r=await write({p_date:c.date,p_minute:c.minute,p_duration:c.duration,p_kind:c.kind});}catch(error){r={error};}
  const ok=!r?.error&&typeof r?.data==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(r.data);
  const errors={PAYMENT_REQUIRED:['Potrebna je važeća uplata za taj trening.','A valid payment is required for this workout.'],DAILY_LIMIT_REACHED:['Dosegnut je dnevni limit treninga.','Daily workout limit reached.'],OVERLAPPING_BOOKING:['Već imaš trening u tom terminu.','You already have an overlapping workout.'],GYM_CAPACITY_REACHED:['Termin se u međuvremenu popunio.','The slot has filled in the meantime.'],GYM_CLOSED:['Teretana je zatvorena u tom terminu.','The gym is closed during that workout.'],ACTIVITY_CLOSED:['Teretana je zatvorena u tom terminu.','The gym is closed during that workout.'],SLOT_IN_PAST:['Termin je već počeo.','The slot has already started.'],DATE_OUT_OF_RANGE:['Datum više nije u dopuštenom rasponu.','Date is outside the booking window.'],ACCESS_DENIED:['Račun nema pravo rezerviranja.','This account cannot make bookings.'],GYM_NOT_AVAILABLE:['Rezervacije teretane nisu dostupne.','Gym bookings are unavailable.'],GYM_RULES_NOT_CONFIGURED:['Pravila teretane nisu dostupna.','Gym rules are not configured.'],INVALID_SLOT:['Odabir termina nije valjan.','Invalid slot selection.']};
  const err=errors[String(r?.error?.message||'')];
  notices.set(owner,ok?{state:'success',text:[`Trening rezerviran: ${dateFmt(c.date)} · ${clock(c.minute)} – ${clock(c.minute+c.duration)}.`,`Workout booked: ${dateFmt(c.date)} · ${clock(c.minute)} – ${clock(c.minute+c.duration)}.`]}:err?{state:'error',text:err}:{state:'warning',text:['Potvrda rezervacije nije primljena. Provjeri popis Mojih treninga prije novog pokušaja.','Booking confirmation was not received. Check My workouts before trying again.']});
  pending.delete(owner);picked=null;
  if(alive()){await load();if(ok&&alive()&&refreshUnread)void refreshUnread();}else if(account()?.id===owner){void window.refreshDomGymMembership?.();if(ok&&refreshUnread&&ready())void refreshUnread();}
 }
 const readPayments=()=>all('gym_payments','id,residence_id,student_id,kind,amount_cents,paid_at,valid_from,valid_until',q=>q);
 const readBookings=()=>all('gym_bookings','id,residence_id,student_id,payment_id,kind,booking_date,slot_minute,duration_minutes,starts_at,ends_at,started_at,ended_at,status,walk_in',q=>q.in('status',['booked','active','done']));
 const validPayment=p=>['month','single'].includes(p.kind)&&validDate(p.valid_from)&&(p.kind==='single'?p.valid_until===null:validDate(p.valid_until)&&p.valid_until>p.valid_from);
 async function load(){
  if(!alive()||dialog.open||cancelDialog.open)return;
  if(loading||finding){queued=true;return;}
  loading=true;revision++;const today=wall().date;
  if(day<today||day>add(today,2)||loadedToday&&today!==loadedToday){day=today;picked=null;}
  api.stream?.watchDay(day);const ds=[day];
  payments=null;bookings=null;schedules.clear();
  for(const node of [details,single,occ,ownList])node.replaceChildren(el('p','gym-muted',loadingText()));updated.textContent=loadingText();drawControls();
  try{
   const results=await Promise.allSettled([
    readPayments(),readBookings(),
    liveState(),...ds.map(d=>rpc('gym_availability',{p_date:d}))
   ]);
   if(!alive())return;
   if(today!==wall().date){picked=null;queued=true;return;}
   if(results[0].status==='fulfilled'&&results[0].value.every(validPayment))payments=results[0].value;
   if(results[1].status==='fulfilled'&&results[1].value.every(validBooking))bookings=results[1].value;
   lastOcc=results[2];const m=drawMembership(payments?results[0]:{status:'rejected'},bookings?results[1]:{status:'rejected'}),o=drawOcc(results[2]);ds.forEach((d,i)=>schedules.set(d,readSchedule(results[i+3])));loadedToday=today;drawOwn();timerSnapshot(bookings,results[2]);
   periodicOK=m&&o&&ds.every(d=>schedules.get(d));updated.textContent=periodicOK?L('Osvježeno: ','Updated: ')+stamp(new Date().toISOString()):L('Dio podataka nije dostupan.','Some data is unavailable.');
  }catch{if(alive()){showLive(null);periodicOK=false;lastOcc=null;payments=null;bookings=null;timerSnapshot(null,null);schedules.clear();for(const node of [details,single,occ,ownList])node.replaceChildren(el('p','gym-muted',unavailable()));updated.textContent=unavailable();}}
  finally{if(alive()){loading=false;drawControls();if(queued){queued=false;queueMicrotask(()=>{if(alive())void load();});}}}
 }
 // A live read never clears a draft or replaces an open confirmation.
 window.updateDomGymMembership=async function(changes){
  if(!alive())return;
  if(blocked()||dialog.open||cancelDialog.open)return false;
  const today=wall().date, d=day, ticket=revision;
  if(loadedToday!==today){await load();return;}
  const any=(...keys)=>keys.some(k=>changes.has(k));
  const full=any('sync','check')||!periodicOK;
  const own=full||any('bookings','payments');
  const state=full||any('occupancy','clock','rules','closures','operations','bookings');
  const schedule=full||any('availability','clock','rules','closures');
  if(!own&&!state&&!schedule)return;
  const [p,b,o,a]=await Promise.allSettled([
    own?readPayments():null,own?readBookings():null,
    state?liveState():null,schedule?rpc('gym_availability',{p_date:d}):null
  ]);
  if(!alive())return;
  if(blocked()||dialog.open||cancelDialog.open||ticket!==revision||today!==wall().date||d!==day)return false;
  let ok=true;
  if(own){
   payments=p.status==='fulfilled'&&p.value.every(validPayment)?p.value:null;
   bookings=b.status==='fulfilled'&&b.value.every(validBooking)?b.value:null;
   ok=drawMembership(payments?p:{status:'rejected'},bookings?b:{status:'rejected'});
   drawOwn();
  }
  if(state){lastOcc=o;ok=drawOcc(o)&&ok;if(any('closures')&&refreshUnread)void refreshUnread();}
  if(own||state){
   const verifiedAt=timerReadAt;
   timerSnapshot(bookings,lastOcc);
   if(!own){timerReadAt=verifiedAt;drawTimer();}
  }
  if(schedule){schedules.set(d,readSchedule(a));ok=!!schedules.get(d)&&ok;}
  if(own||schedule){
   const focus=document.activeElement, key=['minute','date','duration','cancelId'].find(k=>focus?.dataset[k]!==undefined);
   const restore=key&&root.contains(focus)?focus.dataset[key]:null;
   const before=picked;
   drawControls();
   if(before!==null&&picked===null)message('Odabrani termin više nije dostupan. Odaberi drugi termin.','This slot is no longer available. Choose another slot.','warning');
   if(restore!==null)Array.from(root.querySelectorAll('button')).find(x=>x.dataset[key]===restore)?.focus({preventScroll:true});
  }
  periodicOK=ok;
  updated.textContent=ok?L('Osvježeno: ','Updated: ')+stamp(new Date().toISOString()):L('Dio podataka nije dostupan.','Some data is unavailable.');
  if(!ok)throw Error('GYM_READ_INCOMPLETE');
 };
 window.refreshDomGymMembership=()=>{if(alive()&&!pending.has(owner))return load();};
 await load();
};
})();
