/* Dormsy V2.9.3 · IGK reception */
(()=>{'use strict';
const $=id=>document.getElementById(id),root=new URL('./',document.currentScript.src),site=document.body.dataset.site,role=document.body.dataset.role,view=document.body.dataset.restoredView;
const lang=()=>window.DORM_I18N?.language()||'hr',L=(hr,en)=>lang()==='en'?en:hr;
const el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=String(text);return a;};
const btn=(cls,text,fn)=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;};
const link=(cls,text,href)=>{const a=el('a',cls,text);a.href=href;return a;};
const put=(id,t)=>{const a=$(id);if(a)a.textContent=t;};
const sk='dom-app-v21-auth-session',roles=['student','reception','admin'];let client,account,user,serial=0,ready=false,refreshing=false,renderId=0,signingOut=false;
const app=$('restored-app'),gate=$('restored-gate');
// Bound network waits without weakening role/residence verification.
const AUTH_TIMEOUT=12000, DATA_TIMEOUT=8000;
function timed(task,ms,onTimeout){let timer;return Promise.race([Promise.resolve().then(task),new Promise((_,reject)=>{timer=setTimeout(()=>{if(onTimeout)onTimeout();reject(Object.assign(new Error('REQUEST_TIMEOUT'),{code:'REQUEST_TIMEOUT'}));},Math.max(1,ms));})]).finally(()=>clearTimeout(timer));}
function readRequest(makeRequest){const abort=new AbortController();return timed(()=>{const q=makeRequest();return typeof q.abortSignal==='function'?q.abortSignal(abort.signal):q;},DATA_TIMEOUT,()=>abort.abort());}


if(role!=='reception'||site!=='igk')return;
function show(){gate.hidden=true;app.hidden=false;ready=true;}
function gateMsg(hr,en,retry=false){put('restored-gate-msg',L(hr,en));$('restored-retry').hidden=!retry;}
function login(reason=''){hide();const u=new URL('index.html',root);if(reason)u.searchParams.set('reason',reason);location.replace(u.href);}
function dest(a){return new URL((a.residenceId==='trsat'?'trsat/':'')+({student:'mainpage.html',reception:'recepcija.html',admin:'admin.html'}[a.role]),root).href;}
function validKey(k){if(typeof k!=='string')return false;if(/^sb_publishable_[A-Za-z0-9_-]+$/.test(k))return !k.includes('REPLACE_ME');try{let p=k.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');return JSON.parse(atob(p.padEnd(Math.ceil(p.length/4)*4,'='))).role==='anon';}catch{return false;}}
function init(){const c=window.DOM_AUTH_CONFIG;try{const u=new URL(c.url);if(u.protocol!=='https:'||!u.hostname.endsWith('.supabase.co')||u.pathname!=='/'||u.search||u.hash||u.username||u.password||!validKey(c.key))throw Error();sessionStorage.setItem(sk+'-check','1');sessionStorage.removeItem(sk+'-check');if(!window.DormsySecurity)throw Error('SECURITY_INIT');client=window.supabase.createClient(u.origin,c.key,{auth:{storage:sessionStorage,storageKey:sk,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});window.DormsySecurity.attach(client);client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'&&!signingOut){serial++;login('expired');}});return true;}catch{gateMsg('Prijava nije dostupna. Provjeri konfiguraciju i vezu.','Authentication unavailable. Check your connection and configuration.',true);return false;}}
async function logout(){signingOut=true;serial++;hide();gateMsg('Odjava…','Signing out…');let ok=false;try{ok=!(await timed(()=>client.auth.signOut({scope:'local'}),AUTH_TIMEOUT)).error;}catch{}finally{try{sessionStorage.removeItem(sk);}catch{}login(ok?'':'logoutError');}}
async function verify(){
 const seq=++serial,deadline=Date.now()+AUTH_TIMEOUT;
 const check=task=>timed(task,Math.max(1,deadline-Date.now()));
 hide();
 if(window.DormsyConnection?.offline || navigator.onLine===false){
  gateMsg('Nema internetske veze. Provjeri Wi-Fi ili mobilne podatke.','No internet connection. Check your Wi-Fi or mobile data.',true);
  void window.DormsyConnection?.checkFailure();
  return;
 }
 gateMsg('Provjera računa…','Checking account…');
 try{
  const session=await check(()=>client.auth.getSession());
  if(seq!==serial)return;if(session.error)throw session.error;if(!session.data.session)return login('expired');
  const {data:ud,error:ue}=await check(()=>client.auth.getUser());
  if(seq!==serial)return;if(ue||!ud?.user){if(ue&&(!ue.status||ue.status===429||ue.status>=500))throw ue;return logout();}
  const {data:a,error:ae}=await check(()=>client.rpc('get_my_account'));
  if(seq!==serial)return;if(ae)throw ae;
  if(!a||a.status!=='ok'||a.id!==ud.user.id||!roles.includes(a.role)||!['igk','trsat'].includes(a.residenceId)){await logout();return;}
  if(a.role!==role||a.residenceId!==site){location.replace(dest(a));return;}
  account=a;user=ud.user;ready=true;
  wire=connectDesk();
  if(wire)await wire.begin();
  if(seq!==serial||!ready)return;
  show();void startPage();
  if(seq===serial&&ready)show();
 }catch(error){
  if(seq!==serial)return;
  hide();
  const timeout=error?.code==='REQUEST_TIMEOUT';
  gateMsg(timeout?'Provjera računa traje predugo. Pokušaj ponovno.':'Provjera računa trenutačno nije dostupna. Pokušaj ponovno.',
          timeout?'Account verification timed out. Try again.':'Account verification is temporarily unavailable. Try again.',true);
  if(!error?.status)void window.DormsyConnection?.checkFailure();
 }
}
const tz='Europe/Zagreb',wall=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return {date:`${p.year}-${p.month}-${p.day}`,minute:Number(p.hour)*60+Number(p.minute)};};
const add=(date,n)=>{const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const dateFmt=(date,opts={dateStyle:'medium'})=>new Intl.DateTimeFormat(lang()==='en'?'en-GB':'hr-HR',{timeZone:'UTC',...opts}).format(new Date(date+'T12:00:00Z'));
const stamp=x=>{try{return new Intl.DateTimeFormat(lang()==='en'?'en-GB':'hr-HR',{timeZone:tz,dateStyle:'short',timeStyle:'short'}).format(new Date(x));}catch{return '—';}};
const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
async function rpc(n,args={}){try{const {data,error}=await readRequest(()=>client.rpc(n,args));if(error)return {error};return {data};}catch(error){return {error};}}
async function query(table,columns,fn=q=>q){try{// Custody links inherit residence from the parent episode.
 const links=table==='card_custody_items';
 const fields=links?columns+',card_custody!inner(residence_id)':columns;
 const {data,error}=await readRequest(()=>fn(client.from(table).select(fields).eq(links?'card_custody.residence_id':'residence_id',site)));return error?{error}:{data};}catch(error){return {error};}}

const pages={"reception": ["recepcija.html", "Recepcija", "Reception"], "laundry": ["recepcija-praonica.html", "Praonica", "Laundry"], "dryers": ["recepcija-susilice.html", "Sušilice", "Dryers"], "gym": ["recepcija-teretana.html", "Teretana", "Gym"], "playstation": ["recepcija-veselica.html", "Veselica", "Veselica"], "sports": ["recepcija-sportska-oprema.html", "Sportska oprema", "Sports equipment"], "games": ["recepcija-drustvene-igre.html", "Društvene igre", "Board games"], "issues": ["recepcija-prijave.html", "Prijave problema", "Issue reports"], "custody": ["recepcija-razduzivanje.html", "Domske iskaznice", "Residence cards"], "students": ["recepcija-studenti.html", "Studenti", "Students"], "stats": ["recepcija-statistika.html", "Dnevni pregled", "Daily overview"], "closures": ["recepcija-zatvaranja.html", "Čišćenje i zatvaranja", "Cleaning and closures"], "settings": ["recepcija-konfiguracija.html", "Novo zatvaranje", "New closure"], "board": ["recepcija-objave.html", "Oglasna ploča", "Noticeboard"], "menza": ["recepcija-menza.html", "Menza", "Dining"]};
const pending=()=>({text:L('U pripremi','Pending'),state:'unknown'}),unknown=()=>({text:L('Nema podataka','Status unavailable'),state:'unknown'}),closed=()=>({text:L('Zatvoreno','Closed'),state:'closure'});
function errState(e){return /ACTIVITY_NOT_AVAILABLE|RULES_NOT_CONFIGURED|GYM_DISABLED|GYM_NOT|ROOM_DISABLED|NOT_CONFIGURED|ROOM_NOT_AVAILABLE|GYM_NOT_AVAILABLE|ACTIVITY_DISABLED/i.test(e?.message||'')?pending():unknown();}
async function machineSummary(k){let r=await rpc('machine_availability_now',{p_activity:k});let label=L('slobodno sada','free now');if(r.error&&['PGRST202','42883'].includes(r.error.code)){let {date,minute}=wall();let slot=(Math.floor(minute/30)+1)*30;if(slot===1440){date=add(date,1);slot=0;}r=await rpc('machine_availability',{p_activity:k,p_date:date});if(!r.error){r.data=(r.data||[]).filter(x=>x.slot_minute===slot);label=L(`slobodno u ${clock(slot)}`,`free at ${clock(slot)}`);if(date!==wall().date)label+=L(' sutra',' tomorrow');}}if(r.error)return errState(r.error);const a=r.data;if(!Array.isArray(a)||!a.length)return pending();const count=a.filter(x=>x.status==='free').length;return {text:L(`${count} od ${a.length} ${label}`,`${count} of ${a.length} ${label}`),state:count?'free':a.every(x=>x.status==='blocked')?'closure':'busy'};}
function panel(host,title,detail){const p=el('section','dc-panel');if(title)p.append(el('h2','',title));if(detail)p.append(el('p','restored-muted',detail));host.append(p);return p;}
const dateRE=/^\d{4}-\d{2}-\d{2}$/;
const zagreb=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Zagreb',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function wallISO(day,minute){
 if(!dateRE.test(day)||!Number.isInteger(minute)||minute<0||minute>1440)return null;
 const base=Date.parse(day+'T00:00:00Z')+minute*60000;if(!Number.isFinite(base))return null;
 const target=new Date(base).toISOString().slice(0,16),matches=[];
 for(let offset=-180;offset<=180;offset+=30){const d=new Date(base+offset*60000),p=Object.fromEntries(zagreb.formatToParts(d).map(x=>[x.type,x.value]));if(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`===target)matches.push(d.toISOString());}
 return matches.length===1?matches[0]:null; // Reject ambiguous/nonexistent DST times.
}

let selectedDining=null;
try{selectedDining=localStorage.getItem('dormsy.igk.canteen')||null;}catch{}

let diningDate=null;
const diningVenues=[['index','Restoran Index','Rijeka'],['kampus','Restoran Kampus','Trsat'],['mini','Restoran Mini','Rijeka'],['pravri','Bistro Pravri','Pravni fakultet','Faculty of Law'],['riteh','Bistro Riteh','Tehnički fakultet','Faculty of Engineering'],['pomorac','Bistro Pomorac','Pomorski fakultet','Faculty of Maritime Studies'],['mul','Bistro Mul','Ika']];
function diningCategory(title){
    const t=title.trim(),u=t.toLocaleUpperCase('hr');
    const labels={'MENI 1':['Meni 1','Menu 1'],'MENI 2':['Meni 2','Menu 2'],'MENI 3':['Meni 3','Menu 3'],'MENI 3 (VEGE)':['Meni 3 (Vege)','Menu 3 (Vegetarian)'],'VEGE MENI':['Vege meni','Vegetarian menu'],'MENI VEGE':['Vege meni','Vegetarian menu'],'VEGE':['Vege meni','Vegetarian menu'],'PRILOG':['Prilozi','Side dishes'],'PRILOZI':['Prilozi','Side dishes'],'SLOBODNA PRODAJA':['Slobodna prodaja','À la carte']};
    return labels[u]?L(...labels[u]):t;
}
// Distinguish the published menu from the outcome of the latest source check.
// A legacy error never proves that the SCRI menu is unpublished.
function diningState(row,loading,failed){
    const hasSaved=Array.isArray(row?.sections),hasMenu=hasSaved&&row.sections.length>0;
    const status=row?.sync_status;
    const old=!!row?.stale||!!row?.last_success_at&&Date.now()-Date.parse(row.last_success_at)>1200000;
    const state=(kind,hr,en,headingHr='',headingEn='',bodyHr='',bodyEn='')=>({kind,label:L(hr,en),heading:L(headingHr,headingEn),body:L(bodyHr,bodyEn)});
    const cachedHr=hasMenu?' Prikazan je posljednji uspješno spremljen jelovnik za danas.':hasSaved?' Posljednja uspješna provjera nije sadržavala jelovnik.':'';
    const cachedEn=hasMenu?' Showing the last successfully saved menu for today.':hasSaved?' No menu was published at the last successful check.':'';
    if(failed)return state('error','Pogreška učitavanja','Loading error','Nije moguće učitati jelovnik','Unable to load the menu','Podaci iz baze trenutačno nisu dostupni. Pokušaj ponovno.'+cachedHr,'The database could not be reached. Try again.'+cachedEn);
    if(loading&&!row)return state('pending','Učitavanje…','Loading…','Dohvaćanje jelovnika…','Loading the menu…');
    if(status==='stale_source_date')return state('warning',hasMenu?'Potrebna provjera':'Nema aktualnog jelovnika',hasMenu?'Needs verification':'No current menu',hasMenu?'Aktualnost nije potvrđena':'Današnji jelovnik još nije dostupan',hasMenu?'Freshness is unconfirmed':'Today’s menu is not available yet','SCRI trenutačno prikazuje jelovnik za drugi datum. Ponovna provjera izvršava se svakih 10 minuta.'+cachedHr,'SCRI currently shows a menu for a different date. The source is checked every 10 minutes.'+cachedEn);
    if(status==='source_error'||status==='incomplete_source')return state('error','Pogreška provjere izvora','Source check error',hasMenu?'Aktualnost nije potvrđena':'Jelovnik nije moguće provjeriti',hasMenu?'Freshness is unconfirmed':'Unable to verify the menu',(status==='incomplete_source'?'Podaci o obrocima na SCRI-ju nisu potpuni.':'Posljednja provjera SCRI-ja nije uspjela.')+' Sustav će automatski pokušati ponovno.'+cachedHr,(status==='incomplete_source'?'Meal data on SCRI is incomplete.':'The last SCRI check failed.')+' The system will retry automatically.'+cachedEn);
    if(status==='error')return state('warning','Potrebna provjera','Needs verification',hasMenu?'Aktualnost nije potvrđena':'Današnji jelovnik nije dostupan',hasMenu?'Freshness is unconfirmed':'Today’s menu is unavailable','Razlog posljednje neuspješne provjere još nije evidentiran.'+cachedHr,'The reason for the last unsuccessful check has not been recorded.'+cachedEn);
    if(!row||status==='pending')return state('pending','Čeka provjeru','Awaiting check','Današnji jelovnik još nije dostupan','Today’s menu is not available yet','Čeka se prva provjera izvora za danas.','Awaiting the first source check for today.');
    if(old)return state('warning','Potrebna provjera','Needs verification','Aktualnost nije potvrđena','Freshness is unconfirmed','Posljednja uspješna provjera starija je od 20 minuta ili nije dostupna.'+cachedHr,'The last successful check is over 20 minutes old or unavailable.'+cachedEn);
    if(status==='not_published'&&hasSaved&&!hasMenu)return state('warning','Nije objavljen','Not published','Današnji jelovnik još nije objavljen','Today’s menu has not been published yet','SCRI još nije objavio jelovnik za današnji datum. Ponovna provjera izvršava se svakih 10 minuta.','SCRI has not published today’s menu yet. The source is checked every 10 minutes.');
    if(status==='ok'&&hasMenu)return state('current','Jelovnik dostupan','Menu available');
    return state('warning','Potrebna provjera','Needs verification','Današnji jelovnik nije dostupan','Today’s menu is unavailable','Podatke još nije moguće potvrditi.'+cachedHr,'The data could not be verified yet.'+cachedEn);
}
async function diningView(host){
    const seq=serial;
    const p=panel(host,L('Odaberi menzu','Choose a dining venue'),L('Sedam objekata · prikaz samo za danas.','Seven venues · today only.'));
    const choices=el('div','dining-options');p.append(choices);
    const detail=panel(host,'');
    const heading=el('div','dining-title'),copy=el('div'),title=el('h2'),date=el('p','restored-muted');
    const refresh=btn('dc-btn da-dining-refresh',L('Osvježi','Refresh'),()=>{void load();});
    copy.append(title,date);heading.append(copy,refresh);detail.append(heading);
    const info=el('div','dining-meta');info.setAttribute('aria-live','polite');
    const note=el('div','da-menu-pending da-dining-notice');note.setAttribute('role','status');
    const mealsHost=el('div');detail.append(info,note,mealsHost);
    detail.append(el('p','restored-muted da-menu-note',L('Izvor: Studentski centar Rijeka (SCRI). Nazivi jela prikazani su kako ih je izvor objavio. Jelovnik je informativan i podložan promjenama.','Source: Student Centre Rijeka (SCRI). Dish names are shown as published by the source. Menus are informational and subject to change.')));
    let rows=[],loading=true,failed=false,request=0;
    const safe=()=>seq===serial&&ready&&host.contains(detail);
    const validRow=r=>r&&r.menu_date===wall().date;
    if(!diningVenues.some(v=>v[0]===selectedDining))selectedDining=null;
    const select=code=>{selectedDining=code;try{localStorage.setItem('dormsy.igk.canteen',code)}catch{}draw();};
    const tiles=new Map();
    for(const [code,n,hr,en] of diningVenues){
        const b=btn('dining-option','',()=>select(code));
        const icon=el('span','dining-mini');icon.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v6q0 2 2 2t2-2V3M5 3v18M21 3q-3 3-3 7h3v11"/><circle cx="13" cy="12" r="5"/></svg>';
        const text=el('span','da-dining-choice-copy'),state=el('small','da-dining-choice-state');text.append(el('strong','',n),el('small','',L(hr,en||hr)),state);b.append(icon,text);choices.append(b);tiles.set(code,{b,state});
    }
    function draw(){
        const today=wall().date;
        const code=selectedDining||'index';
        const venue=diningVenues.find(v=>v[0]===code)||diningVenues[0];
        title.textContent=venue[1];date.textContent=L('Današnji jelovnik · ','Today’s menu · ')+dateFmt(today,{dateStyle:'full'});
        for(const [key,{b,state}] of tiles){
            b.setAttribute('aria-pressed',String(key===code));
            const row=rows.find(r=>r.canteen_code===key&&validRow(r));
            const result=diningState(row,loading,failed);
            state.dataset.kind=result.kind;
            state.textContent=result.label;
        }
        const row=rows.find(r=>r.canteen_code===code&&validRow(r));
        const hasSaved=Array.isArray(row?.sections);
        const result=diningState(row,loading,failed);
        refresh.disabled=loading;
        refresh.textContent=loading?L('Učitavanje…','Loading…'):L('Osvježi','Refresh');
        info.replaceChildren();
        if(row?.last_success_at)info.append(el('span','',L('Zadnje uspješno ažuriranje: ','Last successful update: ')+stamp(row.last_success_at)));
        if(row?.last_checked_at)info.append(el('span','',L('Zadnja provjera izvora: ','Last source check: ')+stamp(row.last_checked_at)));
        info.append(el('span','',L('Automatsko osvježavanje jelovnika','Menus refresh automatically')));
        const pill=el('span','da-dining-pill',result.label);pill.dataset.kind=result.kind;info.append(pill);
        note.hidden=!result.heading;
        note.dataset.kind=result.kind;
        note.replaceChildren();
        if(result.heading){
            const icon=el('span','da-dining-notice-icon');icon.setAttribute('aria-hidden','true');
            icon.innerHTML=result.kind==='error'?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-9 3v4l3 1"/></svg>';
            const copy=el('div','da-dining-notice-copy');copy.append(el('strong','',result.heading));if(result.body)copy.append(el('p','',result.body));note.append(icon,copy);
        }
        mealsHost.replaceChildren();
        if(!hasSaved||!row.sections.length)return;
        for(const [meal,hr,en] of [['RUČAK','Ručak','Lunch'],['VEČERA','Večera','Dinner']]){
            const section=el('section','da-menu-meal');section.append(el('h3','',L(hr,en)));
            const list=hasSaved?row.sections.filter(s=>typeof s?.title==='string'&&Array.isArray(s.items)&&s.title.split(' · ')[0].trim().toLocaleUpperCase('hr')===meal):[];
            if(!list.length){section.append(el('p','dining-empty',hasSaved?L('Jelovnik za ovaj obrok nije objavljen u posljednjem uspješnom dohvaćanju.','No menu for this meal in the last successful fetch.'):L('Nema dostupnih podataka.','No available data.')));mealsHost.append(section);continue;}
            const grid=el('div','dining-menu-grid da-dining-live-grid');
            for(const s of list){
                const category=s.title.split(' · ').slice(1).join(' · ').trim();
                const card=el('article','dining-menu');card.dataset.category=/^(PRILOG|PRILOZI|SLOBODNA PRODAJA)$/iu.test(category)?'extra':'menu';
                card.append(el('h4','',diningCategory(category)));
                const ul=el('ul');for(const dish of s.items){if(typeof dish==='string')ul.append(el('li','',dish));}card.append(ul);grid.append(card);
            }
            section.append(grid);mealsHost.append(section);
        }
    }
    async function load(){
        const id=++request;
        const day=wall().date;diningDate=day;rows=rows.filter(validRow);loading=true;failed=false;draw();
        const r=await rpc('get_canteen_menus');
        if(!safe()||id!==request)return;
        if(day!==wall().date){rows=[];return load();}
        loading=false;
        failed=!!r.error||!Array.isArray(r.data);
        if(!failed)rows=r.data.filter(validRow);
        if(selectedDining===null&&!failed){const first=rows.find(x=>Array.isArray(x.sections)&&x.sections.length&&!x.stale&&x.sync_status==='ok');selectedDining=first?.canteen_code||'index';}
        draw();
    }
    diningRefresh=load;await load();
}

const host=$('restored-module'),bar=$('fast'),warning=$('warning');
const path=k=>pages[k]?.[0]||pages.reception[0],label=k=>pages[k]?L(pages[k][1],pages[k][2]):k;
const activities=['laundry','dryers','gym','playstation','sports','games'];
const icons={
 items:'M3 7l9-5 9 5v10l-9 5-9-5V7Zm0 0 9 5 9-5m-9 5v10m-5-17 9 5',
 home:'M3 10 12 3l9 7M5 9v12h14V9M10 21v-7h4v7',
 laundry:'M5 2h14v20H5zM5 7h14M8 4.5h1m3 0h1M17 14a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM8 14q2-2 4 0t4 0',
 dryers:'M5 2h14v20H5zM5 7h14M8 4.5h1m3 0h1M10 18c-4-3 3-5 0-8m5 8c-4-3 3-5 0-8',
 gym:'M2 10v4m3-8v12m3-10v8m0-4h8m0-4v8m3-10v12m3-8v4',
 playstation:'M8 6h8c3 0 5 5 6 11 0 4-4 3-7-1H9c-3 4-7 5-7 1C3 11 5 6 8 6ZM6 11h4m-2-2v4m7-1h.1m2-2h.1',
 sports:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2v20M5 5q8 7 0 14M19 5q-8 7 0 14',
 games:'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3ZM8 8h.4m7.2 0h.4M12 12h.2M8 16h.4m7.2 0h.4',
 issues:'M11 4Q12 2 13 4l9 15q1 2-2 2H4q-3 0-2-2ZM12 9v5m0 3h.1',
 custody:'M3 5h18v14H3zM6 9h3v3H6zM6 15h4m3-6h5m-5 4h4',
 students:'M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM3 21v-2q0-5 8-5t8 5v2M18 5q5 3 0 6m2 3q3 1 3 6',
 closures:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-11 5h6',
 stats:'M4 20V9m8 11V4m8 16v-7',board:'M3 10v5h5l12 4V5L8 10ZM8 15l2 6H6l-2-6m4-5v5',
 menza:'M4 3v5q0 3 3 3t3-3V3M7 3v18M19 3q-6 3-5 11h5m0-11v18',
 notes:'M4 3h16v12l-6 6H4zM14 21v-6h6M8 8h8m-8 4h4',
 next:'m9 6 6 6-6 6',plus:'M12 5v14M5 12h14',close:'M6 6l12 12M6 18 18 6',
 exit:'M10 3H4v18h6M8 12h13m-5-5 5 5-5 5',
 banknote:'M2 5h20v14H2zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM5 12h.2M19 12h.2',
 bankcard:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM2 10h20M6 15h4',
 invoice:'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6m-6 4h6m-6 4h3',
 refresh:'M20 6v5h-5m5 0a8 8 0 1 0-2 7',
 moon:'M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1'
};
function icon(k){
 const a=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(a.namespaceURI,'path');
 a.setAttribute('viewBox','0 0 24 24');a.setAttribute('aria-hidden','true');p.setAttribute('d',icons[k]||icons.notes);a.append(p);return a;
}
const wrap=(cls,...kids)=>{const a=el('div',cls);a.append(...kids.filter(k=>k!=null));return a;};
const tools=(...kids)=>wrap('d-tools',...kids),stack=(...kids)=>wrap('d-stack',...kids);
const minor=t=>el('p','d-minor',t);
const tag=(t,tone='')=>el('span','d-tag '+tone,t);
function jump(k,t=label(k),key='',primary=false,hash=''){
 const a=link('d-btn'+(primary?' d-primary':''),t,path(k)+hash);if(key)a.prepend(icon(key));return a;
}
function action(text,fn,primary=false,key=''){
 const b=btn('d-btn'+(primary?' d-primary':''),text,()=>{if(!busy&&b.isConnected&&ready)fn(b);});
 if(key)b.prepend(icon(key));return b;
}
function card(where,title,key,side){
 const a=el('section','d-card'),h=el('h2','',title);
 if(key)h.prepend(icon(key));a.append(wrap('d-cardtop',h,side));where.append(a);return a;
}
function row(where,title,sub,...bits){
 const a=wrap('d-row',wrap('d-copy',el('strong','',title),sub?minor(sub):null),tools(...bits));where.append(a);return a;
}
function empty(where,t){where.append(el('div','d-empty',t));}
function choices(items,value){
 const a=el('select','d-field');for(const [v,t] of items){const o=el('option','',t);o.value=v;a.append(o);}
 if(value!=null)a.value=value;return a;
}
function field(t,control){const a=el('label','d-label');a.append(el('span','',t),control);return a;}
function input(type='text',hint='',len=100){
 const a=el(type==='textarea'?'textarea':'input','d-field');if(type!=='textarea')a.type=type;
 a.maxLength=len;a.placeholder=hint;a.autocomplete='off';if(hint)a.setAttribute('aria-label',hint);
 return a;
}
function check(t,initial=false){
 const x=input('checkbox');x.checked=initial;const node=el('label','d-check');node.append(x,el('span','',t));return {x,node};
}
function dateInput(day,earliest,latest){const x=input('date');x.min=earliest;x.max=latest;x.value=day;return x;}
function qty(max,min=1,value=min){
 const a=input('number');a.min=min;a.max=max;a.step=1;a.value=value;a.required=true;a.inputMode='numeric';return a;
}
const full=p=>[p?.first_name||p?.firstName,p?.last_name||p?.lastName].filter(Boolean).join(' ')||L('Student','Student');
const detail=p=>[p?.card_number?L('Domska ','Card ')+p.card_number:'',[p?.pavilion,p?.room_number].filter(Boolean).join('–')].filter(Boolean).join(' · ');
const uuid=x=>typeof x==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(x);
const fmt=x=>String(x??'').toLocaleLowerCase('hr').replace(/đ/g,'d').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[-—–/]/g,' ');
const match=(q,...texts)=>{const text=fmt(texts.join(' '));return fmt(q).trim().split(/\s+/).every(t=>text.includes(t));};
const byPerson=(q,p,...more)=>match(q,full(p),detail(p),String(p?.pavilion||'')+String(p?.room_number||''),...more);
const timeOf=v=>new Intl.DateTimeFormat('hr-HR',{timeZone:tz,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(v));
const ok=r=>r&&!r.error&&Array.isArray(r.data);
const searchHint=()=>L('Ime, prezime, broj domske ili objekt-soba','First name, last name, card or building-room');
const guard=seq=>seq===serial&&ready&&account?.role==='reception'&&account?.residenceId==='igk';
let wire=null,update=null,machine=null,busy=false,dialog=null,cycle=0,diningRefresh=null;
function hide(){
 ready=false;cycle++;wire?.stop();wire=null;machine?.hide();machine=null;update=null;diningRefresh=null;
 dismiss(true);host.replaceChildren();bar.replaceChildren();$('notice')?.remove();warning.hidden=true;
 app.hidden=true;gate.hidden=false;
}
function toast(t,bad=false){
 $('notice')?.remove();const a=el('div','d-toast'+(bad?' d-bad':''),t);a.setAttribute('role','status');a.id='notice';app.append(a);
 setTimeout(()=>a.remove(),bad?9000:4800);
}
function warn(t){warning.hidden=!t;warning.textContent=t||'';}
function failed(where){
 const e=minor(L('Podatke nije moguće učitati. Provjeri vezu i pokušaj ponovno.','Could not load data. Check your connection and retry.'));
 where.replaceChildren(e,action(L('Pokušaj ponovno','Try again'),()=>reload('sync')));
}
function dismiss(force=false){
 if(!force&&busy)return;const d=dialog;dialog=null;
 if(d){if(d.open)d.close();d.remove();}
}
function modal(t,sub=''){
 if(!ready||busy)return;
 dismiss();const d=el('dialog','d-modal');dialog=d;
 const close=action('',()=>dismiss(),false,'close');close.setAttribute('aria-label',L('Zatvori','Close'));
 const title=el('h2','',t);title.id='d-title';d.setAttribute('aria-labelledby',title.id);
 const content=stack(),foot=tools(),error=el('p','d-error');error.setAttribute('role','alert');
 d.append(wrap('d-cardtop',title,close));if(sub)d.append(minor(sub));d.append(content,error,foot);
 d.addEventListener('cancel',e=>{e.preventDefault();dismiss();});
 app.append(d);d.showModal();return {d,content,foot,error,seq:serial};
}
const errors={
 POLL_CLOSED:['Anketa je već završena ili je povučena.','The poll has ended or was withdrawn.'],
 INVALID_POLL:['Provjeri trajanje i prijevode ankete.','Check the poll duration and translations.'],
 INVALID_POLL_CHOICES:['Provjeri odgovore. Svaki mora biti različit.','Enter distinct answers.'],
 STALE_RECORD:['Podaci su promijenjeni. Zatvori prozor i provjeri novo stanje.','Data changed. Close this window and check again.'],
 ACCESS_DENIED:['Nemaš ovlasti za ovu radnju.','Action unavailable for this account.'],
 STUDENT_NOT_AVAILABLE:['Provjeri studentski račun.','Check the student account.'],
 OUTSTANDING_ACTIVITIES:['Student još ima zaduženja. Zadrži domsku na recepciji.','The student has outstanding items. Keep the card at reception.'],
 ROOM_OCCUPIED:['Veselica je u međuvremenu zauzeta.','The room has just been taken.'],
 INSUFFICIENT_STOCK:['Nema dovoljno slobodnih primjeraka.','Not enough units available.'],
 LOAN_OUTSIDE_OPENING_HOURS:['Posudba je izvan radnog vremena.','Outside borrowing hours.'],
 OVERLAPPING_CLOSURE:['Zatvaranja se preklapaju. Odaberi drugo vrijeme.','Closures overlap. Choose another time.'],
 CLOSURE_NOT_ALLOWED:['Za ovu aktivnost nije dopušteno zatvaranje.','Closures are disabled for this activity.'],
 INVALID_CLOSURE:['Provjeri datum, vrijeme i odabrane aktivnosti.','Check times and selected activities.'],
 NOTE_EXISTS:['Ova je bilješka već aktivna.','This note is already open.'],
 NOTES_FULL:['Zatvori jednu od 50 otvorenih bilješki.','Complete one of the 50 current notes.']
};
function errorText(e){
 const msg=e?.message||'',code=msg.split(':')[0];
 if(errors[code])return L(...errors[code]);
 if(code==='CLOSURE_CONFLICTS')return L('Postoje aktivni ili rezervirani termini. Broj sukoba · ','Active or reserved sessions conflict · ')+(msg.match(/\d+/)?.[0]||'—');
 if(/NOT_OPEN|NOT_ACTIVE|STALE|NOT_FOUND|INVALID_STOCK|INVALID_QUANTITY/.test(code))return L(...errors.STALE_RECORD);
 if(/CLOSED|CLOSURE|OUTSIDE/.test(code))return L('Aktivnost je zatvorena. Provjeri raspored.','Activity closed. Check the schedule.');
 return L('Nema potvrde spremanja. Zatvori prozor i provjeri stanje prije novog pokušaja.','Save not confirmed. Close this window and check the record before retrying.');
}
function submit(m,t,build){
 const submitBtn=action(t,async()=>{
  if(dialog!==m.d||!guard(m.seq))return;
  m.error.textContent='';
  if(navigator.onLine===false||window.DormsyConnection?.offline){m.error.textContent=L('Nema veze.','Offline.');return;}
  const op=build();if(typeof op==='string'){m.error.textContent=op;return;}if(!op)return;
  busy=true;
  const fields=Array.from(m.d.querySelectorAll('button,input,textarea,select')).filter(x=>!x.disabled);fields.forEach(x=>x.disabled=true);
  submitBtn.setAttribute('aria-busy','true');let result;
  try{result=await timed(()=>client.rpc(op.name,op.args),22000);}catch(error){result={error};}
  finally{busy=false;fields.forEach(x=>x.disabled=false);submitBtn.removeAttribute('aria-busy');}
  if(!guard(m.seq)||dialog!==m.d)return;
  if(!result||result.error||result.data==null||result.data===false){
   m.error.textContent=errorText(result?.error);submitBtn.disabled=true;wire?.request('sync');return;
  }
  dismiss();toast(op.done||L('Spremljeno.','Saved.'));
  if(op.after)op.after(result.data);void reload('sync');
 },true);
 m.foot.append(action(L('Odustani','Cancel'),()=>dismiss()),submitBtn);return submitBtn;
}
function confirmOp(title,copy,button,op,physical){
 const m=modal(title,copy),c=physical?check(physical):null;
 if(c)m.content.append(c.node);
 submit(m,button,()=>c&&!c.x.checked?L('Potvrdi fizičku primopredaju.','Confirm physical handover.'):op);
}

// Scoped reads. Keep paging costs bounded and never expose an unfiltered roster through the picker.
async function allRows(table,cols,filter,valid){
 const data=[];
 for(let i=0;i<20;i++){
  if(valid&&!valid())return {error:true};
  const r=await query(table,cols,q=>filter(q).order('id').range(i*200,i*200+199));
  if(!ok(r))return {error:true};
  data.push(...r.data);if(r.data.length<200)return {data};
 }
 return {error:true};
}
async function names(rows,valid){
 const ids=[...new Set(rows.map(r=>r.student_id).filter(uuid))],map=new Map();
 for(let i=0;i<ids.length;i+=75){
  if(!valid())return map;
  const r=await query('profiles','id,first_name,last_name,card_number,pavilion,room_number',q=>q.in('id',ids.slice(i,i+75)));
  if(ok(r))for(const p of r.data)map.set(p.id,p);
 }
 return map;
}
function picker(m,choose){
 let person=null,timer,ticket=0;
 const find=input('search',searchHint()),results=stack(),area=stack(field(L('Student','Student'),find),results);
 m.content.append(area);
 const set=p=>{person=p;choose?.(p);};
 find.oninput=()=>{
  const text=find.value.trim(),n=++ticket;set(null);clearTimeout(timer);results.replaceChildren();
  if(!text)return;
  timer=setTimeout(async()=>{
   if(dialog!==m.d||!guard(m.seq))return;
   const r=await rpc('igk_desk_students',{p_search:text,p_active:true,p_skip:0});
   if(!guard(m.seq)||dialog!==m.d||ticket!==n)return;
   if(!ok(r))return empty(results,L('Pretraga nije dostupna.','Search unavailable.'));
   if(!r.data.length)return empty(results,L('Nema aktivnog studenta.','No active student.'));
   for(const p of r.data.slice(0,6)){
    const b=action(full(p),()=>{ticket++;find.value=full(p);set(p);results.replaceChildren(tag([full(p),detail(p)].filter(Boolean).join(' · '),'good'));});
    b.classList.add('d-result');b.append(minor(detail(p)));results.append(b);
   }
   if(r.data.length>6)results.append(minor(L('Za ostale rezultate preciziraj pretragu.','Narrow your search for more matches.')));
  },260);
 };
 find.focus();return ()=>person;
}
function signature(){
 let last='';
 return (data,draw)=>{const s=JSON.stringify(data);if(s!==last){draw();last=s;}};
}
function pager(where,offset,more,go){
 const back=action(L('Prethodno','Previous'),()=>go(offset-25)),next=action(L('Sljedeće','Next'),()=>go(offset+25));
 back.disabled=offset===0;next.disabled=!more;
 if(offset||more)where.append(tools(back,tag(L('Stranica ','Page ')+(offset/25+1)),next));
}
function setMode(){
 let dark=false;try{dark=localStorage.getItem('dom-app-login-theme')==='dark';}catch{}
 document.documentElement.dataset.theme=dark?'dark':'light';
}
function header(){
 const home=view==='reception',nav=$('actions');
 setMode();nav.replaceChildren();put('res',L('Recepcija','Reception')+' · IGK');
 const captions={
  reception:[dateFmt(wall().date,{dateStyle:'full'})+' · '+full(account)],
  laundry:['Pregled termina i kvarova perilica','Washer schedules and outages'],
  dryers:['Pregled termina i kvarova sušilica','Dryer schedules and outages'],
  playstation:['Ulaz i izlaz evidentiraju se uz domsku iskaznicu.','Record visits using the residence card.'],
  sports:['Posudba, povrat i oštećenja','Loans, returns and damage'],
  games:['Posudba, povrat i oštećenja','Loans, returns and damage'],
  students:['Za uplatu smještaja pronađi studenta i odaberi „Računi”.','Find a student and select Invoices to record a housing payment.'],
  custody:['Domska se vraća nakon zatvaranja svih zaduženja.','Return the residence card once all obligations are cleared.'],
  stats:['Broj termina, ulazaka, posudbi i povrata u IGK-u','Slots, visits, equipment and returns at IGK'],
  board:['Objave su vidljive studentima IGK-a.','Posts are visible to IGK students.'],
  issues:['Od zaprimanja do rješavanja','From receipt to resolution'],
  closures:['Pregled za odabranih sedam dana · Europe/Zagreb','Seven-day schedule · Europe/Zagreb'],
  settings:['Vrijeme se računa prema lokalnom vremenu u Rijeci.','Times follow the local time in Rijeka.'],
  menza:['Današnji jelovnici Studentskog centra Rijeka','Daily Student Centre Rijeka menus']
 };
 const cap=captions[view];put('caption',cap.length===1?cap[0]:L(...cap));document.querySelector('h1').textContent=label(view);document.title='Dormsy | '+label(view);
 if(!home)nav.append(jump('reception',L('Početna','Home'),'home'));
 const langControl=window.DORM_I18N.languageControl(),dark=document.documentElement.dataset.theme==='dark';
 const theme=action('',()=>{try{localStorage.setItem('dom-app-login-theme',dark?'light':'dark');}catch{}header();},false,dark?'sun':'moon');
 theme.setAttribute('aria-label',L('Promijeni temu','Change theme'));nav.append(langControl,theme);
 if(home)nav.append(action(L('Odjava','Sign out'),logout,false,'exit'));
}
const scopes={
 reception:['laundry','dryers','playstation','sports','games','issues','cards','students','board','schedule','notes'],
 stats:['laundry','dryers','playstation','sports','games','issues','cards','students','schedule'],
 students:['students','cards','sports','games','playstation','laundry','dryers','rent'],
 custody:['cards','sports','games','playstation','students'],
 playstation:['playstation','students','cards','schedule'],
 sports:['sports','students','schedule','cards'],games:['games','students','schedule','cards'],
 laundry:['laundry','schedule','students'],dryers:['dryers','schedule','students'],
 issues:['issues','students'],board:['board','polls'],closures:['schedule'],settings:['schedule'],menza:['menus']
};
function connectDesk(){
 const seq=serial,valid=()=>guard(seq)&&!stopped&&!document.hidden;
 let stopped=false,channels=[],run=0,connected=false,retries=0,connecting=false,leave=Promise.resolve(),backoff,flush,next=0,poll,scan,last=wall(),dirty=new Set();
 let resolveFirst,started=false;
 const first=new Promise(ok=>{resolveFirst=ok;});
 const wantsGym=['reception','stats','students','custody','closures'].includes(view);
 const plans=[['dom:v1:igk:reception',scopes[view]]];
 if(wantsGym)plans.push(['dom:v1:igk:gym:staff',['bookings','key','custody','operations','closures','rules']]);
 const state=key=>{const b=$('stream');b.dataset.state=key;b.textContent=L(...({joining:['Spajanje…','Connecting…'],live:['Uživo','Live'],fallback:['Periodička provjera','Periodic checks'],offline:['Nema veze','Offline']})[key]);};
 function request(k){
  if(!valid())return;dirty.add(k);
  if(!flush)flush=setTimeout(drain,Math.max(next-Date.now(),220+Math.random()*240));
 }
 async function drain(){
  flush=null;if(!valid()||!dirty.size||navigator.onLine===false)return;
  // Only refresh a visible invoice dialog. Never replace a payment confirmation with an unrelated list.
  if(view==='students'&&!busy){
   const due=dirty.delete('rent');
   if(dialog?.rentRefresh&&(due||dirty.has('sync')||dirty.has('check')||dirty.has('students'))){
    dirty.delete('check');dirty.delete('sync');
    // Keep the search current once the user closes the dialog.
    if(dirty.delete('students'))dirty.add('roster');
    next=Date.now()+1400;
    await dialog.rentRefresh();
    if(!valid())return;
   }
   if(!dirty.size)return;
  }
  if(dialog||busy||refreshing||machine?.locked()||document.querySelector('dialog[open]')){flush=setTimeout(drain,500);return;}
  const changes=new Set(dirty);dirty.clear();next=Date.now()+1400;
  await reload(changes);
 }
 function drop(){
  run++;connected=false;connecting=false;clearTimeout(backoff);
  const old=channels;channels=[];
  leave=Promise.allSettled([leave,...old.map(r=>Promise.resolve().then(()=>client.removeChannel(r.channel)))]);
 }
 function retry(){
  if(!valid())return;drop();state(navigator.onLine===false?'offline':'fallback');
  if(navigator.onLine!==false)backoff=setTimeout(join,Math.min(60000,3000*2**Math.min(retries++,5))+Math.random()*1500);
 }
 async function join(){
  if(!valid()||connecting||connected)return;
  if(navigator.onLine===false){state('offline');return;}
  const id=++run;connecting=true;state('joining');
  try{
   await leave;if(!valid()||id!==run)return;
   await timed(()=>client.realtime.setAuth(),6000);
   if(!valid()||id!==run)return;
   backoff=setTimeout(()=>{if(valid()&&id===run&&!connected)retry();},11000);
   for(const [topic,allowed] of plans){
    const channel=client.channel(topic,{config:{private:true}}),rec={channel,ok:false};channels.push(rec);
    channel.on('broadcast',{event:'invalidate'},msg=>{
      const k=msg?.payload?.scope;if(valid()&&id===run&&allowed.includes(k))request(k);
    }).subscribe(s=>{
     if(id!==run||!valid())return;
     if(s==='SUBSCRIBED'){
      rec.ok=true;
      if(channels.length===plans.length&&channels.every(r=>r.ok)){
       connected=true;connecting=false;clearTimeout(backoff);retries=0;state('live');if(started)request('sync');else resolveFirst();
      }
     }else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(s))retry();
    });
    if(id!==run)return;
   }
  }catch{if(valid()&&id===run)retry();}
 }
 function tick(){
  if(!valid())return;
  poll=setTimeout(()=>{if(navigator.onLine!==false)request('check');tick();},(connected?65000:19000)+Math.random()*5000);
 }
 const online=()=>{if(!valid())return;drop();void join();request('sync');};
 function stop(){
  stopped=true;resolveFirst();drop();clearTimeout(poll);clearTimeout(flush);clearInterval(scan);
  window.removeEventListener('offline',retry);window.removeEventListener('online',online);
 }
 window.addEventListener('offline',retry);window.addEventListener('online',online);
 scan=setInterval(()=>{if(valid()){const now=wall();if(now.date!==last.date){header();request('sync');}else if(Math.floor(now.minute/30)!==Math.floor(last.minute/30))request('clock');last=now;}},6500);
 return {request,stop,redraw:()=>state(connected?"live":connecting?"joining":"fallback"),async begin(){tick();void join();await Promise.race([first,new Promise(ok=>setTimeout(ok,600))]);started=true;}};
}


function metrics(root,items){
 root.replaceChildren();
 for(const [k,t,v,sub,glyph] of items){
  const a=link('d-metric','',path(k));
  a.append(wrap('d-between',el('span','',t),icon(glyph||k)),el('strong','',v??'—'),minor(sub));root.append(a);
 }
}
function addNote(){
 const m=modal(L('Bilješka za smjenu','Shift note'),L('Vidljiva recepciji IGK-a do zatvaranja. Izostavi osobne podatke.','Visible to IGK reception until completed. Omit personal details.'));
 const body=input('textarea',L('Npr. Provjeriti je li serviser vratio ključ.','e.g. Check that the technician returned the key.'),500);
 m.content.append(field(L('Poruka','Message'),body));body.focus();
 submit(m,L('Dodaj bilješku','Add note'),()=>body.value.trim()?{name:'igk_desk_note',args:{p_content:body.value.trim(),p_close:null}}:L('Upiši poruku.','Enter a message.'));
}
function dashboard(){
 bar.append(jump('students',L('Pronađi studenta','Find student'),'students'),jump('custody',L('Razduži iskaznicu','Return card'),'custody',true));
 const numbers=wrap('d-metrics'),cols=wrap('d-cols'),a=stack(),b=stack();host.append(numbers,cols);cols.append(a,b);
 const current=card(a,L('Aktivnosti','Activities'),'',jump('stats',label('stats'),'stats'));
 const tiles=wrap('d-tiles');current.append(tiles);
 const elements={};
 for(const k of activities){
  const tile=link('d-tile','',path(k)),small=el('span','d-state','…');
  tile.dataset.icon=k;elements[k]=small;tile.append(wrap('d-between',wrap('d-symbol',icon(k)),icon('next')),el('strong','',label(k)),small);tiles.append(tile);
 }
 const attention=card(b,L('Za provjeru','Needs attention'),'issues'),inbox=stack();attention.append(inbox);
 const book=card(b,L('Smjenske bilješke','Shift notes'),'notes',action(L('Dodaj','Add'),addNote,false,'plus'));
 const notes=stack();book.append(notes);
 const shortcuts=card(a,L('Organizacija doma','Residence management'));
 shortcuts.classList.add('d-organize');
 for(const k of ['closures','board','menza']){
  const j=link('d-short','',path(k));j.append(icon(k),el('strong','',label(k)),icon('next'));shortcuts.append(j);
 }
 let dashSig=signature();
 return async(valid,changes)=>{
  const all=changes.has('sync')||changes.has('check')||changes.has('clock')||changes.has('schedule');
  const jobs=[];
  if(all||changes.has('notes'))jobs.push(rpc('igk_desk_notes').then(r=>{
   if(!valid())return;notes.replaceChildren();
   if(!ok(r))return failed(notes);
   if(!r.data.length)empty(notes,L('Nema otvorenih bilješki.','No pending notes.'));
   for(const x of r.data)row(notes,x.content,(x.author||L('Recepcija','Reception'))+' · '+stamp(x.created_at),action(L('Gotovo','Done'),()=>confirmOp(L('Zatvori bilješku?','Complete note?'),x.content,L('Označi kao gotovo','Mark done'),{name:'igk_desk_note',args:{p_close:x.id,p_content:null}})));
  }));
  for(const k of ['laundry','dryers'])if(all||changes.has(k))jobs.push(machineSummary(k).then(s=>{if(valid())elements[k].textContent=s.text;}));
  if(all||[...changes].some(k=>!['notes','board'].includes(k)))jobs.push((async()=>{
   const [r,closures,events]=await Promise.all([rpc('igk_desk_overview',{p_day:wall().date}),rpc('activity_closure_schedule',{p_from:wall().date,p_through:wall().date}),rpc('igk_gym_desk_events')]);
   if(!valid())return;
   const o=r.data;if(!o?.issues){dashSig=signature();numbers.replaceChildren();inbox.replaceChildren();failed(inbox);for(const k of activities.slice(2))elements[k].textContent='—';return;}
   const shut=new Set((closures.data||[]).filter(x=>Date.parse(x.starts_at)<=Date.now()&&Date.parse(x.ends_at)>Date.now()).map(x=>x.activity_code));
   const alerts=events.data?.events||[],wait=events.data?.waiting?.length||0;
   dashSig([o,[...shut],alerts,wait,!!events.error,!!closures.error],()=>{
    metrics(numbers,[
     ['custody',label('custody'),o.cards,L('Na recepciji','At reception')],
     ['issues',label('issues'),o.issues.open,L('Otvoreno','Open')],
     ['custody',L('Zaduženi predmeti','Items on loan'),o.loans.sportsOpen+o.loans.gamesOpen,L('Oprema i igre','Equipment and games'),'items'],
     ['students',label('students'),o.students,L('Aktivni računi','Active accounts')]
    ]);
    elements.gym.textContent=o.inside+' / 6 '+L('u teretani','inside');
    elements.playstation.textContent=o.room?L('Zauzeto','Occupied'):shut.has('playstation')?L('Zatvoreno','Closed'):L('Bez posjeta','No active visit');
    for(const k of ['sports','games'])elements[k].textContent=shut.has(k)?L('Zatvoreno','Closed'):L('Posuđeno · ','On loan · ')+o.loans[k+'Open'];
    inbox.replaceChildren();
    const alert=(key,text,num)=>{if(!num)return;const j=link('d-short','',path(key));j.append(el('strong','',text),tag(num,'warm'),icon('next'));inbox.append(j);};
    alert('gym',L('Čekaju ulazak','Waiting for entry'),wait);
    alert('gym',L('Upozorenja teretane','Gym alerts'),alerts.length);
    alert('issues',L('Nove prijave','New reports'),o.issues.received);
    alert('stats',L('Kvarovi uređaja danas','Machine faults today'),o.faults);
    alert('stats',L('Prijave oštećenja','Damage reports'),o.damaged);
    alert('closures',L('Trenutna zatvaranja','Current closures'),shut.size);
    if(events.error||closures.error)inbox.append(minor(L('Dio upozorenja nije dostupan.','Some alerts are unavailable.')));
    if(!inbox.childElementCount)empty(inbox,L('Nema novih upozorenja.','No new alerts.'));
   });
  })());
  await Promise.all(jobs);
 };
}
function statsPage(){
 const today=wall().date,d=dateInput(today,add(today,-366),add(today,30));
 const body=stack();host.append(body);
 bar.append(field(L('Datum','Date'),d),action(L('Danas','Today'),()=>{d.value=wall().date;reload('sync');}));
 d.onchange=()=>{if(d.value&&d.checkValidity())reload('sync');};
 return async valid=>{
  if(!d.value||!d.checkValidity())return;
  const day=d.value;
  const r=await rpc('igk_desk_overview',{p_day:day});if(!valid()||day!==d.value)return;
  body.replaceChildren();const x=r.data;if(!x?.issues)return failed(body);
  const a=card(body,dateFmt(day,{dateStyle:'full'}),'stats');
  function lines(where,items){for(const [k,t,n] of items){const j=link('d-short','',path(k));j.append(el('strong','',t),tag(n),icon('next'));where.append(j);}}
  const grid=wrap('d-half',stack(),stack());a.append(grid);
  lines(grid.children[0],[
   ['laundry',L('Pranje · termini po 30 min','Laundry · 30-min slots'),x.machines.laundry],
   ['dryers',L('Sušenje · termini po 30 min','Dryers · 30-min slots'),x.machines.dryers],
   ['laundry',L('Otkazani termini uređaja','Cancelled machine slots'),x.machines.cancelled],
   ['gym',L('Teretana · rezervirano bez ulaska','Gym · booked without entry'),x.gym.booked],
   ['gym',L('Teretana · evidentirani ulasci','Gym · confirmed entries'),x.gym.arrived],
   ['gym',L('Teretana · nedolasci','Gym · no-shows'),x.gym.missed],
   ['playstation',L('Veselica · ulasci','Veselica · entries'),x.visits]]);
  lines(grid.children[1],[
   ['sports',L('Izdani komadi opreme','Equipment units issued'),x.loans.sports],
   ['games',L('Izdane igre','Games issued'),x.loans.games],
   ['custody',L('Vraćeni predmeti','Items returned'),x.returns],
   ['custody',L('Vraćene domske','Cards returned'),x.cardsBack],
   ['issues',L('Zaprimljene prijave','Reports submitted'),x.issues.created],
   ['issues',L('Riješene prijave','Reports resolved'),x.issues.resolved]]);
  const now=card(body,L('Trenutno stanje','Current status'),'home');
  lines(now,[['custody',L('Iskaznice na recepciji','Cards at reception'),x.cards],['issues',L('Otvorene prijave','Open issues'),x.issues.open],['sports',L('Neriješena oštećenja opreme i igara','Pending equipment and game damage reports'),x.damaged],['laundry',L('Kvarovi perilica i sušilica danas','Washer and dryer outages today'),x.faults]]);
  now.append(tools(...['laundry','dryers','sports','games'].map(k=>jump(k))));
 };
}


const canRelease=x=>x?.status==='ready'&&Number(x.outstanding_units)===0&&Array.isArray(x.obligations)&&x.obligations.length===0&&uuid(x.custody_id);
function release(x){
 if(!canRelease(x))return;
 confirmOp(L('Vrati domsku iskaznicu','Return residence card'),[full(x),detail(x),L('Preuzeta ','Held since ')+stamp(x.opened_at)].join(' · '),
 L('Evidentiraj povrat','Record return'),{name:'return_residence_card',args:{p_custody_id:x.custody_id,p_physical_confirmed:true},done:L('Povrat domske je evidentiran.','Residence card return recorded.')},
 L('Provjerio/la sam identitet i fizički vratio/la domsku studentu.','I verified the student and handed back the residence card.'));
}
function showCard(where,x){
 const section=stack(),free=canRelease(x);section.classList.add('d-custody');where.append(section);
 const who=full(x),desc=[detail(x),stamp(x.opened_at)].filter(Boolean).join(' · ');
 row(section,who,desc,tag(x.needs_verification?L('Provjeri lokaciju','Verify location'):L('Na recepciji','At reception')),free?action(L('Vrati domsku','Return card'),()=>release(x),true):tag(L('Zaduženo · ','Outstanding · ')+x.outstanding_units,'warm'));
 for(const item of x.obligations||[]){
  const k=item.activity_code==='gym_key'?'gym':item.activity_code;
  const title=(lang()==='en'?item.label_en:item.label_hr)||label(k);
  const control=['games','sports'].includes(k)&&uuid(item.source_id)?
   action(L('Povrat predmeta','Return item'),()=>returnLoan(k,{id:item.source_id,remaining:item.remaining,student_id:x.student_id},title,x)):
   k==='playstation'&&uuid(item.source_id)?action(L('Izlazak','Check out'),()=>leaveRoom({id:item.source_id,student_id:x.student_id},x)):jump(k,L('Otvori','Open'));
  row(section,title+' × '+item.remaining,item.started_at?stamp(item.started_at):'',control);
 }
}
async function offerCard(student){
 const seq=serial,r=await rpc('card_custody_overview');
 if(!guard(seq)||dialog)return;
 const x=r.data?.find(v=>v.student_id===student);
 if(!ok(r)||!x){toast(L('Provjeri domsku u pregledu iskaznica.','Check the card in Residence cards.'),true);return;}
 if(canRelease(x))release(x);
 else toast(L('Povrat evidentiran. Domska ostaje do razduženja ostalih aktivnosti.','Return recorded. Keep the card until other obligations are cleared.'));
}
function custodyPage(){
 const area=card(host,L('Otvorene iskaznice','Open cards'),'custody'),q=input('search',searchHint());
 const filter=choices([['all',L('Sve iskaznice','All cards')],['ready',L('Za povrat','Ready for return')],['held',L('Sa zaduženjima','With obligations')],['check',L('Potrebna provjera','Verify location')]]);
 filter.setAttribute('aria-label',L('Stanje iskaznice','Card status'));
 const list=stack(),totals=tools();area.append(tools(q,filter),totals,list);let data=null,offset=0;
 function draw(){
  list.replaceChildren();totals.replaceChildren();if(!data)return failed(list);
  const a=data.filter(x=>byPerson(q.value,x,...(x.obligations||[]).map(b=>b.label_hr))&&(filter.value==='all'||(filter.value==='check'?x.needs_verification:filter.value===x.status)));
  totals.append(tag(L('Otvoreno · ','Open · ')+data.length),tag(L('Za povrat · ','Ready · ')+data.filter(canRelease).length,'good'));
  if(offset>=a.length)offset=0;
  a.slice(offset,offset+25).forEach(x=>showCard(list,x));
  if(!a.length)empty(list,L('Nema iskaznica za odabrani prikaz.','No matching cards.'));
  pager(list,offset,a.length>offset+25,n=>{offset=n;draw();});
 }
 q.oninput=filter.onchange=()=>{offset=0;draw();};
 return async valid=>{
  const r=await rpc('card_custody_overview');if(!valid())return;
  data=ok(r)?r.data:null;
  if(data?.length){const map=await names(data,valid);if(!valid())return;data=data.map(x=>({...map.get(x.student_id),...x}));}
  draw();
 };
}
// Only the selected resident's issued invoices. Payment state always comes from the server.
function openRent(p){
 if(!p?.active||!uuid(p.id))return;
 const m=modal(L('Računi za smještaj','Accommodation invoices'));
 if(!m)return;
 m.d.classList.add('rpay');
 const valid=()=>dialog===m.d&&guard(m.seq)&&m.d.open;
 const identity=wrap('d-copy',el('strong','',full(p)),minor(detail(p)||L('Provjeri identitet studenta prije uplate.','Verify the student’s identity before recording payment.')));
 const status=minor(''),items=stack();
 status.setAttribute('role','status');status.classList.add('rp-status');
 m.content.append(identity,status,items);
 const money=c=>new Intl.NumberFormat(L('hr-HR','en-IE'),{style:'currency',currency:'EUR'}).format(c/100);
 const method=k=>k==='bank'?L('Banka','Bank transfer'):k==='cash'?L('Gotovina','Cash'):L('Kartica','Card');
 const refresh=action(L('Osvježi','Refresh'),()=>read(true),false,'refresh');
 m.foot.append(refresh,action(L('Zatvori','Close'),()=>dismiss()));
 let bills=[],signature='',token=0,selection=null;
 function tell(t='',bad=false){
  status.textContent=t;status.classList.toggle('rp-alert',bad);
 }
 function bill(x){
  const period=dateFmt(x.start,{month:'long',year:'numeric'});
  const name=el('strong','rp-period',period.charAt(0).toLocaleUpperCase(L('hr','en'))+period.slice(1));
  const top=wrap('rp-head',name,el('strong','rp-amount',money(x.cents)));
  const info=minor(L('Br. ','No. ')+x.number+' · '+L('Rok ','Due ')+dateFmt(x.due));
  const box=wrap('rp-bill',top,info);
  if(x.test)box.append(tag(L('TEST · Bez stvarne naplate','TEST · No real payment'),'warm'));
  box.append(tag(x.paid_at?L('Plaćeno','Paid'):L('Bez evidentirane uplate','No payment recorded'),x.paid_at?'good':'warm'));
  return box;
 }
 function showList(){
  selection=null;items.replaceChildren();
  if(!bills.length){empty(items,L('Student nema dostavljenih računa za smještaj.','No accommodation invoices have been delivered.'));return;}
  for(const x of bills){
   const box=bill(x);
   if(x.paid_at){
    const source=x.recorded_role==='admin'?L('Administracija','Administration'):L('Recepcija','Reception');
    box.append(minor(method(x.method)+' · '+(x.bank_date?dateFmt(x.bank_date):stamp(x.paid_at))+' · '+source));
   }else{
    const options=wrap('rp-options');
    for(const k of ['cash','card']){
     const b=action(method(k),()=>choose(x,k));
     b.prepend(icon(k==='cash'?'banknote':'bankcard'));
     options.append(b);
    }
    box.append(options);
   }
   items.append(box);
  }
  items.append(minor(L('Uplate preko banke potvrđuje administracija.','Bank transfers are confirmed by administration.')));
 }
 function choose(x,k){
  if(!valid()||!bills.includes(x)||x.paid_at)return;
  selection={x,k};tell();
  const box=bill(x);
  const title=el('strong','rp-question',method(k)+' · '+money(x.cents));
  const note=minor(x.test?L('Probna uplata. Ne primaj novac i ne koristi POS uređaj.','Test only. Do not collect cash or use a payment terminal.'):k==='cash'?
   L('Potvrdi tek kad primiš puni iznos u gotovini.','Confirm only after receiving the full amount in cash.'):
   L('Potvrdi tek kad POS uređaj odobri plaćanje. Dormsy samo bilježi uplatu.','Confirm only after POS approval. Dormsy only records the payment.'));
  const cancel=action(L('Odustani','Cancel'),()=>{showList();refresh.focus();});
  const save=action(L('Potvrdi uplatu','Confirm payment'),()=>pay(x,k),true);
  box.append(wrap('rp-confirm',title,note,wrap('rp-options',cancel,save)));
  items.replaceChildren(box);m.d.scrollTop=0;cancel.focus({preventScroll:true});
 }
 function isBill(x){
  return x&&uuid(x.id)&&typeof x.number==='string'&&Number.isSafeInteger(x.cents)&&x.cents>0
   &&dateRE.test(x.start)&&dateRE.test(x.due)
   &&((x.paid_at===null&&x.method===null)||(Number.isFinite(Date.parse(x.paid_at))&&(['cash','card'].includes(x.method)||(x.method==='bank'&&dateRE.test(x.bank_date)))));
 }
 async function read(force=false){
  if(!valid()||busy)return;
  const n=++token;
  refresh.disabled=true;
  const r=await rpc('igk_rent_desk',{p_student:p.id});
  if(!valid()||n!==token)return;
  refresh.disabled=false;
  if(!ok(r)||!r.data.every(isBill)){
   bills=[];signature='';selection=null;
   items.replaceChildren(minor(r.error?.message==='STUDENT_NOT_AVAILABLE'?
    L('Student više nije aktivan u IGK-u.','Student no longer active at IGK.'):
    L('Nije moguće provjeriti račune. Osvježi prije naplate.','Could not check invoices. Refresh before accepting payment.')));
   return;
  }
  const key=JSON.stringify(r.data);
  if(!force&&key===signature)return;
  const before=selection;bills=r.data;signature=key;
  if(before){
   const same=bills.find(x=>x.id===before.x.id);
   if(same&&JSON.stringify(same)===JSON.stringify(before.x))return;
   tell(same?.paid_at?L('Uplata je već evidentirana. Nemoj ponovno naplatiti račun.','Already recorded. Do not collect again.'):
    L('Račun se promijenio. Ponovno provjeri podatke.','Invoice changed. Check the details again.'),true);
  }
  showList();
 }
 async function pay(x,k){
  if(busy||!valid()||selection?.x.id!==x.id||selection?.k!==k)return;
  if(navigator.onLine===false||window.DormsyConnection?.offline){
   tell(L('Nema veze. Provjeri stanje kad se veza vrati.','Offline. Check the status once reconnected.'),true);return;
  }
  const seq=++token;
  busy=true;m.d.setAttribute('aria-busy','true');
  const controls=[...m.d.querySelectorAll('button')];controls.forEach(b=>b.disabled=true);
  tell(L('Spremam uplatu…','Saving payment…'));
  let result;
  try{
   result=await timed(()=>client.rpc('igk_rent_pay',{p_id:x.id,p_student:p.id,p_actor:account.id,
    p_method:k,p_expected_cents:x.cents,p_confirmed:true}),22000);
  }catch(error){result={error};}
  finally{busy=false;m.d.removeAttribute('aria-busy');controls.forEach(b=>b.disabled=false);}
  if(!valid()||seq!==token)return;
  selection=null;signature='';items.replaceChildren();
  const v=result?.data;
  if(!result?.error&&v?.id===x.id&&v.cents===x.cents&&v.method===k&&v.paid_at){
   tell(L('Uplata evidentirana','Payment recorded')+' · '+method(k)+' · '+money(x.cents));
  }else{
   const code=result?.error?.message;
   tell(code==='RENT_ALREADY_PAID'?L('Račun je već plaćen. Nemoj ponovno naplatiti.','Already paid. Do not collect again.'):
    code==='RENT_CHANGED'?L('Račun je povučen ili promijenjen. Uplata nije upisana.','Invoice withdrawn or changed. Payment was not recorded.'):
    code==='ACCESS_DENIED'?L('Prijava je istekla ili nemaš ovlasti.','Session expired or access denied.'):
    L('Nema potvrde spremanja. Provjeri evidenciju i blagajnu. Nemoj ponovno naplatiti.','Save unconfirmed. Verify the record and till. Do not collect again.'),true);
  }
  await read(true);
 }
 items.append(minor(L('Učitavam račune…','Loading invoices…')));
 m.d.rentRefresh=read;void read();
}

async function studentDetail(p){
 const m=modal(full(p),detail(p)),d=wall().date;
 const valid=()=>dialog===m.d&&guard(m.seq);
 m.content.append(minor(L('Učitavanje…','Loading…')));
 const [held,gym,slots]=await Promise.all([rpc('card_custody_overview'),
  query('gym_bookings','booking_date,starts_at,ends_at,status',q=>q.eq('student_id',p.id).in('status',['booked','active']).gte('booking_date',d).order('starts_at').limit(8)),
  query('machine_reservations','activity_code,machine_number,booking_date,starts_at,slot_minute',q=>q.eq('student_id',p.id).is('cancelled_at',null).gte('booking_date',d).order('starts_at').limit(40))]);
 if(!valid())return;m.content.replaceChildren();
 const x=held.data?.find(x=>x.student_id===p.id);
 if(x)showCard(m.content,{...p,...x});else m.content.append(tag(ok(held)?L('Nema zadržane iskaznice','No card held'):L('Stanje iskaznice nepoznato','Card status unavailable')));
 const list=stack();m.content.append(el('h3','',L('Aktivni i sljedeći termini','Current and upcoming slots')),list);
 const a=[...(gym.data||[]).map(b=>({...b,activity_code:'gym'})),...(slots.data||[])].filter(b=>b.status==='active'||(b.ends_at?Date.parse(b.ends_at):Date.parse(b.starts_at)+1800000)>Date.now()).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at));
 for(const b of a.slice(0,12))row(list,label(b.activity_code)+(b.machine_number?' · '+b.machine_number:''),stamp(b.starts_at)+' – '+(b.ends_at?timeOf(b.ends_at):clock(b.slot_minute+30)),jump(b.activity_code,L('Otvori','Open')));
 if(!ok(gym)||!ok(slots))list.append(minor(L('Dio rezervacija nije dostupan.','Some bookings unavailable.')));
 else if(!a.length)empty(list,L('Nema termina.','No bookings.'));
 if(a.length>12)list.append(minor(L('Prikazano je prvih 12 termina.','Showing the first 12 slots.')));
 if(p.active)m.foot.append(action(L('Računi','Invoices'),()=>openRent(p),true,'invoice'));
 m.foot.append(jump('custody'),action(L('Zatvori','Close'),()=>dismiss()));
}
function studentPage(){
 const a=card(host,L('Evidencija studenata','Student records'),'students');
 const q=input('search',L('Ime, prezime, domska ili objekt-soba','Name, card or building-room')),filter=choices([['all',L('Svi studenti','All students')],['yes',L('Aktivni','Active')],['no',L('Neaktivni','Inactive')]]);
 filter.setAttribute('aria-label',L('Stanje profila','Profile status'));
 const list=stack();a.append(tools(q,filter),list);
 let offset=0,timer;
 function find(delay=0){
  clearTimeout(timer);offset=0;cycle++;list.replaceChildren(minor(L('Pretraživanje…','Searching…')));
  timer=setTimeout(()=>{if(q.isConnected)reload('search');},delay);
 }
 q.oninput=()=>find(280);filter.onchange=()=>find();
 return async valid=>{
  const r=await rpc('igk_desk_students',{p_search:q.value.trim(),p_skip:offset,p_active:filter.value==='all'?null:filter.value==='yes'});
  if(!valid())return;list.replaceChildren();if(!ok(r))return failed(list);
  if(!r.data.length)empty(list,L('Nema rezultata za ovaj upit.','No matching students.'));
  for(const p of r.data.slice(0,25))row(list,full(p),detail(p),tag(p.active?L('Aktivan','Active'):L('Neaktivan','Inactive'),p.active?'good':''),
    action(L('Detalji','Details'),()=>studentDetail(p)),
    p.active?action(L('Računi','Invoices'),()=>openRent(p),true,'invoice'):null);
  pager(list,offset,r.data.length>25,n=>{offset=n;reload('search');window.scrollTo(0,0);});
 };
}
function enterRoom(){
 const m=modal(L('Ulazak u Veselicu','Check in to Veselica')),selected=picker(m);
 const c=check(L('Domska iskaznica je na recepciji.','The residence card is at reception.'));m.content.append(c.node);
 submit(m,L('Potvrdi ulazak','Confirm entry'),()=>{
  if(!selected()||!c.x.checked)return L('Odaberi studenta i potvrdi preuzimanje domske.','Choose a student and confirm custody of their card.');
  return {name:'room_check_in',args:{p_student:selected().id,p_card_confirmed:true},done:L('Ulazak evidentiran.','Entry recorded.')};
 });
}
function leaveRoom(v,p){
 confirmOp(L('Zaključi posjet','End visit'),full(p)+' · '+detail(p),L('Potvrdi izlazak','Confirm check-out'),{name:'room_check_out',args:{p_visit:v.id},done:L('Izlazak evidentiran.','Check-out recorded.'),after:()=>offerCard(v.student_id)},L('Student je izašao i vratio zaduženu opremu Veselice.','The student has left and returned the room equipment.'));
}
function roomPage(){
 bar.append(jump('custody',label('custody'),'custody'));
 const area=card(host,L('Trenutni posjet','Current visit'),'playstation'),status=stack();area.append(status);
 const catalog=card(host,L('Igre za PS5','PS5 games'),'games'),q=input('search',L('Pronađi igru ili žanr','Search games and genres')),grid=wrap('d-grid');catalog.append(q,grid);
 let games=[];
 function draw(){
  grid.replaceChildren();
  for(const game of games.filter(x=>match(q.value,x.title,x.genre_hr,x.genre_en)))grid.append(wrap('d-mini',el('strong','',game.title),minor(lang()==='en'?game.genre_en:game.genre_hr)));
  if(!grid.childElementCount)empty(grid,L('Nema odgovarajućih igara.','No matching games.'));
 }
 q.oninput=draw;
 return async valid=>{
  const [r,visits,cat]=await Promise.all([rpc('room_availability'),query('room_visits','id,student_id,started_at',z=>z.eq('activity_code','playstation').is('ended_at',null)),query('room_game_catalog','title,genre_hr,genre_en,sort_order',z=>z.eq('activity_code','playstation').order('sort_order').limit(200))]);
  if(!valid())return;
  const n=await names(visits.data||[],valid);if(!valid())return;
  status.replaceChildren();
  if(!ok(visits))failed(status);
  else if(visits.data.length){
   const held=await rpc('card_custody_overview');if(!valid())return;
   for(const v of visits.data){
    const p=n.get(v.student_id),h=held.data?.find(x=>x.student_id===v.student_id);
    row(status,p?full(p):L('Provjeri identitet','Verify identity'),[detail(p),L('Ulazak ','Entry ')+stamp(v.started_at)].filter(Boolean).join(' · '),tag(h&&!h.needs_verification?L('Domska na recepciji','Card at reception'):L('Provjeri domsku','Check residence card'),'warm'),p?action(L('Izlazak','Check out'),()=>leaveRoom(v,p),true):jump('custody'));
   }
  }else if(!r.data?.[0])failed(status);
  else if(r.data[0].status==='free')row(status,L('Slobodno','Free'),L('Za ulazak preuzmi domsku iskaznicu.','Take the residence card before entry.'),action(L('Evidentiraj ulazak','Check in'),enterRoom,true,'plus'));
  else empty(status,r.data[0].status==='closed'?L('Prostor je zatvoren.','Room closed.'):L('Ulazak trenutačno nije moguć.','Entry currently unavailable.'));
  games=cat.data||[];if(ok(cat))draw();else failed(grid);
 };
}


const itemName=x=>lang()==='en'?x.name_en||x.name_hr:x.name_hr;
const available=x=>!!x?.is_open&&x.stock_confirmed&&Number.isInteger(x.available)&&x.available>0;
function lend(stock,initial){
 const m=modal(L('Nova posudba','New loan'),label(view));
 const selected=picker(m),basket=new Map(),lines=stack(),pick=choices(stock.filter(available).map(x=>[x.item_code,itemName(x)+' · '+x.available]),initial);
 const c=check(L('Domska iskaznica odabranog studenta je na recepciji.','The selected student’s residence card is at reception.'));
 function redraw(){
  lines.replaceChildren();
  for(const [code,x] of basket){
   const b=action('',()=>{basket.delete(code);redraw();},false,'close');b.setAttribute('aria-label',L('Ukloni','Remove')+' '+itemName(x.item));
   row(lines,itemName(x.item),L('Slobodno · ','Available · ')+x.item.available,x.input,b);
  }
  for(const option of pick.options)option.disabled=basket.has(option.value);
  const next=Array.from(pick.options).find(o=>!o.disabled);
  if(next)pick.value=next.value;pick.disabled=addButton.disabled=!next;
 }
 function include(){
  const item=stock.find(x=>x.item_code===pick.value);
  if(!available(item)||basket.has(item.item_code))return;
  const n=qty(Math.min(item.available,100));n.setAttribute('aria-label',itemName(item));
  basket.set(item.item_code,{item,input:n});redraw();
 }
 const addButton=action(L('Dodaj','Add'),include,false,'plus');
 pick.setAttribute('aria-label',L('Predmet','Item'));m.content.append(tools(pick,addButton),lines,c.node);if(initial)include();
 submit(m,L('Potvrdi posudbu','Confirm loan'),()=>{
  if(!selected())return L('Odaberi studenta s popisa.','Choose a student from the list.');
  if(!basket.size||!c.x.checked)return L('Dodaj predmet i potvrdi preuzimanje domske.','Add an item and confirm card custody.');
  const items=[];
  for(const [item_code,x] of basket){
   if(!x.input.checkValidity())return L('Provjeri količine.','Check quantities.');
   items.push({item_code,quantity:Number(x.input.value),expected:x.item.available});
  }
  return {name:'igk_desk_lend',args:{p_activity:view,p_student:selected().id,p_items:items,p_card_confirmed:true},done:L('Posudba evidentirana.','Loan recorded.')};
 });
}
function returnLoan(k,x,title,p){
 const m=modal(L('Povrat predmeta','Return items'),full(p)+' · '+detail(p)),units=qty(x.remaining,1,x.remaining);
 const damage=check(L('Svi primjerci iz ovog povrata su oštećeni.','All items in this return are damaged.'));
 m.content.append(el('strong','',title),field(L('Vraća se od ukupno ','Returning out of ')+x.remaining,units),damage.node,
 minor(L('Oštećene primjerke vrati zasebno. Oni se automatski izuzimaju iz posudbe.','Return damaged items separately. They are automatically taken out of circulation.')));
 submit(m,L('Potvrdi povrat','Confirm return'),()=>{
  if(!units.checkValidity())return L('Provjeri količinu.','Check quantity.');
  const n=Number(units.value);
  return {name:'igk_desk_return',args:{p_activity:k,p_loan:x.id,p_expected:Number(x.remaining),p_quantity:n,p_damaged:damage.x.checked},done:L('Povrat je evidentiran.','Return recorded.'),after:()=>{if(n===Number(x.remaining))void offerCard(x.student_id);}};
 });
}
function maintenance(x){
 const max=x.total-x.loaned,m=modal(L('Izvan uporabe','Out of service'),itemName(x));
 const n=qty(max,0,x.unavailable);
 m.content.append(minor(L('Upiši ukupan broj neispravnih primjeraka. Nakon popravka smanji taj broj.','Enter the total number of units out of service. Reduce it after repairs.')),field(L('Nedostupno od ','Unavailable out of ')+max,n));
 submit(m,L('Spremi stanje','Save status'),()=>!n.checkValidity()?L('Provjeri broj primjeraka.','Check quantity.'):
  {name:'igk_desk_unavailable',args:{p_activity:view,p_item:x.item_code,p_expected:x.unavailable,p_unavailable:Number(n.value)}});
}
function stockPage(){
 const issue=action(L('Nova posudba','New loan'),()=>lend(stock),true,'plus');issue.disabled=true;
 bar.append(jump('custody',label('custody'),'custody'),issue);
 const mode=tools(),q=input('search',L('Pretraži predmete','Search items')),a=card(host,L('Inventar','Inventory'),view);
 const filter=choices([['all',L('Sve','All')],['free',L('Dostupno','Available')],['bad',L('Izvan uporabe','Out of service')]]);
 filter.setAttribute('aria-label',L('Dostupnost','Availability'));
 const body=wrap('d-grid'),head=tools(q,filter),note=minor('');a.append(mode,head,note,body);
 let data=null,stock=[],tab='stock',offset=0;
 function draw(){
  body.replaceChildren();mode.replaceChildren();body.className=tab==='stock'?'d-grid':'d-list';filter.hidden=tab!=='stock';
  q.placeholder=tab==='stock'?L('Naziv predmeta','Item name'):L('Student, domska ili predmet','Student, card or item');
  q.setAttribute('aria-label',q.placeholder);
  const {inventory,loans,damage,people}=data;
  for(const [k,t] of [['stock',L('Stanje','Stock')],['loans',L('Za povrat','On loan')+' · '+(loans.data?.length??'—')],['damage',L('Oštećenja','Damage')+' · '+(damage.data?.length??'—')]]){
   const b=action(t,()=>{tab=k;q.value='';offset=0;draw();});b.setAttribute('aria-pressed',String(tab===k));mode.append(b);
  }
  note.textContent='';issue.disabled=!stock.some(available);
  if(tab==='stock'){
   if(!ok(inventory))return failed(body);
   if(stock.length&&!stock[0].is_open)note.textContent=L('Posudbe su zatvorene. Povrat je i dalje dostupan.','Lending is closed. Returns are still available.');
   for(const x of stock){
    if(!match(q.value,x.name_hr,x.name_en)||filter.value==='free'&&!available(x)||filter.value==='bad'&&!x.unavailable)continue;
    const known=x.stock_confirmed&&[x.total,x.loaned,x.unavailable,x.available].every(Number.isInteger);
    const v=wrap('d-mini',el('strong','',itemName(x)));
    if(known){
     v.append(tag(!x.is_open?L('Zatvoreno','Closed'):L('Slobodno ','Free ')+x.available+' / '+x.total,available(x)?'good':''),
      minor(L('Posuđeno ','On loan ')+x.loaned+L(' · Izvan uporabe ',' · Out of service ')+x.unavailable));
     const lendButton=action(L('Posudi','Lend'),()=>lend(stock,x.item_code),true);lendButton.disabled=!available(x);
     v.append(tools(lendButton,action(L('Ispravnost','Condition'),()=>maintenance(x))));
    }else v.append(minor(L('Zaliha nije potvrđena. Javi se administratoru.','Stock unconfirmed. Contact the administrator.')));
    body.append(v);
   }
  }else{
   const r=tab==='loans'?loans:damage;if(!ok(r))return failed(body);
   const name=code=>{const x=stock.find(y=>y.item_code===code);return x?itemName(x):code;};
   const matches=r.data.filter(x=>byPerson(q.value,people.get(x.student_id),name(x.item_code)));
   if(offset>=matches.length)offset=0;
   for(const x of matches.slice(offset,offset+25)){
    const p=people.get(x.student_id),title=name(x.item_code);
    if(tab==='loans')row(body,title+' × '+x.remaining,[p?full(p):L('Provjeri studenta','Verify student'),detail(p),stamp(x.started_at)].filter(Boolean).join(' · '),
     p?action(L('Povrat','Return'),()=>returnLoan(view,x,title,p),true):jump('custody'));
    else{
     const box=stack();row(box,title,[p?full(p):'',stamp(x.created_at)].filter(Boolean).join(' · '),action(L('Zaključi','Resolve'),()=>confirmOp(L('Zaključi prijavu?','Resolve report?'),L('Ako je predmet oštećen, prvo ga izuzmi iz uporabe u kartici Stanje. Zaključivanje prijave ne mijenja količine.','Set broken units out of service under Stock first. Resolving a report leaves quantities unchanged.'),L('Zaključi','Resolve'),{name:'loan_resolve_report',args:{p_activity:view,p_report:x.id}})));
     box.append(el('p','d-copytext',x.description));body.append(box);
    }
   }
   pager(body,offset,matches.length>offset+25,n=>{offset=n;draw();});
  }
  if(!body.childElementCount)empty(body,L('Nema zapisa za ovaj prikaz.','No matching records.'));
 }
 q.oninput=filter.onchange=()=>{offset=0;if(data)draw();};
 return async valid=>{
  const [inventory,loans,damage]=await Promise.all([
   rpc('loan_availability',{p_activity:view}),
   allRows('equipment_loans','id,student_id,item_code,remaining,started_at',z=>z.eq('activity_code',view).gt('remaining',0).order('started_at'),valid),
   allRows('loan_damage_reports','id,student_id,item_code,description,created_at',z=>z.eq('activity_code',view).is('resolved_at',null).order('created_at'),valid)
  ]);
  if(!valid())return;const people=await names([...(loans.data||[]),...(damage.data||[])],valid);
  if(!valid())return;data={inventory,loans,damage,people};stock=inventory.data||[];draw();
 };
}


const statuses=()=>({received:L('Zaprimljeno','Received'),reviewed:L('Pregledano','Reviewed'),progress:L('U rješavanju','In progress'),resolved:L('Riješeno','Resolved')});
const categories=()=>({laundry:label('laundry'),dryers:label('dryers'),room:L('Soba','Room'),internet:'Internet',veselica:'Veselica',sports:label('sports'),games:label('games'),common:L('Zajednički prostor','Common area'),other:L('Ostalo','Other')});
async function reportDetail(x,p){
 const m=modal(x.title,[p?full(p):'',detail(p),x.location,stamp(x.created_at)].filter(Boolean).join(' · '));
 const states=statuses(),next={received:'reviewed',reviewed:'progress',progress:'resolved'}[x.status],history=stack();
 m.content.append(tag(states[x.status]),el('p','d-copytext',x.description),el('h3','',L('Tijek prijave','Progress')),history);
 if(next){
  const n=input('textarea',L('Neobavezna napomena vidljiva podnositelju','Optional note visible to the reporter'),1000);
  m.content.append(field(L('Napomena uz promjenu','Update note'),n));
  submit(m,L('Nastavi · ','Move to · ')+states[next],()=>({name:'advance_issue_status',args:{p_issue:x.id,p_expected:x.status,p_next:next,p_note:n.value.trim()},done:L('Status je promijenjen.','Status updated.')}));
 }else m.foot.append(action(L('Zatvori','Close'),()=>dismiss()));
 const h=await query('issue_status_history','status,changed_at,note',q=>q.eq('issue_id',x.id).order('changed_at'));
 if(!guard(m.seq)||dialog!==m.d)return;
 if(!ok(h))empty(history,L('Povijest nije dostupna.','History unavailable.'));
 else for(const e of h.data)row(history,states[e.status],stamp(e.changed_at)+(e.note?' · '+e.note:''));
}
function issuesPage(){
 const area=card(host,L('Prijave studenata','Student reports'),'issues');
 const q=input('search',L('Student, lokacija ili naslov','Student, location or title')),filter=choices([['open',L('Neriješene','Open')],...Object.entries(statuses())]);
 const category=choices([['',L('Sve kategorije','All categories')],...Object.entries(categories())]);
 filter.setAttribute('aria-label','Status');category.setAttribute('aria-label',L('Kategorija','Category'));
 const list=stack();area.append(tools(q,filter,category),list);
 let offset=0,data=[],people=new Map(),more=false;
 function draw(){
  list.replaceChildren();
  const subset=data.filter(x=>byPerson(q.value,people.get(x.student_id),x.location,x.title,x.description));
  if(offset>=subset.length)offset=0;
  for(const x of subset.slice(offset,offset+25)){
   const p=people.get(x.student_id);
   row(list,x.title,[categories()[x.category],x.location,p?full(p):'',stamp(x.created_at)].filter(Boolean).join(' · '),tag(statuses()[x.status],x.status==='received'?'warm':''),
    action(L('Otvori','Open'),()=>reportDetail(x,p)));
  }
  if(!subset.length)empty(list,L('Nema odgovarajućih prijava u prikazu.','No matching reports in this view.'));
  pager(list,offset,subset.length>offset+25,n=>{offset=n;draw();});
  if(more)list.append(action(L('Učitaj starije','Load older'),()=>{limit+=100;reload('search');}));
 }
 let limit=100;
 q.oninput=()=>{offset=0;draw();};
 filter.onchange=category.onchange=()=>{offset=0;limit=100;reload('search');};
 return async valid=>{
  const rows=[];
  for(let i=0;i<limit+1;i+=200){
   const r=await query('issue_reports','id,student_id,category,title,location,description,status,created_at',z=>{
    z=filter.value==='open'?z.neq('status','resolved'):z.eq('status',filter.value);
    if(category.value)z=z.eq('category',category.value);
    return z.order('created_at',{ascending:false}).order('id').range(i,Math.min(i+199,limit));
   });
   if(!valid())return;
   if(!ok(r)){data=[];more=false;return failed(list);}
   rows.push(...r.data);if(r.data.length<200)break;
  }
  const who=await names(rows,valid);if(!valid())return;
  data=rows.slice(0,limit);people=who;more=rows.length>limit;draw();
 };
}
function compose(){
 const m=modal(L('Nova objava','New announcement'),L('Objavu i obavijest primaju studenti IGK-a prema svojim postavkama.','IGK students receive updates according to their notification settings.'));
 const h=input(),b=input('textarea','',1200),e=input(),f=input('textarea','',1200),important=check(L('Označi kao važno','Mark important'));
 const extra=el('details','d-extra');extra.append(el('summary','',L('Prijevod na engleski · neobavezno','English version · optional')),stack(field('Title',e),field('Message',f)));
 m.content.append(field(L('Naslov','Title in Croatian'),h),field(L('Tekst objave','Message in Croatian'),b),extra,important.node);
 const verified=check(L('Provjerio/la sam sadržaj za objavu studentima IGK-a.','I reviewed this message for IGK students.'));m.content.append(verified.node);
 submit(m,L('Objavi studentima','Publish to students'),()=>{
  if(!h.value.trim()||!b.value.trim()||!!e.value.trim()!==!!f.value.trim())return L('Upiši naslov i tekst za svaki odabrani jezik.','Enter a title and body for each selected language.');
  if(!verified.x.checked)return L('Potvrdi objavu.','Confirm publication.');
  return {name:'publish_announcement',args:{p_title_hr:h.value.trim(),p_body_hr:b.value.trim(),p_title_en:e.value.trim()||null,p_body_en:f.value.trim()||null,p_important:important.x.checked},done:L('Objavljeno.','Published.')};
 });
}
function boardPage(){
 if(window.DormsyBoard)return window.DormsyBoard.staffPage({host,bar,L,rpc,stamp,reload,action,modal,field,input,choices,check,submit,confirmOp});
 bar.append(action(L('Nova objava','New announcement'),compose,true,'plus'));
 const area=card(host,L('Aktivne objave','Active posts'),'board'),q=input('search',L('Pretraži objave','Search posts')),list=stack();area.append(q,list);
 let offset=0,rows=[];
 function draw(){
  list.replaceChildren();const a=rows.filter(x=>match(q.value,x.title_hr,x.title_en,x.body_hr,x.body_en));
  if(offset>=a.length)offset=0;
  for(const x of a.slice(offset,offset+25)){
   const post=el('article','d-post');
   row(post,lang()==='en'?x.title_en||x.title_hr:x.title_hr,stamp(x.published_at),x.important?tag(L('Važno','Important'),'warm'):null,
    action(L('Povuci','Withdraw'),()=>confirmOp(L('Povuci objavu?','Withdraw post?'),x.title_hr+' · '+L('Nestat će s ploče. Već poslane obavijesti ostaju.','The post will disappear from the board. Sent notifications remain.'),L('Povuci objavu','Withdraw post'),{name:'withdraw_announcement',args:{p_id:x.id}})));
   post.append(el('p','d-copytext',lang()==='en'?x.body_en||x.body_hr:x.body_hr));list.append(post);
  }
  if(!a.length)empty(list,L('Nema objava za ovaj prikaz.','No matching posts.'));
  pager(list,offset,a.length>offset+25,n=>{offset=n;draw();});
 }
 q.oninput=()=>{offset=0;draw();};
 return async valid=>{
  const r=await allRows('residence_announcements','id,title_hr,title_en,body_hr,body_en,important,published_at',z=>z.is('withdrawn_at',null).order('published_at',{ascending:false}),valid);
  if(!valid())return;rows=r.data||[];if(ok(r))draw();else failed(list);
 };
}
const reasons=()=>({cleaning:L('Čišćenje','Cleaning'),maintenance:L('Održavanje','Maintenance'),fault:L('Kvar','Fault'),other:L('Ostalo','Other')});
const repeats=()=>({once:L('Jednokratno','Once'),daily:L('Svaki dan','Daily'),weekdays:L('Radnim danom','Weekdays'),weekly:L('Svaki tjedan','Weekly')});
function endClosure(x,one){
 const question=one?L('Preskoči ovaj termin?','Skip this occurrence?'):x.recurrence==='once'?L('Prekini zatvaranje?','End this closure?'):L('Prekini cijelo ponavljanje?','End the entire series?');
 confirmOp(question,label(x.activity_code)+' · '+stamp(x.starts_at)+' – '+stamp(x.ends_at),L('Potvrdi','Confirm'),{name:'end_activity_closure',args:{p_id:x.closure_id,p_occurrence_date:one?x.occurrence_date:null}});
}
function closuresPage(){
 bar.append(jump('settings',label('settings'),'plus',true));
 const a=card(host,L('Raspored','Schedule'),'closures'),today=wall().date,from=dateInput(today,today,add(today,366));
 const kind=choices([['',L('Sve aktivnosti','All activities')],...activities.map(k=>[k,label(k)])]);
 const list=stack();a.append(tools(field(L('Od datuma','Starting on'),from),field(L('Aktivnost','Activity'),kind),action(L('Danas','Today'),()=>{from.value=wall().date;reload('search');})),list);
 let rows=[];
 function draw(){
  list.replaceChildren();
  for(const x of rows.filter(x=>Date.parse(x.ends_at)>Date.now()&&(!kind.value||x.activity_code===kind.value))){
   const b=stack(),ops=[];if(x.recurrence!=='once')ops.push(action(L('Preskoči termin','Skip occurrence'),()=>endClosure(x,true)));
   ops.push(action(x.recurrence==='once'?L('Prekini','End'):L('Prekini ponavljanje','End series'),()=>endClosure(x,false)));
   if(Date.parse(x.starts_at)<=Date.now())ops.unshift(tag(L('U tijeku','In progress'),'warm'));
   row(b,label(x.activity_code)+' · '+reasons()[x.reason],stamp(x.starts_at)+' – '+stamp(x.ends_at)+' · '+repeats()[x.recurrence],...ops);
   if(x.note)b.append(minor(x.note));list.append(b);
  }
  if(!list.childElementCount)empty(list,L('Nema zatvaranja za odabrani tjedan.','No closures this week.'));
 }
 kind.onchange=draw;from.onchange=()=>reload('search');
 return async valid=>{
  if(!from.value||!from.checkValidity())return;
  const r=await rpc('activity_closure_schedule',{p_from:from.value,p_through:add(from.value,6)});
  if(!valid())return;rows=r.data||[];if(ok(r))draw();else failed(list);
 };
}
function settingsPage(){
 bar.append(jump('closures',L('Raspored','Schedule'),'closures'));
 const a=card(host,L('Odaberi aktivnosti','Select activities'),'closures'),items=wrap('d-grid'),choicesByKey=new Map();
 for(const key of activities){const c=check(label(key));c.x.disabled=true;items.append(c.node);choicesByKey.set(key,c.x);}
 a.append(minor(L('Za zatvaranje cijele praonice označi i perilice i sušilice. Aktivnosti u sukobu s postojećim terminima zaustavljaju spremanje cijelog odabira.','Select both washers and dryers to close the entire laundry room. A booking conflict blocks the complete request.')),items);
 const b=card(host,L('Vrijeme i razlog','Time and reason'),'notes');
 const today=wall(),minute=30*(Math.floor(today.minute/30)+1);
 const parts=(offset)=>{
  const t=minute+offset;
  const d=dateInput(add(today.date,Math.floor(t/1440)),today.date,add(today.date,367)),at=input('time');at.value=clock(t%1440);
  return {d,at};
 };
 const start=parts(0),end=parts(60),reason=choices(Object.entries(reasons())),rec=choices(Object.entries(repeats())),note=input('textarea',L('Javna napomena bez osobnih podataka','Public note without personal data'),300);
 const grid=wrap('d-half',field(L('Od datuma','Start date'),start.d),field(L('Početak','Start'),start.at),field(L('Do datuma','End date'),end.d),field(L('Kraj','End'),end.at),field(L('Razlog','Reason'),reason),field(L('Ponavljanje','Repeat'),rec));
 const explain=minor(''),err=el('p','d-error');err.setAttribute('role','alert');
 start.d.onchange=()=>{if(start.d.value)end.d.value=add(start.d.value,Number(end.at.value<=start.at.value));};
 rec.onchange=()=>{explain.textContent=rec.value==='once'?'':L('Datum završetka odnosi se na prvi termin. Ponavljanje vrijedi dok ga ne prekineš.','The end date applies to the first occurrence. The series continues until you end it.');};
 const preview=action(L('Pregledaj zatvaranje','Review closure'),()=>{
  err.textContent='';
  const targets=activities.filter(k=>choicesByKey.get(k).checked&&!choicesByKey.get(k).disabled);
  const moment=p=>p.d.value&&p.at.value&&p.d.checkValidity()?wallISO(p.d.value,Number(p.at.value.slice(0,2))*60+Number(p.at.value.slice(3,5))):null;
  const s=moment(start),e=moment(end);
  if(!targets.length){err.textContent=L('Odaberi barem jednu aktivnost.','Choose an activity.');return;}
  if(!s||!e||e<=s||Date.parse(s)<Date.now()-115000){err.textContent=L('Provjeri datume i vrijeme. Odaberi budući i jednoznačan lokalni termin.','Check dates and times. Choose a future, unambiguous local time.');return;}
  if(rec.value!=='once'&&(Date.parse(end.d.value+'T'+end.at.value+'Z')-Date.parse(start.d.value+'T'+start.at.value+'Z'))>86400000){err.textContent=L('Prvi termin smije trajati najviše jedan dan.','A repeating slot can last at most one day.');return;}
  const m=modal(L('Potvrdi zatvaranje','Confirm closure'),targets.map(label).join(' · '));
  m.content.append(el('strong','',stamp(s)+' – '+stamp(e)),minor(reasons()[reason.value]+' · '+repeats()[rec.value]),minor(note.value.trim()),minor(L('Za vrijeme zatvaranja blokira se korištenje. Postojeće rezervacije se ne otkazuju.','Access will be blocked during the closure. Existing bookings will not be cancelled.')));
  submit(m,L('Spremi zatvaranje','Save closure'),()=>({name:'create_activity_closure',args:{p_targets:targets,p_reason:reason.value,p_start:s,p_end:e,p_recurrence:rec.value,p_note:note.value.trim()},after:()=>{location.href=path('closures');}}));
 },true);
 preview.disabled=true;b.append(grid,explain,field(L('Napomena · neobavezno','Note · optional'),note),err,tools(action(L('Od sada','Start now'),()=>{start.d.value=wall().date;start.at.value=clock(wall().minute);}),preview));
 return async valid=>{
  const r=await query('residence_activities','activity_code,mode,closure_allowed',z=>z.in('activity_code',activities));
  if(!valid())return;
  for(const [k,x] of choicesByKey){
   x.disabled=!r.data?.some(o=>o.activity_code===k&&o.mode!=='off'&&o.closure_allowed);if(x.disabled)x.checked=false;
  }
  preview.disabled=!Array.from(choicesByKey.values()).some(x=>!x.disabled);
  if(!preview.disabled&&err.dataset.unavailable==='yes'){err.textContent='';delete err.dataset.unavailable;}
  if(preview.disabled)err.dataset.unavailable='yes';
  if(preview.disabled)err.textContent=L('Nema dostupnih aktivnosti. Provjeri postavke doma.','No supported activities. Check residence settings.');
 };
}


async function roster(host,d,valid){
 const records=await query('machine_reservations','student_id,machine_number,slot_minute,starts_at',z=>z.eq('activity_code',view).eq('booking_date',d).is('cancelled_at',null).order('starts_at').order('machine_number').limit(241));
 if(!valid())return;
 const people=await names(records.data||[],valid);if(!valid())return;
 const area=card(host,L('Rezervirani termini','Reserved slots'),view);
 if(!ok(records))return failed(area);
 const q=input('search',searchHint()),filter=choices([['',L('Svi uređaji','All machines')],...[1,2,3,4,5].map(i=>[i,L('Uređaj ','Machine ')+i])]);
 filter.setAttribute('aria-label',L('Uređaj','Machine'));
 const list=stack();area.append(tools(q,filter),list);
 const updateList=()=>{
  list.replaceChildren();
  for(const x of records.data){
   const p=people.get(x.student_id);
   if(filter.value&&Number(filter.value)!==x.machine_number||!byPerson(q.value,p))continue;
   const now=Date.now(),start=Date.parse(x.starts_at);
   row(list,clock(x.slot_minute)+' – '+clock(x.slot_minute+30)+' · '+L('Uređaj ','Machine ')+x.machine_number,p?[full(p),detail(p)].filter(Boolean).join(' · '):L('Student nije dostupan','Student unavailable'),
    start>now?tag(L('Rezervirano','Booked')):start+1800000>now?tag(L('U tijeku','In progress'),'good'):tag(L('Prošlo','Past')));
  }
  if(!list.childElementCount)empty(list,L('Nema rezervacija za ovaj prikaz.','No bookings in this view.'));
 };
 q.oninput=filter.onchange=updateList;area.classList.add('d-roster');updateList();
}
function devices(){
 const create=view==='laundry'?window.createDomLaundryStaff:window.createDomDryerStaff;
 const ctrl=create({L,el,btn,panel,wall,add,dateFmt,stamp,clock,rpc,query,role,slots:roster,ready:()=>ready,account:()=>account,serial:()=>serial,write:(name,args)=>timed(()=>client.rpc(name,args),20000)});
 machine=ctrl;
 bar.append(jump('closures',label('closures'),'closures'));
 let started=false;
 return async(valid,changes)=>{
  if(ctrl.locked())return;
  if(!started){started=true;await ctrl.render(host);return;}
  if(host.contains(document.activeElement)&&document.activeElement?.matches('input,select')){wire?.request('sync');return;}
  await ctrl.reconcile(host,changes.has('students')||changes.has(view)||changes.has('sync'));
 };
}
async function reload(change='sync'){
 if(!ready||!update)return;
 const seq=serial,n=++cycle,valid=()=>guard(seq)&&n===cycle;
 refreshing=true;
 try{
  await update(valid,change instanceof Set?change:new Set([change]));
  if(valid()){warn('');put('updated',L('Provjera · ','Checked · ')+timeOf(Date.now()));}
 }catch(e){if(valid())warn(L('Prikaz nije potpuno osvježen. Provjeri vezu i pokušaj ponovno.','This view could not refresh completely. Check your connection and retry.'));}
 finally{if(valid())refreshing=false;}
}
async function startPage(){
 if(!ready)return;
 ++cycle;machine?.hide();machine=null;bar.replaceChildren();host.replaceChildren();warn('');header();
 try{
  if(view==='menza'){
   let last=0;
   update=async(valid,changes)=>{
    if(!last||changes.has('clock')){host.replaceChildren();await diningView(host);last=Date.now();}
    else if(changes.has('menus')||changes.has('sync')||Date.now()-last>600000){await diningRefresh?.();last=Date.now();}
   };
  }else update=({reception:dashboard,students:studentPage,custody:custodyPage,games:stockPage,sports:stockPage,playstation:roomPage,issues:issuesPage,stats:statsPage,closures:closuresPage,settings:settingsPage,laundry:devices,dryers:devices,board:boardPage})[view]();
  await reload('sync');
 }catch(e){if(ready)warn(L('Modul nije dostupan. Provjeri je li prenesen cijeli paket.','Module unavailable. Check that the entire update was uploaded.'));}
}
function retry(){if(!ready&&!document.hidden&&!signingOut&&(client||init()))void verify();}
$('restored-retry').onclick=retry;
window.addEventListener('dormsy:reconnected',()=>ready?wire?.request('sync'):retry());
window.addEventListener('dormsy:offline',()=>{if(!ready&&!signingOut){serial++;gateMsg('Nema internetske veze.','No internet connection.',true);}});
window.addEventListener('dorm-language-change',()=>{if(ready&&!busy){dismiss();void startPage();if(wire)wire.redraw();}});
window.addEventListener('pagehide',()=>{serial++;hide();});
window.addEventListener('pageshow',e=>{if(e.persisted)retry();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){serial++;hide();}else retry();});
setMode();if(init())verify();


})();
