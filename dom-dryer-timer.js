/* V2.3.5: countdown derived from authenticated IGK dryer reservation timestamps.
   No appliance telemetry, local booking storage or background notification promises. */
(()=>{'use strict';
const SLOT=30*60*1000,DAY=24*60*60*1000,POLL=60*1000;
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const pad=n=>String(n).padStart(2,'0');
function countdown(ms){const s=Math.max(0,Math.ceil(ms/1000));return `${pad(Math.floor(s/3600))}:${pad(Math.floor(s/60)%60)}:${pad(s%60)}`;}
function groups(rows,id){
 if(!Array.isArray(rows)||rows.length>90)throw Error('INVALID_TIMER_ROWS');
 const seen=new Set(),a=[];
 for(const row of rows){const t=Date.parse(row.starts_at),m=row.machine_number;
  if(!uuid(row.id)||seen.has(row.id)||row.activity_code!=='dryers'||row.residence_id!=='igk'||row.student_id!==id||row.cancelled_at!==null||!Number.isInteger(m)||m<1||m>5||!Number.isFinite(t))throw Error('INVALID_TIMER_ROW');
  seen.add(row.id);a.push({machine:m,start:t,end:t+SLOT});
 }
 a.sort((x,y)=>x.machine-y.machine||x.start-y.start);const result=[];
 for(const item of a){const last=result.at(-1);if(last&&last.machine===item.machine){if(item.start<last.end)throw Error('OVERLAPPING_TIMER_ROWS');if(item.start===last.end){last.end=item.end;continue;}}result.push({...item});}
 return result.sort((x,y)=>x.start-y.start||x.machine-y.machine);
}
window.createDomDryerTimer=function(api,openBookings){
 const {$,L,el,btn,query,wall,add}=api,h=$('dorm-active-dryers');
 let running=false,interval=null,version=0,session=null,bookings=[],failed=false,pending=false,lastRead=0,base=null,key='',cards=[];
 const live=()=>api.ready()&&api.account()?.role==='student'&&api.account()?.residenceId==='igk'&&document.body.dataset.restoredView==='dryers'&&document.body.dataset.site==='igk'&&document.body.dataset.role==='student';
 const safe=(n,s,id)=>running&&live()&&n===version&&s===api.serial()&&id===api.account()?.id;
 const format=(t,opts)=>new Intl.DateTimeFormat(L('hr-HR','en-GB'),{timeZone:'Europe/Zagreb',...opts}).format(new Date(t));
 const time=t=>format(t,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const date=t=>format(t,{day:'numeric',month:'numeric',year:'numeric'});
 const range=g=>date(g.start)===date(g.end)?`${date(g.start)} · ${time(g.start)} – ${time(g.end)}`:`${date(g.start)} ${time(g.start)} – ${date(g.end)} ${time(g.end)}`;
 function clear(){h.hidden=true;h.replaceChildren();cards=[];key='';}
 function errorCard(){if(key==='error')return;h.hidden=false;h.replaceChildren();cards=[];key='error';const card=el('article','dorm-live-card dryer-timer-error');card.append(el('strong','',L('Nije moguće provjeriti vrijeme sušenja','Unable to verify drying time')),el('small','restored-muted',L('Raspored nije potvrđen. Provjerit ćemo ponovno automatski.','The schedule could not be verified. We will retry automatically.')),btn('secondary',L('Osvježi','Refresh'),()=>{void refresh();}));h.append(card);}
 function makeCard(g,active){
  const card=el('article','dorm-live-card dryer-timer-card');card.dataset.module='dryers';card.dataset.phase=active?'active':'upcoming';
  const top=el('div','dorm-live-top'),art=el('span','dorm-live-art');art.append($('washer-icon').content.cloneNode(true));const copy=el('div','dorm-live-copy');copy.append(el('strong','dorm-live-machine',L('Sušilica ','Dryer ')+g.machine),el('span','dorm-live-range',range(g)));const state=el('span','dorm-live-state');state.append(el('i','dorm-live-dot'),el('span','',active?L('Termin u tijeku','Slot in progress'):L('Rezervirano','Booked')));top.append(art,copy,state);
  const details=el('div','dorm-live-details'),left=el('div','dorm-live-time-copy'),right=el('div','dorm-live-end');const count=el('strong','dorm-live-countdown','');count.setAttribute('role','timer');count.setAttribute('aria-live','off');left.append(el('span','dorm-live-caption',active?L('Preostalo do kraja termina','Time left in slot'):L('Početak za','Starts in')),count);right.append(el('span','dorm-live-caption',active?L('Završetak','Ends at'):L('Početak','Starts at')),el('strong','',time(active?g.end:g.start)));details.append(left,right);
  const progress=el('div','dorm-live-progress'),fill=el('span','dorm-live-fill');progress.append(fill);progress.hidden=!active;progress.setAttribute('role','progressbar');progress.setAttribute('aria-label',L('Iskorišteno vrijeme rezervacije','Elapsed reserved time'));progress.setAttribute('aria-valuemin','0');progress.setAttribute('aria-valuemax','100');
  const footer=el('div','dorm-live-footer');footer.append(el('small','',L(`${Math.round((g.end-g.start)/60000)} min rezervirano · odbrojavanje prema rasporedu, ne senzoru sušilice.`,`${Math.round((g.end-g.start)/60000)} min booked · countdown follows the schedule, not the machine sensor.`)),btn('dorm-action secondary',L('Moje rezervacije','My bookings'),openBookings));
  card.append(top,details,progress,footer);return {g,active,card,count,progress,fill};
 }
 function draw(){
  if(!running||!live()||session!==api.serial()){clear();return;}
  if(failed){errorCard();return;}
  const now=Date.now(),active=bookings.filter(g=>g.start<=now&&now<g.end),next=bookings.find(g=>g.start>now&&g.start-now<=DAY);const chosen=active.length?active:next?[next]:[];
  if(!chosen.length){if(key||!h.hidden)clear();return;}
  const activeMode=active.length>0,newKey=L('hr','en')+'|'+activeMode+'|'+chosen.map(g=>`${g.machine}:${g.start}:${g.end}`).join(',');
  if(key!==newKey){key=newKey;h.replaceChildren();h.hidden=false;const grid=el('div','dorm-live-grid');cards=chosen.map(g=>makeCard(g,activeMode));h.append(el('h2','dorm-live-title',activeMode?L('Aktivno sušenje','Active drying'):L('Sljedeći termin sušenja','Next drying slot')),grid);grid.append(...cards.map(c=>c.card));}
  for(const c of cards){c.count.textContent=countdown((c.active?c.g.end:c.g.start)-now);if(c.active){const p=Math.max(0,Math.min(100,100*(now-c.g.start)/(c.g.end-c.g.start)));c.fill.style.width=p+'%';c.progress.setAttribute('aria-valuenow',String(Math.floor(p)));}}
 }
 async function refresh(){
  if(!running||!live())return;const n=++version,s=api.serial(),id=api.account().id,d=wall().date;pending=true;lastRead=Date.now();base=d;
  let r;try{r=await query('machine_reservations','id,student_id,residence_id,activity_code,machine_number,starts_at,cancelled_at',q=>q.eq('student_id',id).eq('activity_code','dryers').is('cancelled_at',null).gte('booking_date',add(d,-1)).lte('booking_date',add(d,1)).order('starts_at').order('id').limit(100));}catch(error){r={error};}
  if(!safe(n,s,id))return;pending=false;
  try{if(r?.error)throw r.error;bookings=groups(r?.data,id);failed=false;}catch{bookings=[];failed=true;}
  draw();
 }
 function tick(){if(!running||!live()||session!==api.serial()){stop();return;}draw();if(!pending&&(wall().date!==base||Date.now()-lastRead>=POLL||Date.now()<lastRead))void refresh();}
 function stop(){running=false;version++;session=null;pending=false;bookings=[];failed=false;if(interval!==null){clearInterval(interval);interval=null;}clear();}
 function start(){stop();if(!live())return;running=true;session=api.serial();void refresh();interval=setInterval(tick,1000);}
 return {start,stop,refresh};
};
})();
