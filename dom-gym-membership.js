/* V2.4.2: authenticated, read-only IGK membership and payment entitlement.
 * No local demo stores and no payment or booking writes. Server RPCs remain authoritative.
 */
(()=>{'use strict';
window.renderDomGymMembership=async function(host,api){
 const {L,el,btn,wall,add,dateFmt,clock,stamp,rpc,query,account,serial,ready}=api;
 const owner=account()?.id,session=serial();
 if(!owner)return;
 const root=el('div','gym-layout da-gym-live');
 const alive=()=>ready()&&session===serial()&&account()?.id===owner&&host.contains(root);
 const panel=(title,wide=false,cls='')=>{const p=el('section','dc-panel gym-panel '+cls+(wide?' gym-wide':''));p.append(el('h2','',title));root.append(p);return p;};
 const membership=panel(L('Moja članarina','My membership'),false,'gym-membership-panel');
 const art=el('div','gym-membership-art');art.setAttribute('aria-hidden','true');
 const ico=document.querySelector('.gym-brand .dc-icon svg');if(ico)art.append(ico.cloneNode(true));
 const artName=el('div','gym-membership-art-name');artName.append(el('strong','',L('Članstvo u teretani','Gym membership')),el('small','',L('Studentsko naselje IGK','IGK student residence')));art.append(artName,el('span','gym-membership-art-mark','DOM APP'));membership.append(art);
 const details=el('div','gym-membership-details');details.id='gym-membership-details';details.setAttribute('aria-live','polite');membership.append(details);
 const single=el('div','da-gym-single');single.id='gym-single-status';single.setAttribute('aria-live','polite');membership.append(single);
 const occupancy=panel(L('Trenutna popunjenost','Current occupancy'));
 const occ=el('div','da-gym-occ');occ.id='gym-live-occupancy';occ.setAttribute('aria-live','polite');occupancy.append(occ);
 occupancy.append(el('p','gym-muted',L('Stvarna popunjenost prema evidentiranim ulascima i izlascima na recepciji, ne prema rezervacijama.','Actual occupancy based on reception check-ins and check-outs, not reservations.')));
 const price=el('div','da-gym-prices');
 const priceLine=(name,value)=>{const a=el('div','gym-membership-line');a.append(el('span','',name),el('strong','',value));return a;};
 price.append(priceLine(L('Mjesečno','Monthly'),'20,00 €'),priceLine(L('Jednokratno · 120 min','Single visit · 120 min'),'5,00 €'),el('p','gym-muted',L('Uplata na recepciji gotovinom ili karticom.','Pay at reception by cash or card.')));occupancy.append(price);
 const schedule=panel(L('Dostupnost termina danas','Today’s availability'),true);
 const scheduleTitle=el('p','gym-muted');schedule.append(scheduleTitle);
 const slots=el('div','da-gym-schedule');slots.id='gym-readonly-slots';schedule.append(slots);
 const note=el('p','gym-muted',L('Prikaz rezerviranih i slobodnih mjesta po 30-minutnim intervalima. Rezerviranje kroz aplikaciju bit će dostupno u sljedećoj fazi.','Reserved and free places in 30-minute intervals. Booking in the app will be enabled in the next phase.'));schedule.append(note);
 const tools=el('div','gym-actions da-gym-refresh');const updated=el('span','gym-muted');updated.id='gym-last-refresh';updated.setAttribute('role','status');
 const refresh=btn('dc-btn',L('Osvježi podatke','Refresh data'),()=>{void load();});refresh.id='gym-refresh';tools.append(refresh,updated);schedule.append(tools);
 const rules=panel(L('Pravila korištenja','Gym rules'),true);
 rules.append(el('p','gym-muted',L('06:00 – 24:00 · najviše 6 osoba · trening 60 ili 90 min (najviše 90 min dnevno) · rezervacije do 2 dana unaprijed. Jednokratni trening traje 120 min. Čišćenje utorkom 07:00 – 08:00. Za ulazak je potrebna domska iskaznica.','06:00 – 24:00 · up to 6 people · 60 or 90 min workouts (max 90 min daily) · book up to 2 days ahead. A single visit lasts 120 min. Cleaning Tuesday 07:00 – 08:00. Residence card required at check-in.')));
 host.append(root);
 let loading=false;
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
  if(!x||!Number.isInteger(x.capacity)||x.capacity<1||x.capacity>100||!Number.isInteger(x.active_count)||x.active_count<0||!Number.isInteger(x.free_count)||x.free_count<0||typeof x.is_open!=='boolean'){occ.replaceChildren(el('p','gym-muted',unavailable()));return false;}
  const bar=el('div','gym-capacity');bar.setAttribute('aria-hidden','true');bar.style.gridTemplateColumns=`repeat(${Math.min(x.capacity,12)},minmax(0,1fr))`;
  for(let i=0;i<x.capacity;i++){const a=el('span');a.dataset.used=String(i<x.active_count);bar.append(a);}
  occ.replaceChildren(el('div','gym-big',`${x.active_count} / ${x.capacity}`),bar,el('p',x.is_open?(x.free_count>0?'gym-good':'gym-warn'):'gym-muted',x.is_open?L(`${x.free_count} slobodnih mjesta`,`${x.free_count} free places`):L('Trenutno zatvoreno / ulazak nije moguć','Currently closed / check-in unavailable')));
  return true;
 }
 function drawSchedule(result,d){
  const rows=result.status==='fulfilled'&&!result.value.error?result.value.data:null;
  if(!Array.isArray(rows)||rows.length!==36||new Set(rows.map(x=>x.slot_minute)).size!==36||rows.some(x=>!Number.isInteger(x.slot_minute)||x.slot_minute<360||x.slot_minute>1410||x.slot_minute%30||!['closed','past','full','free'].includes(x.status)||!Number.isInteger(x.available)||!Number.isInteger(x.capacity)||x.available<0||x.available>x.capacity||x.capacity<1)){slots.replaceChildren(el('p','gym-muted',unavailable()));return false;}
  slots.replaceChildren();for(const x of rows.slice().sort((a,b)=>a.slot_minute-b.slot_minute)){const c=el('div','da-gym-slot');c.dataset.state=x.status;c.append(el('strong','',clock(x.slot_minute)),el('small','',x.status==='closed'?L('Zatvoreno','Closed'):x.status==='past'?L('Prošlo','Past'):x.status==='full'?L('Popunjeno','Full'):`${x.available}/${x.capacity} ${L('slobodno','free')}`));slots.append(c);}return true;
 }
 async function load(){
  if(loading||!alive())return;loading=true;refresh.disabled=true;const d=wall().date;
  scheduleTitle.textContent=dateFmt(d,{dateStyle:'full'});
  for(const node of [details,single,occ,slots])node.replaceChildren(el('p','gym-muted',loadingText()));updated.textContent=loadingText();
  try{
   const results=await Promise.allSettled([
    all('gym_payments','id,residence_id,student_id,kind,amount_cents,paid_at,valid_from,valid_until',q=>q),
    all('gym_bookings','id,residence_id,student_id,payment_id,status',q=>q.eq('kind','single').in('status',['booked','active','done'])),
    rpc('gym_occupancy'),rpc('gym_availability',{p_date:d})
   ]);
   if(!alive())return;
   if(d!==wall().date){loading=false;refresh.disabled=false;return load();}
   const m=drawMembership(results[0],results[1]),o=drawOcc(results[2]),s=drawSchedule(results[3],d);
   updated.textContent=m&&o&&s?L('Osvježeno: ','Updated: ')+stamp(new Date().toISOString()):L('Dio podataka nije dostupan.','Some data is unavailable.');
  }catch{if(alive()){for(const node of [details,single,occ,slots])node.replaceChildren(el('p','gym-muted',unavailable()));updated.textContent=unavailable();}}
  finally{if(alive()){loading=false;refresh.disabled=false;}}
 }
 await load();
};
})();
