/* V2.3.7: IGK staff dryer operations. Database RPCs enforce authority. */
(()=>{'use strict';
const ids=[1,2,3,4,5],allowed=['free','booked','mine','blocked','past'];
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const dateRE=/^\d{4}-\d{2}-\d{2}$/;
const zagreb=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Zagreb',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function wallISO(day,minute){
 if(!dateRE.test(day)||!Number.isInteger(minute)||minute<0||minute>1440)return null;
 const base=Date.parse(day+'T00:00:00Z')+minute*60000;if(!Number.isFinite(base))return null;
 const target=new Date(base).toISOString().slice(0,16),matches=[];
 for(let offset=-180;offset<=180;offset+=30){const d=new Date(base+offset*60000),p=Object.fromEntries(zagreb.formatToParts(d).map(x=>[x.type,x.value]));if(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`===target)matches.push(d.toISOString());}
 return matches.length===1?matches[0]:null; // Reject ambiguous/nonexistent DST times.
}
function validRows(data){if(!Array.isArray(data)||data.length!==240)return false;const seen=new Set();return data.every(x=>ids.includes(x.machine_number)&&Number.isInteger(x.slot_minute)&&x.slot_minute>=0&&x.slot_minute<=1410&&x.slot_minute%30===0&&allowed.includes(x.status)&&!seen.has(`${x.machine_number}:${x.slot_minute}`)&&seen.add(`${x.machine_number}:${x.slot_minute}`));}
window.createDomDryerStaff=function(api){
 const {L,el,btn,panel,wall,add,dateFmt,stamp,clock,rpc,query,write}=api;
 let day=null,generation=0,busy=false,notice=null,dialog=null,latest=null;
 const tr=(hr,en)=>L(hr,en),isAdmin=api.role==='admin';
 function live(){return document.body.dataset.restoredView==='dryers'&&api.ready()&&api.account()?.residenceId==='igk'&&api.account()?.role===api.role&&['reception','admin'].includes(api.role);}
 function safe(n,s,h){return live()&&n===generation&&s===api.serial()&&h.isConnected;}
 function clamp(){const t=wall().date;return day&&day>=t&&day<=add(t,30)?day:t;}
 function msg(hr,en,kind='info'){notice={hr,en,kind};}
 function close(){if(dialog?.open)dialog.close();dialog=null;}
 function hide(){generation++;close();latest=null;}
 function stateLabel(x){return {free:tr('Slobodno','Free'),booked:tr('Rezervirano','Booked'),mine:tr('Rezervirano','Booked'),blocked:tr('Blokirano','Blocked'),past:tr('Prošlo','Past')}[x]||'—';}
 function reasonLabel(x){return {cleaning:tr('Čišćenje','Cleaning'),maintenance:tr('Održavanje','Maintenance'),fault:tr('Kvar','Fault'),other:tr('Ostalo','Other')}[x]||tr('Zatvaranje','Closure');}
 function repeatLabel(x){return {once:tr('Jednokratno','Once'),daily:tr('Svaki dan','Daily'),weekdays:tr('Radnim danima','Weekdays'),weekly:tr('Jednom tjedno','Weekly')}[x]||'—';}
 function err(e){const m=String(e?.message||'');if(/FAULT_PREVIEW_CHANGED/.test(m))return [tr('Raspored se promijenio. Ništa nije otkazano. Ponovno otvori prijavu kvara i provjeri novi popis.','The schedule changed. Nothing was cancelled. Open the fault report again and review the new list.'),'warning'];if(/OUTAGE_ALREADY_RECORDED/.test(m))return [tr('Kvar je već evidentiran. Provjeri osvježeni raspored.','Outage already recorded. Check the refreshed schedule.'),'warning'];if(/EXISTING_BOOKINGS|CLOSURE_CONFLICTS/.test(m))return [tr('Postoje aktivne ili buduće rezervacije. Promjena nije spremljena; studentski termini ostaju netaknuti.','Active or future bookings exist. Nothing was changed; student bookings are preserved.'),'error'];if(/OVERLAPPING_CLOSURE/.test(m))return [tr('Zatvaranje se preklapa s postojećim.','This closure overlaps an existing closure.'),'error'];if(/ACCESS_DENIED|42501|permission denied/i.test(m))return [tr('Račun nema potrebnu ovlast.','This account lacks permission.'),'error'];if(/INVALID_|DATE_OUT_OF_RANGE|CLOSURE_NOT_ALLOWED|CLOSURE_ALREADY_ENDED|CLOSURE_NOT_FOUND_OR_STALE/.test(m))return [tr('Termin ili zatvaranje više nije valjano. Provjeri osvježeni raspored.','The slot or closure is no longer valid. Check the refreshed schedule.'),'error'];return [tr('Potvrda promjene nije primljena. Provjeri osvježeno stanje prije novog pokušaja.','Change confirmation was not received. Check refreshed data before retrying.'),'warning'];}
 function setNotice(node,text,kind){node.textContent=text;node.dataset.kind=kind;node.hidden=!text;}
 function showNotice(node){if(notice)setNotice(node,notice.en===undefined?notice.hr:tr(notice.hr,notice.en),notice.kind);else setNotice(node,'','info');}
 function select(label,values){const wrap=el('label','da-staff-field'),field=el('select');wrap.append(el('span','',label),field);for(const [v,t] of values){const o=el('option','',t);o.value=String(v);field.append(o);}return {wrap,field};}
 function confirmAction(h,n,s,title,copy,action){if(!safe(n,s,h)||busy)return;close();const d=el('dialog','da-staff-dialog');dialog=d;d.append(el('h3','',title),el('p','',copy));const actions=el('div','da-staff-actions');actions.append(btn('restored-button',tr('Natrag','Back'),()=>close()),btn('da-staff-primary',tr('Potvrdi','Confirm'),()=>{close();if(safe(n,s,h)&&!busy)void action();}));d.append(actions);d.addEventListener('close',()=>{d.remove();if(dialog===d)dialog=null;});h.append(d);d.showModal();}
 async function mutate(host,n,s,name,args,okCheck,success){if(!safe(n,s,host)||busy)return;busy=true;notice=null;const actor=api.account().id;void render(host,false);let r;try{if(!live()||api.serial()!==s||api.account().id!==actor){busy=false;return;}r=await write(name,args);}catch(error){r={error};}busy=false;if(!live()||api.account().id!==actor)return;if(!r?.error&&okCheck(r?.data))msg(...(typeof success==='function'?success(r.data):success),'success');else{const [m,k]=err(r?.error);notice={hr:m,kind:k};}if(latest?.isConnected)await render(latest,true);}
 function validFaultPreview(v){
  if(!v||typeof v.token!=='string'||!/^[0-9a-f]{32}$/.test(v.token)||!Array.isArray(v.future)||!Array.isArray(v.active))return false;
  const all=[...v.future,...v.active];return all.length<=48&&new Set(all).size===all.length&&all.every(x=>Number.isInteger(x)&&x>=0&&x<=1410&&x%30===0);
 }
 function validFaultResult(v){return v?.outage_recorded===true&&[v.cancelled,v.active_preserved,v.notifications].every(x=>Number.isInteger(x)&&x>=0&&x<=48)&&v.cancelled+v.active_preserved<=48&&v.notifications<=v.cancelled+v.active_preserved;}
 async function confirmFault(h,n,s,id,day){
  if(!safe(n,s,h)||busy)return;close();
  const d=el('dialog','da-staff-dialog da-fault-dialog');dialog=d;
  const heading=el('h3','',`${tr('Prijava kvara','Report fault')} · ${tr('Sušilica','Dryer')} ${id}`), body=el('div','da-fault-body');
  heading.id='da-fault-title';d.setAttribute('aria-labelledby',heading.id);
  d.append(heading,el('p','restored-muted',dateFmt(day)),body);
  const actions=el('div','da-staff-actions');actions.append(btn('restored-button',tr('Odustani','Cancel'),()=>close()));d.append(actions);
  d.addEventListener('close',()=>{d.remove();if(dialog===d)dialog=null;});
  body.append(el('p','',tr('Provjeravam stvarne rezervacije…','Checking live bookings…')));body.setAttribute('aria-live','polite');
  h.append(d);d.showModal();
  let r;try{r=await rpc('preview_igk_dryers_fault',{p_machine:id,p_date:day});}catch(error){r={error};}
  if(!safe(n,s,h)||!d.open||dialog!==d)return;
  body.replaceChildren();if(r?.error||!validFaultPreview(r?.data)){
   const [m]=err(r?.error);body.append(el('p','da-staff-error',r?.error?m:tr('Popis rezervacija nije dostupan. Kvar nije evidentiran.','Booking list unavailable. No outage was recorded.')));return;
  }
  const v=r.data;
  body.append(el('p','',tr('Sušilica će biti blokirana za cijeli odabrani dan.','The dryer will be blocked for the selected day.')));
  const section=(title,slots,active)=>{const a=el('section','da-fault-section');a.append(el('strong','',title));const list=el('div','da-fault-slots');for(const m of [...slots].sort((a,b)=>a-b)){const line=el('div','da-fault-slot');line.append(el('span','',`${clock(m)} – ${clock(m+30)}`),el('small','',active?tr('Ostaje evidentiran','Preserved'):tr('Bit će otkazan','Will be cancelled')));list.append(line);}a.append(list);body.append(a);};
  if(v.future.length)section(tr(`Budući termini (${v.future.length})`,`Future slots (${v.future.length})`),v.future,false);
  else body.append(el('p','',tr('Nema budućih rezervacija za otkazivanje.','No future bookings to cancel.')));
  if(v.active.length)section(tr(`Započeti termini (${v.active.length})`,`Started slots (${v.active.length})`),v.active,true);
  if(v.future.length||v.active.length){const warning=el('p','da-fault-warning',tr('Pogođeni studenti dobit će obavijest u aplikaciji. Otkazani termini više se ne računaju u dnevni limit. Započeti termini ostaju evidentirani. Otkazani termini neće se vratiti nakon popravka.','Affected students will receive an in-app notice. Cancelled slots no longer count toward the daily limit. Started slots are preserved. Cancelled slots will not be restored after repair.'));body.append(warning);}
  actions.append(btn('da-staff-primary da-fault-confirm',v.future.length?tr('Potvrdi kvar i otkaži termine','Confirm fault and cancel slots'):tr('Potvrdi kvar','Confirm fault'),()=>{
   if(!safe(n,s,h)||busy||dialog!==d)return;close();void mutate(h,n,s,'confirm_igk_dryers_fault',{p_machine:id,p_date:day,p_expected_token:v.token},validFaultResult,data=>[
    `Kvar evidentiran. Otkazani termini: ${data.cancelled}. Započeti termini sačuvani: ${data.active_preserved}. Obavijesti: ${data.notifications}.`,
    `Fault recorded. Cancelled slots: ${data.cancelled}. Started slots preserved: ${data.active_preserved}. Notices: ${data.notifications}.`]);
  }));
 }
 function validClosures(r){return !r.error&&Array.isArray(r.data)&&r.data.every(x=>uuid(x.closure_id)&&typeof x.activity_code==='string'&&dateRE.test(x.occurrence_date)&&Number.isFinite(Date.parse(x.starts_at))&&Number.isFinite(Date.parse(x.ends_at))&&['once','daily','weekdays','weekly'].includes(x.recurrence));}
 function showClosures(host,r,n,s,root){
  if(!validClosures(r)){host.append(el('p','da-staff-error',tr('Raspored zatvaranja nije dostupan.','Closure schedule unavailable.')));return false;}
  const rows=r.data.filter(x=>x.activity_code==='dryers'&&Date.parse(x.ends_at)>Date.now()).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at));
  if(!rows.length)host.append(el('p','restored-muted',tr('Nema aktivnih ili najavljenih zatvaranja za ovaj datum.','No active or scheduled closures for this date.')));
  for(const x of rows){const a=el('article','restored-item da-staff-closure'),detail=el('div');detail.append(el('strong','',reasonLabel(x.reason)),el('small','',`${stamp(x.starts_at)} – ${stamp(x.ends_at)} · ${repeatLabel(x.recurrence)}`));if(x.note)detail.append(el('small','',x.note));a.append(detail);if(isAdmin){const bar=el('div','da-staff-actions');const finish=(occ)=>confirmAction(root,n,s,tr('Ukloni zatvaranje?','Remove closure?'),occ?tr('Oslobodit će se samo odabrano ponavljanje.','Only the selected occurrence will be released.'):tr('Zaustavit će se ovo zatvaranje i sva njegova buduća ponavljanja.','This closure and all its future occurrences will stop.'),()=>mutate(root,n,s,'end_activity_closure',{p_id:x.closure_id,p_occurrence_date:occ},v=>v===x.closure_id,['Zatvaranje je uklonjeno.','Closure removed.']));if(x.recurrence!=='once')bar.append(btn('restored-button',tr('Preskoči ovaj dan','Skip this occurrence'),()=>finish(x.occurrence_date)));bar.append(btn('restored-button',x.recurrence==='once'?tr('Ukloni zatvaranje','Remove closure'):tr('Zaustavi ponavljanje','Stop recurrence'),()=>finish(null)));a.append(bar);}host.append(a);}
  return true;
 }
 function createForm(p,n,s,host,d){
  const form=el('form','da-staff-form');form.addEventListener('submit',e=>e.preventDefault());
  const now=wall(),min=d===now.date?(Math.floor(now.minute/30)+1)*30:0;
  if(min>=1440){p.append(el('p','restored-muted',tr('Danas više nema budućih početaka. Odaberi sutrašnji datum.','No future starts remain today. Select tomorrow.')));return;}
  const starts=Array.from({length:48},(_,i)=>i*30).filter(v=>v>=min),from=select(tr('Početak','Start'),starts.map(v=>[v,clock(v)])),to=select(tr('Završetak','End'),[]),why=select(tr('Razlog','Reason'),['cleaning','maintenance','fault','other'].map(x=>[x,reasonLabel(x)])),rep=select(tr('Ponavljanje','Repeat'),['once','daily','weekdays','weekly'].map(x=>[x,repeatLabel(x)]));
  function updateEnd(){const old=Number(to.field.value),v=Number(from.field.value);to.field.replaceChildren();for(let i=v+30;i<=1440;i+=30){const o=el('option','',clock(i));o.value=String(i);to.field.append(o);}to.field.value=String(old>v&&old<=1440?old:Math.min(v+60,1440));}from.field.onchange=updateEnd;updateEnd();
  const note=el('label','da-staff-field da-staff-full'),input=el('input');input.maxLength=300;input.placeholder=tr('Neobavezna javna napomena','Optional public note');note.append(el('span','',tr('Napomena','Note')),input);const repeatHint=el('p','restored-muted da-staff-full');rep.field.onchange=()=>{repeatHint.textContent=rep.field.value==='once'?'':tr('Ponavljanje traje dok ga ne zaustaviš.','Recurrence continues until you stop it.');};
  const error=el('p','da-staff-error da-staff-full');error.setAttribute('role','alert');
  const submit=btn('da-staff-primary da-staff-full',tr('Blokiraj termine sušilica','Block dryer slots'),()=>{if(!safe(n,s,host)||busy)return;const start=wallISO(d,Number(from.field.value)),end=wallISO(d,Number(to.field.value));if(!start||!end||Date.parse(start)<=Date.now()||Date.parse(end)<=Date.parse(start)){error.textContent=tr('Odaberi valjano buduće vrijeme. Dvosmisleni termini pri promjeni sata nisu dopušteni.','Choose a valid future time. Ambiguous clock-change times are not allowed.');return;}const args={p_targets:['dryers'],p_reason:why.field.value,p_start:start,p_end:end,p_recurrence:rep.field.value,p_note:input.value.trim()};confirmAction(host,n,s,tr('Potvrdi zatvaranje sušilica','Confirm dryer closure'),`${dateFmt(d)} · ${clock(Number(from.field.value))} – ${clock(Number(to.field.value))} · ${reasonLabel(args.p_reason)} · ${repeatLabel(args.p_recurrence)}. ${tr('Obuhvaća svih pet sušilica. Postojeće rezervacije neće biti otkazane.','Applies to all five dryers. Existing bookings will not be cancelled.')}`,()=>mutate(host,n,s,'create_activity_closure',args,v=>Array.isArray(v)&&v.length===1&&uuid(v[0]),['Zatvaranje sušilica je spremljeno.','Dryer closure saved.']));});
  form.append(from.wrap,to.wrap,why.wrap,rep.wrap,note,repeatHint,error,submit);p.append(form);
 }
 let lastSnapshot='';
 const snapshotFor=d=>Promise.all([rpc('machine_availability',{p_activity:'dryers',p_date:d}),query('machine_outages','machine_number,outage_date',q=>q.eq('activity_code','dryers').eq('outage_date',d).limit(10)),rpc('activity_closure_schedule',{p_from:d,p_through:d})]);
 async function reconcile(h,force){
  const n=generation,seq=api.serial(),d=clamp();
  if(!safe(n,seq,h)||busy||dialog?.open)return;
  const results=await snapshotFor(d);
  if(!safe(n,seq,h)||busy||dialog?.open||d!==clamp()||h.querySelector('input:focus,select:focus'))return;
  if(!force&&d===day&&JSON.stringify(results)===lastSnapshot)return;
  const scroll=window.scrollY,opened=Array.from(h.querySelectorAll('details')).map(x=>[x.open,x.querySelector('.da-staff-slot-list')?.scrollTop||0]);
  const q=h.querySelector('.d-roster input')?.value,filter=h.querySelector('.d-roster select')?.value;
  const renderTask=render(h,true,results);
  h.querySelectorAll('details').forEach((x,i)=>{if(opened[i]?.[0]){x.open=true;const list=x.querySelector('.da-staff-slot-list');if(list)list.scrollTop=opened[i][1];}});
  await renderTask;
  if(!safe(n+1,seq,h))return;
  const search=h.querySelector('.d-roster input'),list=h.querySelector('.d-roster select');
  if(search&&list&&(q||filter)){search.value=q||'';list.value=filter||'';search.oninput();}
  if(window.scrollY<scroll)window.scrollTo(0,scroll);
 }
 async function render(host,fetch=true,snapshot=null){
  if(!live()||!host.isConnected)return;latest=host;const title=document.getElementById('rc-machine-title'),subtitle=document.getElementById('rc-machine-sub');if(title)title.textContent=tr('Sušilice','Dryers');if(subtitle)subtitle.textContent=isAdmin?tr('Administracija · raspored, kvarovi i zatvaranja','Administration · schedule, outages and closures'):tr('Recepcija · dostupnost i kvarovi','Reception · availability and outages');close();const n=++generation,s=api.serial();day=clamp();const d=day;host.replaceChildren();
  const head=panel(host,tr('Raspored sušilica','Dryer schedule'),tr('Prikaz ne potvrđuje fizički rad sušilice.','The schedule does not indicate physical dryer operation.'));
  const tools=el('div','restored-module-tools da-staff-tools'),date=el('input');date.type='date';date.min=wall().date;date.max=add(date.min,30);date.value=d;date.setAttribute('aria-label',tr('Datum rasporeda','Schedule date'));date.disabled=busy;date.onchange=()=>{if(!busy){day=date.value;notice=null;void render(host);}};const refresh=btn('restored-button',tr('Osvježi','Refresh'),()=>{if(!busy){notice=null;void render(host);}});refresh.disabled=busy;tools.append(date,refresh);head.append(tools);
  const status=el('p','da-staff-notice');status.setAttribute('role','status');head.append(status);showNotice(status);const grid=el('div','da-staff-grid');head.append(grid);if(busy||!fetch){grid.append(el('p','restored-muted',tr('Spremanje promjene…','Saving change…')));return;}
  const closurePanel=panel(host,tr('Čišćenje i zatvaranja','Cleaning and closures'),tr('Prikaz za odabrani datum. Zatvaranje obuhvaća svih pet sušilica, ne pojedinu sušilicu.','Selected date. A closure affects all five dryers, not an individual dryer.'));
  const loading=el('p','restored-muted',tr('Učitavanje…','Loading…'));grid.append(loading);
  const [a,o,c]=snapshot||await snapshotFor(d);
  if(!safe(n,s,host))return;lastSnapshot=JSON.stringify([a,o,c]);grid.replaceChildren();const outagesOK=!o.error&&Array.isArray(o.data)&&o.data.every(x=>ids.includes(x.machine_number)&&x.outage_date===d)&&new Set(o.data.map(x=>x.machine_number)).size===o.data.length;
  if(a.error||!validRows(a.data)){grid.append(el('p','da-staff-error',tr('Raspored nije dostupan ili je nepotpun. Izmjene kvarova nisu omogućene.','Schedule unavailable or incomplete. Outage changes disabled.')));}else{
   if(!outagesOK)grid.append(el('p','da-staff-error',tr('Evidencija kvarova nije dostupna. Izmjene su onemogućene.','Outage records unavailable. Changes disabled.')));
   for(const id of ids){const rows=a.data.filter(x=>x.machine_number===id).sort((a,b)=>a.slot_minute-b.slot_minute),out=outagesOK&&o.data.some(x=>x.machine_number===id);const card=el('article','restored-item da-staff-machine');card.append(el('h3','',`${tr('Sušilica','Dryer')} ${id}`),el('p','da-staff-machine-state',out?tr('Kvar / nedostupna cijeli dan','Out of service all day'):outagesOK?tr('Nema evidentiranog kvara','No recorded outage'):tr('Stanje kvara nepoznato','Outage unknown')));
    if(out)card.dataset.outage='true';const counts=el('div','da-staff-counts');for(const k of ['free','booked','blocked','past']){const c=el('div');c.dataset.state=k;c.append(el('strong','',rows.filter(x=>x.status===k||(k==='booked'&&x.status==='mine')).length),el('small','',stateLabel(k)));counts.append(c);}card.append(counts);const track=el('div','da-staff-track');track.setAttribute('aria-hidden','true');for(const x of rows){const cell=el('span');cell.dataset.state=x.status;cell.title=`${clock(x.slot_minute)} · ${stateLabel(x.status)}`;track.append(cell);}card.append(track);const details=el('details');details.append(el('summary','',tr('Pregled termina','View slots')));const list=el('div','da-staff-slot-list');for(const x of rows){const z=el('div');z.dataset.state=x.status;z.append(el('span','',`${clock(x.slot_minute)}–${clock(x.slot_minute+30)}`),el('small','',stateLabel(x.status)));list.append(z);}details.append(list);card.append(details);const action=btn('restored-button da-staff-outage',out?tr('Vrati sušilicu u rad','Restore dryer'):tr('Označi kvar','Mark out of service'),()=>{if(!outagesOK)return;if(!out){void confirmFault(host,n,s,id,d);return;}confirmAction(host,n,s,tr('Vrati sušilicu u raspored?','Restore dryer to schedule?'),`${tr('Sušilica','Dryer')} ${id} · ${dateFmt(d)}. ${tr('Uklanja se samo evidencija kvara; druga zatvaranja ostaju. Otkazani termini neće se vratiti.','Only the outage is removed; other closures remain. Cancelled slots will not be restored.')}`,()=>mutate(host,n,s,'set_machine_outage',{p_activity:'dryers',p_machine:id,p_date:d,p_unavailable:false},v=>v===true,['Evidencija kvara je uklonjena.','Outage removed.']));});action.disabled=!outagesOK;card.append(action);grid.append(card);}
  }
  const list=el('div','restored-list');closurePanel.append(list);const ok=showClosures(list,c,n,s,host);
  if(isAdmin&&ok){const p=panel(host,tr('Novo zatvaranje sušilica','New dryer closure'),tr('Odaberi vremenski raspon za svih pet sušilica. Baza odbija zatvaranje koje bi zahvatilo postojeće aktivne ili buduće rezervacije.','Select a time range for all five dryers. The database rejects closures conflicting with active or future bookings.'));createForm(p,n,s,host,d);}
  if(!isAdmin){
   const jump=el('a','d-btn',tr('Raspored zatvaranja','Closure schedule'));jump.href='recepcija-zatvaranja.html';closurePanel.append(jump);
   await api.slots(host,d,()=>safe(n,s,host));
  }
 }
 return {render,hide,reconcile,locked:()=>busy||!!dialog?.open};
};
window.DomDryerStaffTest=Object.freeze({wallISO,validRows});
})();
