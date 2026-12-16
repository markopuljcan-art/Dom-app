/* V2.4.8.11 - IGK read-only financial and attendance analytics. */
(()=>{'use strict';
const uid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const dayOK=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const tsOK=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const tz='Europe/Zagreb',fmt=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function parts(x){return Object.fromEntries(fmt.formatToParts(new Date(x)).map(p=>[p.type,p.value]));}
function localDay(x){const p=parts(x);return `${p.year}-${p.month}-${p.day}`;}
function wallISO(day,minute){if(!dayOK(day)||!Number.isInteger(minute)||minute<0||minute>1440)return null;const t=Date.parse(day+'T00:00:00Z')+minute*60000,target=new Date(t).toISOString().slice(0,16),hits=[];for(let off=-180;off<=180;off+=30){const d=new Date(t+off*60000),p=parts(d);if(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`===target)hits.push(d.toISOString());}return hits.length===1?hits[0]:null;}
const ok=r=>r&&!r.error&&Array.isArray(r.data);
const norm=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d');
window.createDomGymAdmin=function(api){
 const {L,el,btn,panel,wall,add,dateFmt,stamp,clock,query,rpc}=api;
 let refreshReport=null,operationFilter='all',gen=0,from='',through='',closureDay='',memberSearch='',memberFilter='all';
 const number=x=>new Intl.NumberFormat(L('hr-HR','en-IE'),{maximumFractionDigits:1}).format(x);
 const dayCount=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000)+1;
 const dayRange=(a,b)=>Array.from({length:dayCount(a,b)},(_,i)=>add(a,i));
 const monthStart=(d,offset=0)=>{const x=new Date(d.slice(0,7)+'-01T12:00:00Z');x.setUTCMonth(x.getUTCMonth()+offset);return x.toISOString().slice(0,10);};
 const monthLabel=d=>dateFmt(d,{month:'short',year:'2-digit'});
 const inRange=(d,a,b)=>d>=a&&d<=b;
 const metric=(v,unit='')=>v===null?'—':number(v)+unit;
 const avg=(total,count)=>count>0?total/count:null;
 const delta=(current,previous,display)=>previous===0?(current===0?display(0):L('Bez osnovice','No baseline')):(current>previous?'+':'')+number((current-previous)/previous*100)+' %';
 const live=()=>api.ready()&&api.account()?.role==='admin'&&api.account()?.residenceId==='igk';
 const valid=(n,s,h)=>live()&&n===gen&&s===api.serial()&&h.isConnected;
 const money=c=>new Intl.NumberFormat(L('hr-HR','en-IE'),{style:'currency',currency:'EUR'}).format(c/100);
 const kind=k=>k==='month'?L('Članarina','Membership'):L('Jednokratno','Single session');
 const method=m=>m==='cash'?L('Gotovina','Cash'):L('Kartica','Card');
 const reason=r=>L(...({cleaning:['Čišćenje','Cleaning'],maintenance:['Održavanje','Maintenance'],fault:['Kvar','Fault'],other:['Ostalo','Other']}[r]||['Zatvaranje','Closure']));
 const repeat=r=>L(...({once:['Jednokratno','Once'],daily:['Svakodnevno','Daily'],weekdays:['Radnim danima','Weekdays'],weekly:['Tjedno','Weekly']}[r]||['Nepoznato','Unknown']));
 const actionName=a=>L(...({payment_recorded:['Uplata evidentirana','Payment recorded'],reservation_created:['Rezervacija kreirana','Booking created'],reservation_cancelled:['Rezervacija otkazana','Booking cancelled'],reservation_missed:['Nedolazak','No-show'],visit_started:['Ulazak','Check-in'],visit_ended:['Izlazak','Check-out'],gym_access_card_issued:['Kartica izdana','Access card issued'],gym_access_card_returned:['Kartica vraćena','Access card returned'],gym_access_card_missing:['Kartica nije vraćena','Access card missing'],gym_access_card_reconciled:['Kartica razdužena','Access card reconciled'],activity_closed:['Zatvaranje','Closure created'],closure_stopped:['Zatvaranje ukinuto','Closure ended'],closure_occurrence_skipped:['Termin zatvaranja preskočen','Closure occurrence skipped']}[a]||[a,a]));
 const say=(h,hr,en,cls='restored-muted')=>h.append(el('p',cls,L(hr,en)));
 const bad=h=>say(h,'Podaci nisu dostupni ili potpuni (najviše 10.000 zapisa po upitu). Osvježi prikaz.','Data unavailable or incomplete (up to 10,000 rows per query). Refresh the view.','ga-error');
 const label=(title,f)=>{const a=el('label','dc-field');f.setAttribute('aria-label',title);a.append(el('span','',title),f);return a;};
 function input(type,value){const f=el('input');f.type=type;f.value=value;return f;}
 function select(options,value){const f=el('select');for(const [v,t] of options){const o=el('option','',t);o.value=v;f.append(o);}f.value=value;return f;}
 function kpi(h,title,value,sub=''){const a=el('div','ga-kpi');a.append(el('small','',title),el('strong','',value));if(sub)a.append(el('p','',sub));h.append(a);}
 function row(h,title,sub,value=''){const a=el('div','ga-row'),b=el('div');b.append(el('strong','',title));if(sub)b.append(el('small','',sub));a.append(b);if(value!=='')a.append(el('span','ga-value',value));h.append(a);return a;}
 function table(h,headers,rows){if(!rows.length){say(h,'Nema zapisa.','No records.');return;}const wrap=el('div','ga-table-wrap'),t=el('table'),head=el('thead'),r=el('tr');for(const s of headers){const th=el('th','',s);th.scope='col';r.append(th);}head.append(r);t.append(head);const body=el('tbody');for(const cells of rows){const tr=el('tr');for(const c of cells)tr.append(el('td','',c));body.append(tr);}t.append(body);wrap.append(t);h.append(wrap);}
 function bars(h,values){const max=Math.max(1,...values.map(x=>x[1]));for(const [label,value,display] of values){const r=el('div','ga-bar'),track=el('div','ga-track'),fill=el('div','ga-fill');fill.style.width=`${100*value/max}%`;track.append(fill);r.append(el('span','',label),track,el('strong','',display??value));h.append(r);}}
 function hide(){++gen;refreshReport=null;}
 // Do not display a partial aggregate as a total. Stable ID pagination, bounded to 10,000 rows.
 async function all(table,cols,filter){const data=[];for(let i=0;i<=50;i++){if(!live())return{error:true};const r=await query(table,cols,q=>filter(q).order('id').range(i*200,i*200+199));if(!ok(r)||r.data.length>200)return{error:true};data.push(...r.data);if(data.length>10000)return{error:true};if(r.data.length<200)return new Set(data.map(x=>x.id)).size===data.length?{data}:{error:true};}return{error:true};}
 async function render(h){if(!live()||!h.isConnected)return;refreshReport=null;const n=++gen,s=api.serial(),safe=()=>valid(n,s,h),today=wall().date;h.replaceChildren();h.classList.add('ga-root');if(!dayOK(from)||!dayOK(through)||from>through||through>today||from<add(through,-365)){from=today.slice(0,8)+'01';through=today;}if(!dayOK(closureDay)||closureDay<today||closureDay>add(today,366))closureDay=today;
 const title=document.querySelector('.gym-title'),sub=document.querySelector('.gym-subtitle');if(title)title.textContent=L('Teretana','Gym');if(sub)sub.textContent=L('IGK · Administracija','IGK · Administration');
 const top=panel(h,L('Teretana – poslovni pregled','Gym – business overview'),L('IGK · Nadzor prihoda i korištenja teretane','IGK · Payment and usage oversight'));
 const tools=el('div','dc-actions ga-tools'),refresh=btn('dc-btn',L('Osvježi podatke','Refresh records'),()=>{void render(h);});tools.append(refresh,el('small','restored-muted',L('Samo pregled · Operativne radnje obavlja recepcija','Read only · Reception handles operations')));top.append(tools);
 const warning=el('div','ga-notice');warning.append(el('strong','',L('Testno okruženje','Test environment')),el('p','',L('Evidentirani iznosi mogu uključivati testne uplate; nisu potvrda stvarne naplate. Troškovi i dobit nisu dostupni i ne procjenjuju se.','Recorded amounts may include test payments; they do not confirm actual settlement. Costs and profit are unavailable and are not estimated.')));top.append(warning);
 const summary=el('div','ga-grid ga-summary'),hero=el('div','ga-grid ga-fin-grid'),period=panel(h,L('Razdoblje izvještaja','Reporting period'),L('Do 366 kalendarskih dana, uključujući današnji nepotpuni dan. Vremenska zona Europe/Zagreb.','Up to 366 calendar days, including the current partial day. Europe/Zagreb time zone.'));top.append(el('h3','',L(`Financije · ${dateFmt(from)} – ${dateFmt(through)}`,`Payments · ${dateFmt(from)} – ${dateFmt(through)}`)),hero);
 const dates=el('div','ga-form'),f=input('date',from),t=input('date',through);f.max=today;t.max=today;const formError=el('p','ga-error');dates.append(label(L('Od datuma','From date'),f),label(L('Do datuma','Through date'),t));const apply=btn('dc-btn primary ga-primary',L('Prikaži razdoblje','Apply period'),()=>{if(!dayOK(f.value)||!dayOK(t.value)||f.value>t.value||t.value>wall().date||f.value<add(t.value,-365)){formError.textContent=L('Odaberi najviše 366 dana, bez budućih datuma.','Choose up to 366 days, without future dates.');return;}from=f.value;through=t.value;void render(h);});const presets=el('div','dc-actions ga-presets');for(const [hr,en,a,b] of [['Ovaj tjedan','This week',add(today,-((new Date(today+'T12:00:00Z').getUTCDay()+6)%7)),today],['Ovaj mjesec','This month',monthStart(today),today],['Prošli mjesec','Last month',monthStart(today,-1),add(monthStart(today),-1)],['Ova godina','This year',today.slice(0,4)+'-01-01',today],['Prošla godina','Last year',String(Number(today.slice(0,4))-1)+'-01-01',String(Number(today.slice(0,4))-1)+'-12-31'],['Zadnjih 30 dana','Last 30 days',add(today,-29),today]]){const btt=btn('dc-btn',L(hr,en),()=>{from=a;through=b;void render(h);});if(from===a&&through===b){btt.classList.add('ga-selected');btt.setAttribute('aria-pressed','true');}else btt.setAttribute('aria-pressed','false');presets.append(btt);}presets.append(apply);period.append(dates,presets,formError);
 const days=dayCount(from,through),prevFrom=add(from,-days),prevThrough=add(from,-1),auditFrom=from<add(through,-30)?add(through,-30):from;
 period.append(el('p','ga-period-meta',L(`${dateFmt(from)} – ${dateFmt(through)} · ${days} kalendarskih dana`,` ${dateFmt(from)} – ${dateFmt(through)} · ${days} calendar days`)),el('p','restored-muted',L(`Usporedno razdoblje jednake duljine: ${dateFmt(prevFrom)} – ${dateFmt(prevThrough)}`, `Comparison with the preceding equal-length period: ${dateFmt(prevFrom)} – ${dateFmt(prevThrough)}.`)));
 const finances=panel(h,L('Prihodi i financijski pokazatelji','Recorded revenue and financial indicators')),visits=panel(h,L('Posjećenost i treninzi','Attendance and workouts')),livePanel=panel(h,L('Trenutno stanje teretane','Current gym status'),L('Stanje na današnji dan, neovisno o razdoblju izvještaja.','Current status, independent of the reporting period.')),members=panel(h,L('Članarine studenata','Student memberships'),L('Stanje na današnji dan, neovisno o razdoblju izvještaja.','Current status, independent of the reporting period.')),closures=panel(h,L('Čišćenje i zatvaranja','Cleaning and closures')),operations=panel(h,L('Operativni dnevnik recepcije','Reception operations log'),L('Samo pregled, prema datumu unosa.','Read only, by entry date.')),audit=panel(h,L('Evidencija rada djelatnika','Staff activity'),L(`Samo modul teretane, ${dateFmt(auditFrom)} – ${dateFmt(through)} (najviše posljednjih 31 dan odabranog razdoblja).`,`Gym module only, ${dateFmt(auditFrom)} – ${dateFmt(through)} (up to the last 31 days of the selected period).`));
 const nav=el('nav','ga-nav');nav.setAttribute('aria-label',L('Odjeljci teretane','Gym sections'));for(const [p,id,hr,en] of [[period,'ga-period','Razdoblje','Period'],[finances,'ga-finances','Financije','Payments'],[visits,'ga-visits','Posjećenost','Attendance'],[livePanel,'ga-live','Trenutno stanje','Current status'],[members,'ga-members','Članarine','Memberships'],[closures,'ga-closures','Zatvaranja','Closures'],[operations,'ga-operations','Dnevnik recepcije','Operations log'],[audit,'ga-audit','Evidencija','Activity log']]){p.id=id;const a=el('a','dc-btn',L(hr,en));a.href='#'+id;nav.append(a);}top.append(nav);
 livePanel.append(summary);const bodies=[summary,finances,visits,members,closures,operations,audit].map((p,i)=>{const b=i===0?p:el('div','ga-body');if(i)p.append(b);say(b,'Učitavanje…','Loading…');return b;});say(hero,'Učitavanje…','Loading…');
 const [sum,fin,vis,mem,cl,op,au]=bodies;
 const reads={
  people:()=>all('profiles','id,first_name,last_name,active',q=>q.eq('role','student')),
  payments:()=>all('gym_payments','id,student_id,kind,method,amount_cents,paid_at,valid_from,valid_until',q=>q),
  bookings:()=>all('gym_bookings','id,student_id,kind,booking_date,slot_minute,duration_minutes,status,started_at,ended_at,overtime_minutes,ends_at',q=>q.lte('booking_date',through).or(`booking_date.gte.${prevFrom},ended_at.gt.${wallISO(prevFrom,0)},status.eq.active`)),
  occ:()=>rpc('gym_occupancy'),
  key:()=>query('gym_access_card','card_held,missing_owner',q=>q.limit(2)),
  config:()=>query('residence_activities','mode,rules,closure_allowed',q=>q.eq('activity_code','gym').limit(2)),
  closureRules:()=>all('activity_closures','id,reason,note,starts_at,ends_at,recurrence,stopped_at,skipped_dates',q=>q.eq('activity_code','gym').is('stopped_at',null)),
  schedule:()=>rpc('activity_closure_schedule',{p_from:closureDay,p_through:add(closureDay,30)}),
  active:()=>all('gym_bookings','id,student_id,ends_at,started_at,status',q=>q.eq('status','active')),
  location:()=>rpc('get_igk_gym_card_location'),
  ops:()=>all('gym_operations_log','id,event_type,note,card_location,card_student_id,recorded_by,recorded_at',q=>q.gte('recorded_at',wallISO(from,0)).lt('recorded_at',wallISO(add(through,1),0))),
  staff:()=>all('profiles','id,first_name,last_name',q=>q.eq('role','reception'))
 };
 const needs={
  payments:['payments'],bookings:['bookings','active','occ','key','location'],
  operations:['location','ops','key'],key:['key','location','active','occ'],
  custody:['location','key'],closures:['closureRules','schedule','occ'],
  rules:['config','schedule','closureRules','occ'],clock:['occ','active']
 };
 const data={};let rosterAt=0, auditDepth=1,auditVersion=0, reading=false;
 function remember(panel){
  const open=Array.from(panel.querySelectorAll('details'),node=>node.open);
  const scroll=Array.from(panel.querySelectorAll('.ga-table-wrap'),node=>[node.scrollLeft,node.scrollTop]);
  const focus=Array.from(panel.querySelectorAll('input,select')).indexOf(document.activeElement);
  const selection=focus>=0&&document.activeElement.type==='search'?
    [document.activeElement.selectionStart,document.activeElement.selectionEnd]:null;
  return ()=>{
   panel.querySelectorAll('details').forEach((node,i)=>node.open=!!open[i]);
   panel.querySelectorAll('.ga-table-wrap').forEach((node,i)=>{if(scroll[i])node.scrollTo(...scroll[i]);});
   const field=panel.querySelectorAll('input,select')[focus];
   if(field){field.focus({preventScroll:true});if(selection)field.setSelectionRange(...selection);}
  };
 }
 async function sync(changes){
  if(!safe()||reading)return false;
  if(today!==wall().date){
   if(through===today){through=wall().date;if(from===monthStart(today))from=monthStart(through);}
   await render(h);return;
  }
  reading=true;
  try{
   const first=!Object.keys(data).length;
   const full=first||changes.has('sync')||changes.has('check');
   const keys=new Set(full?Object.keys(reads):[...changes].flatMap(k=>needs[k]||[]));
   if(!first&&rosterAt>Date.now()&&ok(data.people)&&ok(data.staff)){keys.delete('people');keys.delete('staff');}
   const changed=new Set();
   const results=await Promise.all([...keys].map(async k=>[k,await reads[k]()]));
   if(!safe())return;
   for(const [key,value] of results){
    if(first||JSON.stringify(data[key])!==JSON.stringify(value))changed.add(key);
    data[key]=value;
   }
   if(keys.has('people'))rosterAt=Date.now()+240000;
   const touched=(...keys)=>keys.some(k=>changed.has(k));
   const finance=touched('payments','people'), attendance=touched('bookings','active','people','config')||changes.has('clock')||full;
   const now=touched('payments','people','occ','key','location');
   const closing=touched('closureRules','schedule','config')||changes.has('clock');
   const journal=touched('ops','staff','people');
   const targets=[...(finance?[hero,fin,mem]:[]),...(attendance?[vis]:[]),...(now?[sum]:[]),...(closing?[cl]:[]),...(journal?[op]:[])];
   const restore=targets.map(remember);
   for(const target of targets)target.replaceChildren();
   const {people,payments,bookings,occ,key,config,closureRules,schedule,active,location,ops,staff}=data;
   tools.lastChild.textContent=L('Samo pregled · Zadnja provjera ','Read only · Last check ')+stamp(new Date().toISOString());
 const peopleOK=ok(people)&&people.data.every(p=>uid(p.id)&&typeof p.active==='boolean'),P=peopleOK?people.data:[],personIndex=new Map(P.map(x=>[x.id,x])),person=id=>{const p=personIndex.get(id);return p?[p.first_name,p.last_name].filter(Boolean).join(' ')||L('Student','Student'):L('Profil nije dostupan','Profile unavailable');};
 const paymentOK=ok(payments)&&payments.data.every(p=>uid(p.id)&&uid(p.student_id)&&['month','single'].includes(p.kind)&&['cash','card'].includes(p.method)&&Number.isSafeInteger(p.amount_cents)&&p.amount_cents>0&&tsOK(p.paid_at)&&dayOK(p.valid_from)&&(p.kind==='month'?dayOK(p.valid_until)&&p.valid_until>p.valid_from:p.valid_until===null));const pay=paymentOK?payments.data:[];
 const monthly=new Map(),paid=new Set();
 for(const x of pay)if(x.kind==='month'){
  if(!monthly.has(x.student_id))monthly.set(x.student_id,[]);
  monthly.get(x.student_id).push(x);
  if(x.valid_from<=today&&today<x.valid_until)paid.add(x.student_id);
 }
 const current=p=>paid.has(p.id);const countActive=P.filter(p=>p.active).length;
 const selected=pay.filter(p=>{const d=localDay(p.paid_at);return d>=from&&d<=through;}),monthPay=pay.filter(p=>inRange(localDay(p.paid_at),monthStart(today),today)),total=rows=>rows.reduce((s,p)=>s+p.amount_cents,0);
 const o=ok(occ)&&occ.data.length===1&&Number.isInteger(occ.data[0].active_count)&&Number.isInteger(occ.data[0].capacity)&&typeof occ.data[0].is_open==='boolean'?occ.data[0]:null,c=ok(key)&&key.data.length===1&&typeof key.data[0].card_held==='boolean'?key.data[0]:null;
 if(now){
 kpi(sum,L('Aktivne članarine','Active memberships'),peopleOK&&paymentOK?String(P.filter(p=>p.active&&current(p)).length):'—',peopleOK?L(`Od ${countActive} aktivnih studenata`,`Of ${countActive} active students`):L('Popis nije dostupan','Roster unavailable'));
 kpi(sum,L('Uplate ovaj mjesec','Payments this month'),paymentOK?money(total(monthPay)):'—',paymentOK?L(`${monthPay.length} evidentiranih uplata`,`${monthPay.length} recorded payments`):'');
 kpi(sum,L('Trenutna popunjenost','Current occupancy'),o?`${o.active_count} / ${o.capacity}`:'—',o?(o.is_open?L('Ulazak prema rasporedu','Open according to schedule'):L('Ulazak nije moguć','Entry unavailable')):'');
 const locNames={reception:['Na recepciji','At reception'],with_student:['Kod studenta','With student'],in_gym:['U teretani','In gym'],unknown:['Lokacija nije poznata','Location unknown'],missing:['Nije vraćena','Not returned']};
 const locName=x=>L(...(locNames[x]||['Nepoznato','Unknown']));const loc=location&&!location.error?location.data:null,locOK=loc&&c&&Object.hasOwn(locNames,loc.location)&&loc.card_held===c.card_held&&loc.missing_owner===c.missing_owner;
 kpi(sum,L('Posljednja poznata lokacija kartice','Last known card location'),locOK?locName(loc.location):'—',locOK?[loc.holder_student_id?person(loc.holder_student_id):loc.missing_owner?person(loc.missing_owner):'',tsOK(loc.observed_at)?stamp(loc.observed_at):''].filter(Boolean).join(' · '):L('Osvježi stanje','Refresh state'));
 }
 // All amounts are recorded cents, not audited revenue. All averages include zero-record days.
 const groupBy=(rows,key)=>{const m=new Map();for(const x of rows){const k=key(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x);}return m;};
 const chartBuckets=(rows,key,val,unit)=>{const daily=groupBy(rows,key),values=[];if(days<=31){for(const d of dayRange(from,through)){const value=val(daily.get(d)||[]);values.push([dateFmt(d,{day:'numeric',month:'numeric'}),value,unit(value)]);}}else{for(let m=monthStart(from);m<=through;m=monthStart(m,1)){const subset=rows.filter(x=>key(x).slice(0,7)===m.slice(0,7)),value=val(subset);values.push([monthLabel(m),value,unit(value)]);}}return values;};
 if(finance){
 if(paymentOK){
  const previous=pay.filter(p=>inRange(localDay(p.paid_at),prevFrom,prevThrough)),amount=total(selected),prevAmount=total(previous),payers=new Set(selected.map(p=>p.student_id)).size;
  const g=el('div','ga-grid ga-fin-grid');kpi(hero,L('Evidentirani prihodi u razdoblju','Recorded revenue in period'),money(amount),`${selected.length} ${L('uplata','payments')}`);kpi(g,L('Promjena prema prethodnom razdoblju','Change from previous period'),delta(amount,prevAmount,()=> '0 %'),`${L('Prethodno:','Previous:')} ${money(prevAmount)}`);kpi(hero,L('Prosječna uplata','Average payment'),selected.length?money(amount/selected.length):'—');kpi(hero,L('Prosječna potrošnja po studentu koji je platio','Average spend per paying student'),payers?money(amount/payers):'—',`${payers} ${L('različitih platitelja','distinct payers')}`);kpi(hero,L('Prosječni dnevni prihod','Average daily recorded revenue'),money(amount/days),`${days} ${L('kalendarskih dana','calendar days')}`);kpi(g,L('Prihod od početka godine','Recorded revenue year to date'),money(total(pay.filter(p=>inRange(localDay(p.paid_at),today.slice(0,4)+'-01-01',today)))),today.slice(0,4));fin.append(g);
  say(fin,'Prosjeci se računaju iz evidentiranih uplata, ne iz broja rezervacija. Dani bez uplata i današnji nepotpuni dan ulaze u dnevni prosjek.','Averages use recorded payments, not booking counts. Days without payments and the current partial day count in the daily average.');
  const split=el('div','ga-grid');for(const [k,hr,en] of [['month','Članarine','Memberships'],['single','Jednokratni treninzi','Single sessions']]){const rows=selected.filter(x=>x.kind===k);kpi(split,L(hr,en),money(total(rows)),`${rows.length} ${L('uplata','payments')}`);}fin.append(split,el('h3','',L('Način plaćanja','Payment method')));bars(fin,['cash','card'].map(m=>{const x=total(selected.filter(p=>p.method===m));return[method(m),x,money(x)];}));
  fin.append(el('h3','',days<=31?L('Prihodi po danima','Recorded revenue by day'):L('Prihodi po mjesecima odabranog razdoblja','Recorded revenue by month in selected period')));bars(fin,chartBuckets(selected,p=>localDay(p.paid_at),total,money));
  const trend=el('div','ga-trend');trend.append(el('h3','',L('Trend posljednjih 12 kalendarskih mjeseci','Last 12 calendar months trend')));const trendMonths=Array.from({length:12},(_,i)=>monthStart(through,i-11)),trendRows=pay.filter(p=>inRange(localDay(p.paid_at),trendMonths[0],through)),trendTotal=total(trendRows);const tg=el('div','ga-grid');kpi(tg,L('Ukupno u 12 prikazanih mjeseci','Total in 12 displayed months'),money(trendTotal));kpi(tg,L('Prosječni mjesečni prihod (12 mjeseci)','Average monthly recorded revenue (12 months)'),money(trendTotal/12));trend.append(tg);bars(trend,trendMonths.map(m=>{const v=total(trendRows.filter(p=>localDay(p.paid_at).slice(0,7)===m.slice(0,7)));return[monthLabel(m),v,money(v)];}));say(trend,`Do ${dateFmt(through)}. Posljednji mjesec može biti nepotpun; mjeseci bez zapisa prikazuju 0 € evidentiranih uplata.`,`Through ${dateFmt(through)}. The last month may be partial; months without records show €0 recorded payments.`);fin.append(trend);
  const details=el('details');details.append(el('summary','',L('Povijest uplata','Payment history')+` (${selected.length})`));table(details,[L('Vrijeme','Time'),L('Student','Student'),L('Vrsta','Type'),L('Način','Method'),L('Iznos','Amount')],[...selected].sort((a,b)=>Date.parse(b.paid_at)-Date.parse(a.paid_at)).map(p=>[stamp(p.paid_at),person(p.student_id),kind(p.kind),method(p.method),money(p.amount_cents)]));fin.append(details);
 }else{bad(hero);bad(fin);}
 }
 if(attendance){
 const captured=Date.now();
 const bookingsOK=ok(bookings)&&bookings.data.every(b=>uid(b.id)&&uid(b.student_id)&&dayOK(b.booking_date)&&['booked','active','done','cancelled','missed'].includes(b.status)&&tsOK(b.ends_at)&&Number.isInteger(b.overtime_minutes)&&b.overtime_minutes>=0&&(['active','done'].includes(b.status)?tsOK(b.started_at)&&Date.parse(b.started_at)<=captured:true)&&(b.status==='done'?tsOK(b.ended_at)&&Date.parse(b.ended_at)>=Date.parse(b.started_at)&&Date.parse(b.ended_at)<=captured:true));
 if(bookingsOK){
  const b=bookings.data,allArr=b.filter(x=>['active','done'].includes(x.status)),arr=allArr.filter(x=>inRange(localDay(x.started_at),from,through)),prevArr=allArr.filter(x=>inRange(localDay(x.started_at),prevFrom,prevThrough)),done=arr.filter(x=>x.status==='done'),over=done.filter(x=>x.overtime_minutes>0),booked=b.filter(x=>inRange(x.booking_date,from,through)),duration=done.reduce((sum,x)=>sum+(Date.parse(x.ended_at)-Date.parse(x.started_at))/60000,0),unique=new Set(arr.map(x=>x.student_id)).size;
  const g=el('div','ga-grid');kpi(g,L('Evidentirani dolasci','Recorded arrivals'),arr.length,`${L('Prethodno:','Previous:')} ${prevArr.length} · ${delta(arr.length,prevArr.length,()=> '0 %')}`);kpi(g,L('Prosječno posjeta dnevno','Average daily visits'),metric(arr.length/days),`${days} ${L('kalendarskih dana','calendar days')}`);kpi(g,L('Prosječno stvarno trajanje treninga','Average actual workout duration'),metric(avg(duration,done.length),' min'),`${done.length} ${L('završenih treninga','completed workouts')}`);kpi(g,L('Različiti posjetitelji','Unique visitors'),unique);kpi(g,L('Otkazani / nedolasci','Cancelled / no-shows'),`${booked.filter(x=>x.status==='cancelled').length} / ${booked.filter(x=>x.status==='missed').length}`);kpi(g,L('Prekoračenja završ. treninga','Completed workout overruns'),over.length,`${over.reduce((s,x)=>s+x.overtime_minutes,0)} min`);vis.append(g);
  say(vis,'Dolasci i trajanje temelje se na stvarnom ulasku i izlasku. Trajanje i prekoračenja odnose se na završene treninge čiji je ulazak u odabranom razdoblju. Otkazivanja i nedolasci računaju se prema datumu rezervacije.','Arrivals and durations use recorded check-in and check-out. Duration and overruns use completed workouts with arrivals in the selected period. Cancellations and no-shows use booking dates.');
  // Nominal capacity-hours: current verified IGK schedule, not reconstructed historical opening hours.
  const rule=ok(config)&&config.data.length===1?config.data[0].rules:null,nominal=rule&&rule.capacity===6&&Array.isArray(rule.opening)&&rule.opening[0]==='06:00'&&rule.opening[1]==='24:00';
  if(nominal){const windows=dayRange(from,through).map(d=>[Date.parse(wallISO(d,360)),Math.min(captured,Date.parse(wallISO(add(d,1),0)))]).filter(([a,z])=>Number.isFinite(a)&&Number.isFinite(z)&&z>a),denom=windows.reduce((sum,[a,z])=>sum+z-a,0),intervals=allArr.map(x=>[Date.parse(x.started_at),x.status==='active'?captured:Date.parse(x.ended_at)]);let occupied=0;for(const [a,z] of windows)for(const [start,end] of intervals)occupied+=Math.max(0,Math.min(z,end)-Math.max(a,start));const mean=denom>0?occupied/denom:null,percent=mean===null?null:mean/rule.capacity*100;const og=el('div','ga-grid');kpi(og,L('Prosječna nominalna popunjenost','Average nominal occupancy'),metric(percent,' %'),L('U odnosu na 6 mjesta','Relative to 6 places'));kpi(og,L('Prosječno istodobno prisutnih','Average simultaneous occupancy'),metric(mean),L('Tijekom nominalnog radnog vremena','During nominal opening hours'));vis.append(og);say(vis,'Izračun: evidentirane minute prisutnosti / nominalno vrijeme 06:00–24:00 (do trenutka osvježenja danas). Aktivni treninzi računaju se do osvježenja. Zatvaranja i čišćenje nisu oduzeti; povijesno stvarno radno vrijeme nije potvrđeno.','Calculation: recorded presence minutes / nominal 06:00–24:00 hours (through refresh time today). Active workouts count through refresh. Closures and cleaning are not deducted; historical actual opening hours are unverified.');if(percent!==null&&percent>100)say(vis,'Evidencija prelazi nominalni kapacitet. Provjeri nezaključene treninge i zapise.','Records exceed nominal capacity. Check unclosed sessions and attendance records.','ga-error');}else say(vis,'Izračun nominalne popunjenosti nije dostupan: konfiguracija nije potvrđena.','Nominal occupancy calculation unavailable: configuration not verified.','ga-error');
  vis.append(el('h3','',days<=31?L('Dolasci po danima','Arrivals by day'):L('Dolasci po mjesecima','Arrivals by month')));bars(vis,chartBuckets(arr,x=>localDay(x.started_at),r=>r.length,x=>String(x)));
  vis.append(el('h3','',L('Najčešći sat dolaska','Most frequent arrival hour')));const hourCounts=Array(24).fill(0);for(const x of arr)hourCounts[Number(parts(x.started_at).hour)]++;const hours=hourCounts.map((count,h)=>[clock(h*60)+' – '+clock((h+1)*60),count]).sort((a,b)=>b[1]-a[1]);if(!arr.length)say(vis,'Još nema evidentiranih dolazaka.','No recorded arrivals yet.');else bars(vis,hours.filter(x=>x[1]>0).slice(0,6));
  const hist=el('details');hist.append(el('summary','',L('Povijest stvarnih dolazaka i odlazaka','Recorded arrival and departure history')+` (${arr.length})`));table(hist,[L('Student','Student'),L('Dolazak','Arrival'),L('Planirani izlazak','Scheduled end'),L('Stvarni izlazak','Actual departure'),L('Trajanje','Duration')],arr.slice().sort((a,b)=>Date.parse(b.started_at)-Date.parse(a.started_at)).map(x=>[person(x.student_id),stamp(x.started_at),stamp(x.ends_at),x.status==='done'?stamp(x.ended_at):L('Još aktivan','Still active'),x.status==='done'?metric((Date.parse(x.ended_at)-Date.parse(x.started_at))/60000,' min'):'—']));vis.append(hist);
  const od=el('details');od.append(el('summary','',L('Evidencija prekoračenja','Overrun records')+` (${over.length})`));table(od,[L('Student','Student'),L('Datum','Date'),L('Prekoračenje','Overrun')],over.map(x=>[person(x.student_id),dateFmt(x.booking_date),`${x.overtime_minutes} min`]));vis.append(od);
 }else bad(vis);
 if(ok(active)&&active.data.every(b=>uid(b.id)&&b.status==='active'&&tsOK(b.ends_at))){const late=active.data.filter(x=>Date.parse(x.ends_at)<=Date.now());vis.append(el('h3','',L('Aktivni treninzi nakon isteka termina','Active workouts past scheduled end')));table(vis,[L('Student','Student'),L('Završetak termina','Scheduled end')],late.map(x=>[person(x.student_id),stamp(x.ends_at)]));}else say(vis,'Aktivni treninzi nisu dostupni.','Active workout records unavailable.','ga-error');
 }
 if(finance){
 if(peopleOK&&paymentOK){const search=input('search',memberSearch),filter=select([['all',L('Svi','All')],['active',L('Aktivna članarina','Active membership')],['expired',L('Istekla','Expired')],['none',L('Bez članarine','No membership')],['inactive',L('Neaktivan profil','Inactive profile')]],memberFilter),form=el('div','ga-form'),list=el('div');form.append(label(L('Pronađi studenta','Find student'),search),label(L('Status članarine','Membership status'),filter));mem.append(form,list);function draw(){memberSearch=search.value;memberFilter=filter.value;list.replaceChildren();const rows=P.map(p=>{const history=(monthly.get(p.id)||[]).sort((a,b)=>b.valid_until.localeCompare(a.valid_until)),m=history.find(x=>x.valid_from<=today&&today<x.valid_until)||history[0];return{p,m,status:!p.active?'inactive':current(p)?'active':m&&m.valid_until<=today?'expired':'none'};}).filter(x=>(memberFilter==='all'||x.status===memberFilter)&&norm(person(x.p.id)).includes(norm(memberSearch))).sort((a,b)=>person(a.p.id).localeCompare(person(b.p.id),'hr'));table(list,[L('Student','Student'),L('Status','Status'),L('Vrijedi od','Valid from'),L('Istječe u 00:00','Expires at 00:00')],rows.map(x=>[person(x.p.id),L(...({active:['Aktivna','Active'],expired:['Istekla','Expired'],none:['Bez važeće članarine','No valid membership'],inactive:['Neaktivan profil','Inactive profile']}[x.status])),x.m?dateFmt(x.m.valid_from):'—',x.m?dateFmt(x.m.valid_until):'—']));}search.oninput=draw;filter.onchange=draw;draw();}else bad(mem);
 }
 if(closing){
 const conf=ok(config)&&config.data.length===1&&config.data[0].mode==='demo'&&config.data[0].closure_allowed===true;
 const rulesOK=ok(closureRules)&&closureRules.data.every(r=>uid(r.id)&&tsOK(r.starts_at)&&tsOK(r.ends_at)&&['once','daily','weekdays','weekly'].includes(r.recurrence)&&r.stopped_at===null);
 const scheduleOK=ok(schedule)&&schedule.data.length<1000&&schedule.data.every(x=>uid(x.closure_id)&&dayOK(x.occurrence_date)&&tsOK(x.starts_at)&&tsOK(x.ends_at));
 if(!conf||!rulesOK||!scheduleOK){bad(cl);}else{
 const d=input('date',closureDay);d.min=today;d.max=add(today,366);cl.append(label(L('Početak pregleda rasporeda','Schedule start'),d));d.onchange=()=>{if(!dayOK(d.value)||d.value<today||d.value>add(today,366))return;closureDay=d.value;void render(h);};
 say(cl,'Recepcija evidentira zatvaranja, ponovno otvaranje i čišćenje. Ovaj prikaz ne mijenja podatke.','Reception records closures, reopening and cleaning. This view does not change records.');
 const ongoing=closureRules.data.filter(r=>r.recurrence!=='once'||Date.parse(r.ends_at)>Date.now()).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at));cl.append(el('h3','',L('Aktivna pravila zatvaranja','Active closure rules')));if(!ongoing.length)say(cl,'Nema aktivnih pravila.','No active rules.');for(const r of ongoing)row(cl,`${reason(r.reason)} · ${repeat(r.recurrence)}`,`${stamp(r.starts_at)} – ${stamp(r.ends_at)}${r.note?' · '+r.note:''}`);
 cl.append(el('h3','',L('Raspored zatvaranja – 31 dan','Closure schedule – 31 days')));const entries=schedule.data.filter(x=>x.activity_code==='gym'&&Date.parse(x.ends_at)>Date.now());if(!entries.length)say(cl,'Nema nadolazećih zatvaranja u ovom razdoblju.','No upcoming closures in this period.');for(const x of entries)row(cl,reason(x.reason),`${stamp(x.starts_at)} – ${stamp(x.ends_at)} · ${repeat(x.recurrence)}${x.note?' · '+x.note:''}`);
 }
 }
 if(journal){
 const opNames={card_location:['Lokacija kartice','Card location'],cleaning_completed:['Čišćenje izvršeno','Cleaning completed'],fault_reported:['Kvar prijavljen','Fault reported'],maintenance_started:['Održavanje započeto','Maintenance started'],maintenance_completed:['Održavanje završeno','Maintenance completed'],shift_note:['Napomena smjene','Shift note']};
 const opName=x=>L(...(opNames[x]||['Nepoznat događaj','Unknown event']));
 const staffName=id=>{const p=ok(staff)?staff.data.find(x=>x.id===id):null;return p?[p.first_name,p.last_name].filter(Boolean).join(' ')||L('Djelatnik','Staff member'):L('Djelatnik (profil nedostupan)','Staff member (profile unavailable)');};
 if(!ok(ops)||!ops.data.every(x=>Number.isSafeInteger(Number(x.id))&&Number(x.id)>0&&Object.hasOwn(opNames,x.event_type)&&typeof x.note==='string'&&tsOK(x.recorded_at)&&uid(x.recorded_by))){bad(op);}else{
 const rows=ops.data.slice().sort((a,b)=>Date.parse(b.recorded_at)-Date.parse(a.recorded_at)||Number(b.id)-Number(a.id)),filter=select([['all',L('Svi događaji','All events')],...Object.keys(opNames).map(x=>[x,opName(x)])],operationFilter),list=el('div');op.append(label(L('Vrsta događaja','Event type'),filter),list);
 function draw(){operationFilter=filter.value;list.replaceChildren();const hits=rows.filter(x=>filter.value==='all'||x.event_type===filter.value);say(list,`${hits.length} zapisa u razdoblju`,`${hits.length} entries in period`);for(const x of hits.slice(0,200)){const a=row(list,opName(x.event_type),`${stamp(x.recorded_at)} · ${staffName(x.recorded_by)}`);const txt=[x.event_type==='card_location'?locName(x.card_location):null,x.card_student_id?person(x.card_student_id):null,x.note].filter(Boolean).join(' · ');if(txt)a.firstChild.append(el('p','ga-op-note',txt));}if(hits.length>200)say(list,'Prikaz posljednjih 200 zapisa. Suzi razdoblje ili filtriraj događaje.','Showing the latest 200 entries. Narrow the period or filter events.');}filter.onchange=draw;draw();
 }
 }
 for(const reset of restore)reset();
 if(first||!changes.has('clock')||changes.size>1)await auditLoad();
 return true;
 }finally{reading=false;}
 }
 // Keep the number of opened audit pages and never duplicate their rows on a refresh.
 async function auditLoad(){
  const stampId=++auditVersion,target=el('div');let cursor=null,more=false;
  const seen=new Set(),rows=[];
  for(let page=0;page<auditDepth;page++){
   const r=await rpc('get_staff_activity_log',{p_from:auditFrom,p_through:through,p_module:'gym',p_limit:100,p_before_at:cursor?.occurred_at??null,p_before_id:cursor?.id??null});
   if(!safe()||stampId!==auditVersion)return;
   if(!ok(r)||r.data.length>100||!r.data.every(x=>uid(x.id)&&x.residence_id==='igk'&&x.module==='gym'&&tsOK(x.occurred_at)&&['admin','reception'].includes(x.actor_role))){
    au.replaceChildren();bad(au);return;
   }
   for(const x of r.data)if(!seen.has(x.id)){rows.push(x);seen.add(x.id);}
   cursor=r.data.at(-1);more=r.data.length===100;
   if(!more)break;
  }
  table(target,[L('Vrijeme','Time'),L('Djelatnik','Staff member'),L('Radnja','Action')],rows.map(x=>[stamp(x.occurred_at),`${x.actor_label} · ${x.actor_role==='admin'?L('Administrator','Admin'):L('Recepcija','Reception')}`,actionName(x.action_code)]));
  if(more){
   const next=btn('dc-btn',L('Učitaj starije zapise','Load older records'),()=>{next.disabled=true;auditDepth++;void auditLoad();});
   target.append(next);
  }
  const reset=remember(au);au.replaceChildren(target);reset();
 }
 refreshReport=sync;await sync(new Set(['sync']));
 }
 return {render,hide,update:changes=>refreshReport?refreshReport(changes):false};
};
})();
