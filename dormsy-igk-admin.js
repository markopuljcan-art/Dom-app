/* Dormsy V2.10.2 · IGK admin */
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


if(role!=='admin'||site!=='igk')return;
function show(){gate.hidden=true;app.hidden=false;ready=true;}
function gateMsg(hr,en,retry=false){put('restored-gate-msg',L(hr,en));$('restored-retry').hidden=!retry;}
function login(reason=''){hide();const u=new URL('index.html',root);if(reason)u.searchParams.set('reason',reason);location.replace(u.href);}
function dest(a){return new URL((a.residenceId==='trsat'?'trsat/':'')+({student:'mainpage.html',reception:'recepcija.html',admin:'admin.html'}[a.role]),root).href;}
function validKey(k){if(typeof k!=='string')return false;if(/^sb_publishable_[A-Za-z0-9_-]+$/.test(k))return !k.includes('REPLACE_ME');try{let p=k.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');return JSON.parse(atob(p.padEnd(Math.ceil(p.length/4)*4,'='))).role==='anon';}catch{return false;}}
// The session marker binds a temporary form to a single login. Only the server
// checks the user, active role and permissions. Never persist files or tokens here.
let rentPage=null, rentKey=null;
function sessionMarker(s){
 try{
  const data=s.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
  const {sub,session_id}=JSON.parse(atob(data.padEnd(Math.ceil(data.length/4)*4,'=')));
  return uuid(sub)&&sub===s.user.id&&uuid(session_id)?sub+'/'+session_id:null;
 }catch{return null;}
}
function dropRent(){
 const page=rentPage;
 rentPage=null;
 page?.update.dispose?.();
}
function authEvent(event,s){
 if(signingOut)return;
 if(event==='SIGNED_OUT'){serial++;login('expired');return;}
 if(view==='rent'&&rentPage&&['SIGNED_IN','TOKEN_REFRESHED','USER_UPDATED'].includes(event)
   &&(!rentPage.key||rentPage.key!==sessionMarker(s))){
  serial++;hide();setTimeout(retry,0);
 }
}
function init(){const c=window.DOM_AUTH_CONFIG;try{const u=new URL(c.url);if(u.protocol!=='https:'||!u.hostname.endsWith('.supabase.co')||u.pathname!=='/'||u.search||u.hash||u.username||u.password||!validKey(c.key))throw Error();sessionStorage.setItem(sk+'-check','1');sessionStorage.removeItem(sk+'-check');if(!window.DormsySecurity)throw Error('SECURITY_INIT');client=window.supabase.createClient(u.origin,c.key,{auth:{storage:sessionStorage,storageKey:sk,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});window.DormsySecurity.attach(client);client.auth.onAuthStateChange(authEvent);return true;}catch{gateMsg('Prijava nije dostupna. Provjeri konfiguraciju i vezu.','Authentication unavailable. Check your connection and configuration.',true);return false;}}
async function logout(){signingOut=true;serial++;hide();gateMsg('Odjava…','Signing out…');let ok=false;try{ok=!(await timed(()=>client.auth.signOut({scope:'local'}),AUTH_TIMEOUT)).error;}catch{}finally{try{sessionStorage.removeItem(sk);}catch{}login(ok?'':'logoutError');}}
async function verify(){
 const seq=++serial,deadline=Date.now()+AUTH_TIMEOUT;
 const check=task=>timed(task,Math.max(1,deadline-Date.now()));
 hide(true);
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
  if(a.role!==role||a.residenceId!==site){hide();location.replace(dest(a));return;}
  let checkedHistory=null;
  if(view==='rent'){
   rentKey=sessionMarker(session.data.session);
   if(rentPage&&(!rentKey||rentPage.key!==rentKey||rentPage.owner!==a.id))dropRent();
   if(rentPage){
    // SQL 107 also checks the active server session. Do not mount a previous
    // form until this check succeeds. Reuse its result to refresh history.
    checkedHistory=await check(rentPage.update.checkAccess);
    if(seq!==serial)return;
    if(checkedHistory.error||!Array.isArray(checkedHistory.data)){
     const e=checkedHistory.error||new Error('ACCESS_DENIED');
     if(e.message==='ACCESS_DENIED'||e.code==='42501'||[401,403].includes(e.status))dropRent();
     throw e;
    }
   }
  }
  account=a;user=ud.user;ready=true;
  wire=connectDesk();
  if(wire)await wire.begin();
  if(seq!==serial||!ready)return;
  if(rentPage&&checkedHistory){
   const page=rentPage;
   page.seq=seq;update=page.update;
   header();host.append(page.node);
   page.paused=false;
   page.update.resume(checkedHistory);void refreshAlerts();
   put('updated',L('Provjera · ','Checked · ')+timeOf(Date.now()));
   show();
   window.scrollTo({top:page.top,behavior:'instant'});
   return;
  }
  show();void startPage();
  if(seq===serial&&ready)show();
 }catch(error){
  if(seq!==serial)return;
  hide(true);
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

const pages={"rent":["admin-racuni.html","Računi za smještaj","Accommodation invoices"],"home": ["admin.html", "Pregled", "Overview"], "finance": ["admin-financije.html", "Financije", "Finances"], "stats": ["admin-statistika.html", "Statistika doma", "Residence statistics"], "students": ["admin-studenti.html", "Studenti", "Students"], "staff": ["admin-djelatnici.html", "Zaposlenici", "Staff"], "custody": ["admin-iskaznice.html", "Domske iskaznice", "Residence cards"], "activities": ["admin-aktivnosti.html", "Aktivnosti", "Activities"], "prices": ["admin-cjenik.html", "Cjenik", "Price list"], "inventory": ["admin-inventar.html", "Inventar", "Inventory"], "gym": ["admin-teretana.html", "Teretana", "Gym"], "laundry": ["admin-praonica.html", "Praonica", "Laundry"], "dryers": ["admin-susilice.html", "Sušilice", "Dryers"], "playstation": ["admin-veselica.html", "Veselica", "Veselica"], "closures": ["admin-zatvaranja.html", "Čišćenje i zatvaranja", "Cleaning and closures"], "newClosure": ["admin-novo-zatvaranje.html", "Novo zatvaranje", "New closure"], "issues": ["admin-prijave.html", "Prijave problema", "Issue reports"], "board": ["admin-objave.html", "Oglasna ploča", "Noticeboard"], "menza": ["admin-menza.html", "Menza", "Dining"], "audit": ["admin-evidencija.html", "Evidencija promjena", "Activity log"], "settings": ["admin-postavke.html", "Postavke naselja", "Residence settings"]};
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
const path=k=>pages[k]?.[0]||pages.home[0],label=k=>pages[k]?L(pages[k][1],pages[k][2]):k==='sports'?L('Sportska oprema','Sports equipment'):k==='games'?L('Društvene igre','Board games'):k;
const activities=['laundry','dryers','gym','playstation','sports','games'];
const icons={
 bell:'M5 10a7 7 0 0 1 14 0v3l2 4H3l2-4v-3M10 20a2.5 2.5 0 0 0 4 0',
 rent:'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6m-6 4h6m-6 4h3',
 finance:'M3 5h18v14H3zM3 10h18M6 15h4',
 staff:'M9 6V3h6v3M3 6h18v14H3zM3 11q9 5 18 0M12 12v4',
 activities:'M2 12h5l4-9 4 18 3-9h4',
 prices:'M3 4v7l10 10 8-8L11 3H3v1ZM8 8h.1',
 audit:'M4 5v5h5M4 10a9 9 0 1 1 1 7M12 7v5l3 2',
 settings:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
 download:'M4 15v6h16v-6m-8 1V3m-5 8 5 5 5-5',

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
 refresh:'M20 6v5h-5m5 0a8 8 0 1 0-2 7',
 moon:'M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1'
};
icons.inventory=icons.items;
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
const guard=seq=>seq===serial&&ready&&account?.role==='admin'&&account?.residenceId==='igk';
let wire=null,update=null,machine=null,busy=false,dialog=null,cycle=0,diningRefresh=null;
function hide(temporary=false){
 clearAlerts();
 if(rentPage){
  if(temporary&&rentPage.key&&!signingOut&&rentPage.update.suspend){
   if(!rentPage.paused){
    rentPage.top=window.scrollY;
    rentPage.paused=true;rentPage.update.suspend();
   }
  }else dropRent();
 }
 rentKey=null;
 refreshing=false;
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
 STOCK_BELOW_ACTIVE_LOANS:['Količina ne može biti manja od zadužene.','Cannot reduce stock below active loans.'],
 INVALID_ITEM:['Provjeri naziv i količinu.','Check item name and quantity.'],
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
 if(e?.code==='23505')return L('Predmet s tim nazivom već postoji.','An item with that name already exists.');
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
const scopes={rent:['people','rent'],
 home:['rent','laundry','dryers','playstation','people','cards','expenses','issues','inventory','schedule','shifts'],
 finance:['people','expenses','shifts','rent'],stats:['laundry','dryers','playstation','cards','issues','inventory'],gym:['people','shifts','expenses','schedule'],
 staff:['people','shifts','audit'],students:['people','cards'],custody:['cards','people','playstation','inventory'],
 laundry:['laundry','schedule','people'],dryers:['dryers','schedule','people'],closures:['schedule'],newClosure:['schedule'],
 inventory:['inventory','people'],activities:['schedule','inventory','laundry','dryers','playstation','cards'],prices:['schedule'],
 playstation:['playstation','people','schedule'],issues:['issues','people'],board:['board','polls'],menza:['menus'],audit:['audit','shifts','people'],settings:['schedule','people']
};
function connectDesk(){
 const seq=serial,valid=()=>guard(seq)&&!stopped&&!document.hidden;
 let stopped=false,channels=[],run=0,connected=false,retries=0,connecting=false,leave=Promise.resolve(),backoff,flush,next=0,poll,scan,last=wall(),dirty=new Set();
 let resolveFirst,started=false;
 const first=new Promise(ok=>{resolveFirst=ok;});
 const wantsGym=['home','finance','stats','students','custody','gym','closures','activities'].includes(view);
 const plans=[['dom:v1:igk:admin',scopes[view]]];
 if(wantsGym)plans.push(['dom:v1:igk:gym:staff',['payments','bookings','key','custody','operations','closures','rules']]);
 const state=key=>{const b=$('stream');b.dataset.state=key;b.textContent=L(...({joining:['Spajanje…','Connecting…'],live:['Uživo','Live'],fallback:['Periodička provjera','Periodic checks'],offline:['Nema veze','Offline']})[key]);};
 function request(k){
  if(!valid())return;dirty.add(k);
  if(!flush)flush=setTimeout(drain,Math.max(next-Date.now(),220+Math.random()*240));
 }
 async function drain(){
  flush=null;if(!valid()||!dirty.size||navigator.onLine===false)return;
  if((dialog&&!dialog.rentAlerts)||busy||refreshing||machine?.locked()||document.querySelector('dialog[open]:not(.rent-alerts)')){flush=setTimeout(drain,500);return;}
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


const captions={
 home:['Stanje u domu i financije teretane','Residence status and gym finances'],
 rent:['Dostava računa i evidencija uplata za smještaj','Invoice delivery and rent payments'],
 finance:['Uplate za smještaj i promet teretane prema datumu naplate','Rent receipts and gym transactions by payment date'],
 stats:['Korištenje usluga i opreme u odabranom razdoblju','Use of services and equipment over the selected period'],
 students:['Podaci o studentima, domskim iskaznicama i članarinama','Student details, residence cards and memberships'],
 staff:['Računi zaposlenika, ovlasti i primopredaje teretane','Staff accounts, permissions and gym handovers'],
 custody:['Iskaznice na recepciji i otvorena zaduženja','Cards at reception and outstanding obligations'],
 activities:['Pravila iz postavki doma i trenutno stanje','Residence rules and current status'],
 prices:['Iznosi iz aktivnih pravila doma','Amounts from current residence rules'],
 inventory:['Sportska oprema i društvene igre','Sports equipment and board games'],
 gym:['Uplate, članarine, posjećenost i stanje teretane','Gym payments, memberships, attendance and status'],
 laundry:['Perilice, rezervacije i kvarovi','Washers, reservations and outages'],
 dryers:['Sušilice, rezervacije i kvarovi','Dryers, reservations and outages'],
 playstation:['Posjeti i igre za PS5','Visits and PS5 games'],
 closures:['Tjedni pregled svih aktivnosti. Administrator uređuje zatvaranja perilica i sušilica.','Weekly overview. Administrators can manage washer and dryer closures.'],
 newClosure:['Perilice i sušilice · lokalno vrijeme u Rijeci','Washers and dryers · Rijeka local time'],
 issues:['Recepcija vodi prijave i mijenja njihov status.','Reception handles reports and changes their status.'],
 board:['Objave za studente IGK-a','Announcements for IGK residents'],
 menza:['Današnji jelovnici Studentskog centra Rijeka','Today’s menus at the Student Centre Rijeka'],
 audit:['Evidentirane radnje osoblja u IGK-u','Staff activity recorded in IGK'],
 settings:['Podaci o domu i postavke prikaza','Residence details and display preferences']
};
// The private channel carries only an invalidation. Read payment details after
// the server has checked the IGK admin session. Never store names on the device.
const alertsEnabled=['home','rent','finance'].includes(view);
let rentAlertVersion=0,rentLatest=null,rentNew=false;
function clearAlerts(){
 rentAlertVersion++;rentLatest=null;rentNew=false;
 if(dialog?.rentAlerts)dismiss(true);
}
function setAlertMark(){
 const node=$('rent-bell');
 if(!node)return;
 node.dataset.new=String(rentNew);
 const title=rentNew?L('Nova uplata za smještaj','New rent payment'):L('Uplate za smještaj','Rent payments');
 node.title=title;node.setAttribute('aria-label',title);
}
function showAlerts(){
 if(!dialog?.rentAlerts)return;
 const target=dialog.rentAlerts;
 target.replaceChildren();
 if(!rentLatest)return failed(target);
 if(!rentLatest.length)return empty(target,L('Nema evidentiranih uplata za smještaj.','No rent payments recorded.'));
 for(const x of rentLatest){
  const method=x.method==='bank'?L('Banka','Bank transfer')+' · '+dateFmt(x.bank_date):tender(x.method);
  row(target,x.person+' · '+eur(x.cents),x.invoice_no+' · '+method,tag(L('Plaćeno','Paid'),'good'));
  target.lastChild.querySelector('.d-copy').append(minor(L('Evidentirano ','Recorded ')+stamp(x.paid_at)));
 }
}
function openAlerts(){
 const m=modal(L('Uplate za smještaj','Rent payments'),L('Zadnjih pet evidentiranih uplata u IGK-u.','Last five payments recorded for IGK.'));
 if(!m)return;
 m.d.classList.add('rent-alerts');m.d.rentAlerts=m.content;rentNew=false;setAlertMark();
 if(view==='rent')m.foot.append(action(L('Prikaži plaćene','View paid invoices'),()=>{dismiss();rentPage?.update.paid?.();},true));
 else m.foot.append(jump('rent',L('Prikaži plaćene','View paid invoices'),'',true,'#placeno'));
 m.content.append(minor(L('Učitavanje…','Loading…')));
 void refreshAlerts();
}
async function refreshAlerts(){
 if(!alertsEnabled||!ready||document.hidden)return;
 const seq=serial,n=++rentAlertVersion;
 const r=await rpc('igk_rent_ledger',{p_search:'',p_skip:0,p_state:'latest'});
 if(n!==rentAlertVersion||!guard(seq)||document.hidden)return;
 if(!ok(r)||!r.data.every(x=>x?.payment_id&&x.person&&Number.isSafeInteger(x.cents)&&
     ['cash','card','bank'].includes(x.method)&&(x.method!=='bank'||Number.isFinite(Date.parse(x.bank_date))))){
  rentLatest=null;rentNew=false;setAlertMark();showAlerts();return;
 }
 const list=r.data;
 const fresh=rentLatest?list.filter(x=>!rentLatest.some(y=>y.payment_id===x.payment_id)):[];
 rentLatest=list;
 if(dialog?.rentAlerts){rentNew=false;showAlerts();}
 else if(fresh.length){
  rentNew=true;
  const x=fresh[0];
  if(!$('notice'))toast(L('Smještaj plaćen','Rent paid')+' · '+x.person+' · '+eur(x.cents)+(fresh.length>1?' +'+(fresh.length-1):''));
 }
 setAlertMark();
}

function header(){
 setMode();put('res',L('Administrator','Admin')+' · IGK');
 const nav=$('actions'),menu=$('sections');nav.replaceChildren();menu.replaceChildren();
 const home=view==='home';
 document.querySelector('h1').textContent=label(view);
 document.title='Dormsy | '+label(view);
 put('caption',home?dateFmt(wall().date,{dateStyle:'full'})+' · '+full(account):L(...captions[view]));
 const dark=document.documentElement.dataset.theme==='dark';
 const theme=action('',()=>{try{localStorage.setItem('dom-app-login-theme',dark?'light':'dark');}catch{}header();},false,dark?'sun':'moon');
 theme.setAttribute('aria-label',L('Promijeni temu','Change theme'));
 const toggle=action(L('Izbornik','Menu'),()=>{const open=menu.classList.toggle('expanded');toggle.setAttribute('aria-expanded',String(open));});
 toggle.id='toggle';toggle.setAttribute('aria-controls','sections');toggle.setAttribute('aria-expanded','false');menu.classList.remove('expanded');
 nav.append(toggle);
 if(alertsEnabled){
  const bell=action('',openAlerts,false,'bell');bell.id='rent-bell';bell.setAttribute('aria-haspopup','dialog');nav.append(bell);setAlertMark();
 }
 nav.append(window.DORM_I18N.languageControl(),theme,action(L('Odjava','Sign out'),logout,false,'exit'));
 for(const [h,keys] of [[L('Upravljanje','Management'),['home','finance','rent','stats','audit']],
  [L('Dom','Residence'),['students','staff','custody','issues','board']],
  [L('Usluge','Services'),['gym','laundry','dryers','playstation','inventory','menza']],
  [L('Organizacija','Organisation'),['activities','prices','closures','settings']]]){
  menu.append(el('span','a-navtitle',h));
  for(const k of keys){
   const b=link('a-nav',label(k),path(k));b.prepend(icon(k));
   if(k===view||view==='newClosure'&&k==='closures')b.setAttribute('aria-current','page');menu.append(b);
  }
 }
}
const eur=n=>n==null||!Number.isFinite(n)?'—':new Intl.NumberFormat(lang()==='hr'?'hr-HR':'en-IE',{style:'currency',currency:'EUR'}).format(n/100);
const num=n=>n==null?'—':new Intl.NumberFormat(lang()==='hr'?'hr-HR':'en-GB',{maximumFractionDigits:1}).format(n);
const sum=(rows,k)=>rows.reduce((s,x)=>s+Number(x[k]||0),0);
const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)+1;
const tiny=d=>dateFmt(d,{day:'numeric',month:'short'});
const keyPref='dormsy.igk.admin.period';
function preferred(){try{const p=localStorage.getItem(keyPref);if(['7','30','month','year','1'].includes(p))return p;}catch{}return 'month';}
const presets=()=>[['1',L('Danas','Today')],['7',L('Zadnjih 7 dana','Last 7 days')],['month',L('Ovaj mjesec','This month')],['30',L('Zadnjih 30 dana','Last 30 days')],['year',L('Ova godina','This year')]];
function period(){
 const periodChoice=choices([...presets(),['range',L('Odaberi datume','Custom dates')]],preferred());
 periodChoice.setAttribute('aria-label',L('Razdoblje','Period'));
 const start=dateInput(wall().date,'2000-01-01',wall().date),end=dateInput(wall().date,'2000-01-01',wall().date);
 const apply=action(L('Primijeni','Apply'),()=>{if(!start.value||!end.value||!start.checkValidity()||!end.checkValidity()||days(start.value,end.value)<1||days(start.value,end.value)>366){msg.textContent=L('Odaberi do 366 dana zaključno s današnjim danom.','Choose up to 366 days through today.');return;}
 msg.textContent='';from=start.value;to=end.value;reload('period');},true);
 const msg=el('p','d-error');msg.setAttribute('role','alert');
 const form=tools(field(L('Od','From'),start),field(L('Do','Through'),end),apply,msg);form.classList.add('a-range');
 const code=el('span','a-dates');bar.append(code,periodChoice);host.append(form);
 let from,to;
 function update(){
  const today=wall().date,k=periodChoice.value;
  form.hidden=k!=='range';start.max=end.max=today;
  if(k!=='range'){
   to=today;from=k==='month'?today.slice(0,8)+'01':k==='year'?today.slice(0,4)+'-01-01':add(today,1-Number(k));start.value=from;end.value=to;
  }
  code.textContent=from===to?dateFmt(to):tiny(from)+' – '+dateFmt(to);
  return {p_from:from,p_to:to};
 }
 periodChoice.onchange=()=>{update();if(form.hidden)reload('period');else start.focus();};
 update();return update;
}
function kpis(target,items){
 const m=wrap('d-metrics');
 for(const [title,value,sub,k] of items){
  const box=k?link('d-metric','',path(k)):wrap('d-metric');
  box.append(wrap('d-between',el('span','',title),k?icon(k):null),el('strong','',value??'—'),minor(sub||''));m.append(box);
 }
 target.append(m);return m;
}
function shortcut(h,k,t,n,tone=''){
 const a=link('d-short','',path(k));a.append(icon(k),el('strong','',t),tag(n,tone),icon('next'));h.append(a);
}
function pair(h,t,v,sub){
 row(h,t,sub||'',el('strong','a-value',v??'—'));
}
function table(h,heads,rows){
 if(!rows.length)return empty(h,L('Nema zapisa za ovaj prikaz.','No matching entries.'));
 const b=wrap('a-scroll'),t=el('table','a-table'),head=t.createTHead(),r=head.insertRow();b.tabIndex=0;
 for(const text of heads){const th=el('th','',text);th.scope='col';r.append(th);}
 const body=t.createTBody();for(const entries of rows){const tr=body.insertRow();for(const x of entries){const c=tr.insertCell();if(x instanceof Node)c.append(x);else c.textContent=x??'—';}}
 b.append(t);h.append(b);
}
function split(h){
 const a=stack(),b=stack();h.append(wrap('d-half',a,b));return [a,b];
}
function meter(h,title,value,total,text,cls=''){
 const head=wrap('d-between',el('span','',title),el('strong','',text));
 const bar=el('i');bar.style.width=Math.max(0,Math.min(100,total?100*value/total:0))+'%';h.append(wrap('a-meter '+cls,head,wrap('a-track',bar)));
}
function exportButton(title,keys,rows){
 return action('CSV',()=>{
  const decimal=lang()==='hr';
  const csv=[keys,...rows].map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(decimal?';':',')).join('\r\n');
  const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
  const a=link('','',url);a.download='Dormsy-IGK-'+title+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
 },false,'download');
}
function chart(h,rows,key,display){
 const month=rows.length>45;
 const buckets=new Map();
 for(const x of rows){const id=month?x.date.slice(0,7):x.date;buckets.set(id,(buckets.get(id)||0)+x[key]);}
 const a=[...buckets],max=Math.max(1,...a.map(x=>Math.abs(x[1]))),negative=a.some(x=>x[1]<0);
 const box=wrap('a-chart'),area=wrap('a-bars'),labels=wrap('a-axis'),tip=el('div','a-tip');
 const idx=a.reduce((n,x,i)=>x[1]>a[n][1]?i:n,0);
 const show=i=>{const [d,v]=a[i];tip.textContent=(month?dateFmt(d+'-01',{month:'long',year:'numeric'}):dateFmt(d))+'  ·  '+display(v);
  for(const [j,c] of [...area.children].entries())c.dataset.selected=String(i===j);};
 a.forEach(([d,v],i)=>{
  const t=month?dateFmt(d+'-01',{month:'short'}):tiny(d),c=action('',()=>show(i)),stick=el('i');
  c.setAttribute('aria-label',t+' · '+display(v));c.title=c.getAttribute('aria-label');c.className='a-stick';c.dataset.sign=v<0?'negative':v===0?'empty':'positive';
  stick.style.height=v?Math.max(1,Math.abs(v)/max*(negative?49:95))+'%':'2px';
  stick.style[v<0?'top':'bottom']=negative?'50%':'0';c.append(stick);c.onmouseenter=c.onfocus=()=>show(i);area.append(c);
  if(i===0||i===a.length-1||a.length>=5&&i===Math.floor(a.length/2))labels.append(el('span','',t));
 });
 if(negative)area.classList.add('signed');box.append(tip,area,labels);h.append(box);show(idx);
}
function recordsView(list,make,filters){
 const filter=choices(filters,''),body=stack();let offset=0,last='';
 filter.setAttribute('aria-label',L('Filtriraj','Filter'));filter.onchange=()=>{offset=0;reload('filter');};if(filters.length>1)list.append(filter);list.append(body);
 return async(valid,range,kind,forced)=>{
  const key=[range.p_from,range.p_to,kind,forced??filter.value].join('/');
  if(key!==last){last=key;offset=0;}
  const r=await rpc('igk_admin_log',{...range,p_kind:kind,p_skip:offset,p_filter:forced??filter.value});
  if(!valid())return;body.replaceChildren();if(!ok(r))return failed(body);
  const a=r.data.slice(0,25);make(body,a);pager(body,offset,r.data.length>25,n=>{offset=n;reload('page');});
 };
}
const allOpt=()=>['',L('Sve','All')];
const payType=x=>x==='month'?L('Članarina','Membership'):L('Jednokratno','Single visit');
const tender=x=>x==='cash'?L('Gotovina','Cash'):L('Kartica','Card');
const personName=x=>x.person||L('Profil nije dostupan','Profile unavailable');


function readReport(result,range,financial){
 const r=result?.data;if(!r||result.error||!Array.isArray(r.days)||r.days.length!==days(range.p_from,range.p_to))return null;
 const fields=financial?['gross','reversed','net','payments','voids','cash','card','membership','single','months','singles','records']:['gym','missed','cancelled','laundry','dryers','machineCancelled','playstation','sports','games'];
 if(!r.days.every((x,i)=>x.date===add(range.p_from,i)&&fields.every(k=>Number.isSafeInteger(x[k]))&&(!financial||(x.gross-x.reversed===x.net&&x.cash+x.card===x.net&&x.membership+x.single===x.net&&(!x.records||Number.isSafeInteger(x.costs))))))return null;
 return r;
}
function financePanel(h,r,home=false){
 h.replaceChildren();if(!r)return failed(h);
 const a=r.days,S=k=>sum(a,k),net=S('net'),n=S('payments'),gross=S('gross'),costs=S('records')?S('costs'):null;
 const diff=net-r.previous,diffText=(diff>0?'+':'')+eur(diff);
 const change=r.previous>0?' · '+(diff>0?'+':'')+num(100*diff/r.previous)+' %':'';
 const prior=L('Prethodnih ','Previous ')+a.length+L(' d.',' days');
 const m=kpis(h,[
  [L('Nakon storna','After reversals'),eur(net),diffText+change,home?'finance':null],
  [L('Prosječna uplata','Average payment'),eur(n?gross/n:null),num(n)+L(' uplata prije storna',' initial payments')],
  [L('Dnevni prosjek','Daily average'),eur(net/a.length),L('Uključuje dane bez uplata','Includes days without payments')],
  [L('Troškovi','Expenses'),eur(costs),costs==null?L('Nema evidencije','No records'):num(S('records'))+L(' evidentirano',' recorded')]
 ]);
 m.firstChild.classList.add('a-highlight');
 const [left,right]=split(h),flow=card(left,L('Prihod teretane','Gym receipts'),'finance',home?jump('finance',L('Detalji','Details')):null);
 chart(flow,a,'net',eur);
 flow.append(minor(prior+' · '+eur(r.previous)+L(' nakon storna',' after reversals')));
 const cash=card(right,L('Način plaćanja','Payment methods'),'items');
 pair(cash,L('Ukupno uplaćeno','Gross payments'),eur(gross));
 pair(cash,L('Storna','Reversals')+' · '+S('voids'),eur(-S('reversed')||0));
 const max=Math.abs(S('cash'))+Math.abs(S('card'));
 for(const k of ['cash','card'])meter(cash,tender(k),Math.abs(S(k)),max,eur(S(k)),k);
 if(home)return;
 const [a1,b1]=split(h),products=card(a1,L('Vrste uplata','Payment types'),'gym'),expenses=card(b1,L('Evidentirani troškovi','Recorded expenses'),'stats');
 pair(products,L('Članarine','Memberships')+' · '+S('months'),eur(S('membership')));
 pair(products,L('Jednokratni treninzi','Single visits')+' · '+S('singles'),eur(S('single')));
 pair(products,L('Različitih uplatitelja','Distinct payers'),r.payers);
 pair(products,L('Prosjek po uplatitelju','Average per payer'),eur(r.payers?gross/r.payers:null),L('Prije storna','Before reversals'));
 products.append(minor(L('Brojevi označavaju izvorne uplate. Iznosi po vrsti i načinu plaćanja uključuju storna na dan povrata.','Counts refer to original payments. Amounts include reversals on their posting date.')));
 if(costs==null)empty(expenses,L('Za ovo razdoblje nema evidentiranih troškova. Dobit se ne može izračunati.','No expenses are recorded for this period. Profit cannot be calculated.'));
 else{
  pair(expenses,L('Ukupno','Total'),eur(costs));pair(expenses,L('Dnevni prosjek','Daily average'),eur(costs/a.length));
  pair(expenses,L('Razlika nakon evidentiranih troškova','Balance after recorded expenses'),eur(net-costs));
 }
 expenses.append(minor(L('Unos troškova je isključen. Izvještaj obuhvaća samo teretanu IGK-a. Osobni saldo studenata nije uključen.','Expense entry is disabled. This report covers IGK gym only. Personal student balances are excluded.')));
 const columns=['gross','reversed','net','cash','card','membership','single','costs'];
 const heads=[L('Datum','Date'),L('Uplate','Gross'),L('Storna','Reversed'),L('Nakon storna','Net'),tender('cash'),tender('card'),payType('month'),payType('single'),L('Troškovi','Expenses')];
 const rows=a.map(d=>[d.date,...columns.map(k=>d[k]==null?'':(d[k]/100).toFixed(2).replace('.',lang()==='hr'?',':'.'))]);
 const list=card(h,L('Po danima · EUR','Daily · EUR'),'stats',exportButton('EUR-'+a[0].date+'-'+a[a.length-1].date,heads,rows));
 const det=el('details','d-extra');det.append(el('summary','',L('Prikaži dnevne iznose','Show daily amounts')));list.append(det);
 const grid=stack();det.append(grid);table(grid,heads,a.slice().reverse().map(d=>[dateFmt(d.date),...columns.map(k=>eur(d[k]))])); 
}
function dashboard(){
 const range=period(),money=stack(),live=stack();host.append(money,live);
 const draw=signature(),drawNow=signature();
 return async(valid,changes)=>{
  const dates=range(),all=['clock','sync','check'].some(k=>changes.has(k));
  const jobs=[];
  if(all||['period','shifts','expenses','payments'].some(k=>changes.has(k)))jobs.push(rpc('igk_admin_finance',dates).then(res=>{
   if(valid()){const x=readReport(res,dates,true);draw(x,()=>financePanel(money,x,true));}
  }));
  if(all||(!changes.has('period')&&!(changes.size===1&&changes.has('rent'))))jobs.push(rpc('igk_admin_now').then(r=>{
   if(!valid())return;const x=r.data;
   drawNow(x||null,()=>{
    live.replaceChildren();if(!Number.isInteger(x?.students))return failed(live);
    const [l,b]=split(live),a=card(l,L('Danas u domu','Residence now'),'home',jump('stats',L('Statistika','Statistics')));
    const warn=card(b,L('Za provjeru','Needs attention'),'issues');
    shortcut(a,'students',L('Aktivni studenti','Active residents'),x.students);
    shortcut(a,'gym',L('Aktivne članarine','Active memberships'),x.members,'good');
    shortcut(a,'gym',L('U teretani','In gym'),x.inside+' / 6');
    shortcut(a,'custody',L('Iskaznice na recepciji','Cards at reception'),x.cards);
    shortcut(a,'inventory',L('Posuđeno predmeta','Items on loan'),x.loans);
    for(const [k,t,v] of [['issues',L('Neriješene prijave','Open issues'),x.issues],['inventory',L('Prijave oštećenja','Damage reports'),x.damage],['inventory',L('Nepotvrđene zalihe','Unconfirmed stock'),x.unconfirmed],['custody',L('Provjera domskih','Card checks'),x.verify],['activities',L('Današnji kvarovi uređaja','Machine outages today'),x.faults],['gym',L('Istekao termin treninga','Overdue training sessions'),x.late],['gym',L('Otvoreni događaji u teretani','Open gym events'),x.events],['gym',L('Nedostaje kartica teretane','Missing gym card'),x.key==='missing'?1:0]])if(v)shortcut(warn,k,t,v,'warm');
    if(warn.childElementCount===1)empty(warn,L('Nema novih upozorenja.','All clear.'));
    warn.append(minor(x.shift?L('Smjena teretane od ','Gym shift since ')+stamp(x.shift):L('Nema otvorene smjene teretane.','No open gym shift.')));
   });
  }));
  await Promise.all(jobs);
 };
}
// IGK smještaj. Zbrajamo iznose u centima samo za potvrđene dane naplate.
function rentReport(result,range){
 const r=result?.data;
 if(result?.error||!r||r.start!==range.p_from||r.end!==range.p_to||
    !Array.isArray(r.days)||r.days.length>days(r.start,r.end))return null;
 const fields=['payments','cash_count','card_count','bank_count','total','cash','card','bank'];
 const totals=Object.fromEntries(fields.map(k=>[k,0]));
 let last='';
 for(const d of r.days){
  if(!d||typeof d.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||
     d.date<r.start||d.date>r.end||d.date<=last||!Number.isFinite(Date.parse(d.date))||add(d.date,0)!==d.date||
     !fields.every(k=>Number.isSafeInteger(d[k])&&d[k]>=0)||
     d.payments===0||d.cash_count+d.card_count+d.bank_count!==d.payments||d.cash+d.card+d.bank!==d.total||
     ['cash','card','bank'].some(k=>d[k]<d[k+'_count']||(!d[k+'_count']&&d[k])))return null;
  last=d.date;
  for(const k of fields){totals[k]+=d[k];if(!Number.isSafeInteger(totals[k]))return null;}
 }
 return {...r,totals};
}
function showRentFinance(h,r){
 const open=h.querySelector('details')?.open;
 h.replaceChildren();
 if(!r)return failed(h);
 const {totals,days:paidDays,start,end}=r;
 const {total,payments}=totals,span=days(start,end);
 const m=kpis(h,[
  [L('Ukupno naplaćeno','Total collected'),eur(total),L('Gotovina, kartice i banka','Cash, card and bank')],
  [L('Prosječna uplata','Average payment'),eur(payments?total/payments:null),L('Po plaćenom računu','Per paid invoice')],
  [L('Dnevni prosjek','Daily average'),eur(total/span),L('Uključuje dane bez uplata','Includes days without payments')],
  [L('Broj uplata','Payments'),num(payments),L('Dani s uplatama','Days with payments')+' · '+paidDays.length+'\u00a0/\u00a0'+span]
 ]);
 m.firstChild.classList.add('a-highlight');

 const [left,right]=split(h);
 const flow=card(left,L('Prihod od smještaja','Accommodation receipts'),'finance');
 // Rent only returns dates with payments. Keep the same time axis as the gym.
 const byDate=new Map(paidDays.map(d=>[d.date,d.total]));
 const series=Array.from({length:span},(_,i)=>{
  const date=add(start,i);
  return {date,total:byDate.get(date)??0};
 });
 chart(flow,series,'total',eur);
 flow.append(minor(!payments
  ?L('U odabranom razdoblju nema evidentiranih uplata za smještaj.','No rent payments were recorded in this period.')
  :L('Za bankovne uplate vrijedi datum s izvoda. Za gotovinu i kartice vrijedi datum evidencije.','Bank transfers use the statement date. Cash and card payments use the date recorded.')));

 const methods=card(right,L('Način plaćanja','Payment methods'),'items');
 const bank=L('Banka','Bank transfer');
 const plural=new Intl.PluralRules(lang()==='hr'?'hr':'en');
 for(const k of ['cash','card','bank']){
  const n=totals[k+'_count'],type=plural.select(n);
  const count=num(n)+' '+L(type==='few'?'uplate':'uplata',type==='one'?'payment':'payments');
  meter(methods,(k==='bank'?bank:tender(k))+' · '+count,totals[k],total,eur(totals[k]),k);
 }

 const keys=['cash','card','bank','total'];
 const heads=[L('Datum naplate','Payment date'),L('Broj uplata','Payments'),tender('cash'),tender('card'),bank,L('Ukupno','Total')];
 const rows=paidDays.map(d=>[d.date,d.payments,...keys.map(k=>(d[k]/100).toFixed(2).replace('.',lang()==='hr'?',':'.'))]);
 const csv=exportButton('smjestaj-EUR-'+start+'-'+end,heads.map((s,i)=>i>1?s+' (EUR)':s),rows);
 csv.setAttribute('aria-label',L('Preuzmi dnevne uplate za smještaj u CSV-u','Download daily rent payments as CSV'));
 csv.disabled=!payments;
 const list=card(h,L('Po danima · EUR','Daily · EUR'),'stats',csv);
 const details=el('details','d-extra'),body=stack();
 details.append(el('summary','',L('Prikaži dnevne iznose','Show daily amounts')),body);
 details.open=!!open;
 table(body,heads,paidDays.slice().reverse().map(d=>[dateFmt(d.date),num(d.payments),...keys.map(k=>eur(d[k]))]));
 for(const row of body.querySelectorAll('tbody tr')){
  for(let i=1;i<heads.length;i++)row.cells[i].dataset.label=heads[i];
 }
 list.append(details);
}
function financePage(){
 const get=period(),summary=stack(),receipts=stack();
 function section(key,title,content,side){
  const heading=el('h2','',title);
  heading.prepend(icon(key));
  const block=stack(wrap('d-cardtop rf-heading',heading,side),content);
  block.classList.add('rf-'+key);
  host.append(block);
 }
 receipts.setAttribute('aria-live','polite');
 section('rent',L('Smještaj','Accommodation'),receipts,jump('rent',L('Otvori račune','View invoices')));
 section('gym',L('Teretana','Gym'),summary);
 const p=card(host,L('Promet teretane','Gym transactions'),'finance'),sel=choices([['payments',L('Uplate i storna','Payments and reversals')],['expenses',L('Troškovi','Expenses')],['corrections',L('Ispravci recepcije','Reception corrections')]]);
 const area=stack();p.append(field(L('Evidencija','Ledger'),sel),area);let log;
 function choose(){
  area.replaceChildren();
  log=recordsView(area,(h,a)=>{
   if(sel.value==='expenses')return table(h,[L('Datum','Date'),L('Kategorija','Category'),L('Iznos','Amount')],a.map(x=>[dateFmt(x.paid_on),x.category,eur(x.amount_cents)]));
   if(sel.value==='corrections')return table(h,[L('Vrijeme','Time'),L('Djelatnik','Staff'),L('Ispravak','Correction'),L('Razlog','Reason')],a.map(x=>[stamp(x.at_time),personName(x),x.action==='void'?L('Storno','Reversal'):L('Dolazak','Arrival'),x.reason]));
   table(h,[L('Vrijeme','Time'),L('Student','Student'),L('Vrsta','Type'),L('Način','Method'),L('Iznos','Amount')],a.map(x=>[stamp(x.moment),personName(x),(x.reversal?L('Storno · ','Reversal · '):'')+payType(x.kind),tender(x.method),eur(x.cents)]));
  },sel.value==='payments'?[allOpt(),['cash',tender('cash')],['card',tender('card')],['month',payType('month')],['single',payType('single')],['void',L('Storna','Reversals')]]:[allOpt()]);
 }
 choose();sel.onchange=()=>{choose();reload('filter');};
 let draw=signature(),drawRent=signature(),periodKey='',rentPending=false,gymPending=false;
 return async(valid,changes)=>{
  const dates=get(),key=dates.p_from+'/'+dates.p_to,jobs=[];
  const changed=key!==periodKey;
  if(changed){
   periodKey=key;draw=signature();drawRent=signature();
   const loading=()=>minor(L('Učitavanje…','Loading…'));
   receipts.replaceChildren(loading());summary.replaceChildren(loading());
  }
  // Novi odabir može prekinuti prethodni zahtjev. Ne ostavljaj iznose za stari raspon.
  if(changed||rentPending||['sync','check','clock','period','rent'].some(k=>changes.has(k))){
   rentPending=true;
   jobs.push(rpc('igk_rent_finance',dates).then(result=>{
    if(!valid())return;
    rentPending=false;
    const r=rentReport(result,dates);
    drawRent(r,()=>showRentFinance(receipts,r));
   }));
  }
  const onlyRent=changes.size===1&&changes.has('rent');
  if(changed||!onlyRent||gymPending)jobs.push(log(valid,dates,sel.value));
  if(changed||gymPending||[...changes].some(k=>!['rent','filter','page'].includes(k))){
   gymPending=true;
   jobs.push(rpc('igk_admin_finance',dates).then(r=>{
    if(!valid())return;
    gymPending=false;
    const x=readReport(r,dates,true);draw(x,()=>financePanel(summary,x));
   }));
  }
  await Promise.all(jobs);
 };
}
function statsPage(){
 const get=period(),root=stack(),draw=signature();host.append(root);
 return async valid=>{
  const dates=get(),res=await rpc('igk_admin_stats',dates);if(!valid())return;
  const r=readReport(res,dates,false);
  draw(r,()=>{
   root.replaceChildren();if(!r)return failed(root);
   const a=r.days,S=k=>sum(a,k),keys=['laundry','dryers','gym','playstation','sports','games'];
   kpis(root,[[label('laundry'),S('laundry'),L('Termini po 30 min','30-minute slots'),'laundry'],[label('dryers'),S('dryers'),L('Termini po 30 min','30-minute slots'),'dryers'],[label('gym'),S('gym'),L('Stvarni dolasci','Check-ins'),'gym'],[label('playstation'),S('playstation'),L('Ulazaka','Visits'),'playstation']]);
   const selected=choices(keys.map(k=>[k,label(k)]),'gym');
   selected.setAttribute('aria-label',L('Aktivnost','Activity'));
   const graph=card(root,L('Korištenje po razdoblju','Usage over time'),'stats',selected),plot=stack();graph.append(plot);
   const show=()=>{plot.replaceChildren();chart(plot,a,selected.value,num);plot.append(minor(L('Dnevni prosjek · ','Daily average · ')+num(S(selected.value)/a.length)));};
   selected.onchange=show;show();
   const [l,b]=split(root),usage=card(l,L('Rezervirani termini','Reserved machine slots'),'laundry'),equipment=card(b,L('Posudbe i prijave','Loans and reports'),'inventory');
   const max=Math.max(1,...r.devices.map(x=>x.slots));
   for(const k of ['laundry','dryers'])for(let i=1;i<=5;i++){
    const n=r.devices.find(d=>d.activity_code===k&&d.machine_number===i)?.slots||0;
    meter(usage,(k==='laundry'?L('Perilica','Washer'):L('Sušilica','Dryer'))+' '+i,n,max,n,k);
   }
   usage.append(minor(L('Broje se neotkazani termini prema datumu rezervacije. Otkazano · ','Non-cancelled slots by scheduled date. Cancelled · ')+S('machineCancelled')));
   for(const [key,val] of [[label('sports'),S('sports')],[label('games'),S('games')],[L('Vraćeno predmeta','Items returned'),r.returns],[L('Od toga oštećeno','Returned damaged'),r.damaged],[L('Vraćene domske','Cards returned'),r.cards],[L('Pristigle prijave','Reports received'),r.reports],[L('Riješene prijave','Resolved reports'),r.resolved]])pair(equipment,key,val);
   const head=[L('Datum','Date'),...keys.map(label),L('Otkazani termini uređaja','Cancelled machine slots'),L('Teretana · nedolasci','Gym no-shows'),L('Teretana · otkazano','Gym cancellations')];
   const rows=a.map(d=>[d.date,...keys.map(k=>d[k]),d.machineCancelled,d.missed,d.cancelled]);
   const detail=card(root,L('Dnevna statistika','Daily statistics'),'stats',exportButton('stats-'+dates.p_from+'-'+dates.p_to,head,rows));
   table(detail,head,rows.slice().reverse());
  });
 };
}

 const actionName=a=>L(...({payment_recorded:['Uplata evidentirana','Payment recorded'],reservation_created:['Rezervacija kreirana','Booking created'],reservation_cancelled:['Rezervacija otkazana','Booking cancelled'],reservation_missed:['Nedolazak','No-show'],visit_started:['Ulazak','Check-in'],visit_ended:['Izlazak','Check-out'],gym_access_card_issued:['Kartica izdana','Access card issued'],gym_access_card_returned:['Kartica vraćena','Access card returned'],gym_access_card_missing:['Kartica nije vraćena','Access card missing'],gym_access_card_reconciled:['Kartica razdužena','Access card reconciled'],activity_closed:['Zatvaranje','Closure created'],closure_stopped:['Zatvaranje ukinuto','Closure ended'],closure_occurrence_skipped:['Termin zatvaranja preskočen','Closure occurrence skipped']}[a]||[a,a]));
 const opNames={card_location:['Lokacija kartice','Card location'],cleaning_completed:['Čišćenje izvršeno','Cleaning completed'],fault_reported:['Kvar prijavljen','Fault reported'],maintenance_started:['Održavanje započeto','Maintenance started'],maintenance_completed:['Održavanje završeno','Maintenance completed'],shift_note:['Napomena smjene','Shift note']};
 const opName=x=>L(...(opNames[x]||['Nepoznat događaj','Unknown event']));
const roleLabel=s=>s==='admin'?L('Administrator','Admin'):L('Recepcija','Reception');
const translateAction=k=>{
 const names={machine_disabled:['Uređaj u kvaru','Machine disabled'],machine_enabled:['Uređaj vraćen u rad','Machine restored'],equipment_borrowed:['Posudba','Loan'],equipment_returned:['Povrat predmeta','Return'],inventory_item_added:['Dodan predmet','Item added'],inventory_updated:['Promjena zalihe','Stock change'],damage_report_resolved:['Oštećenje obrađeno','Damage resolved'],residence_card_received:['Preuzeta domska','Card held'],residence_card_returned:['Vraćena domska','Card returned'],issue_status_changed:['Promjena statusa prijave','Report updated'],announcement_published:['Nova objava','Post published'],announcement_withdrawn:['Objava povučena','Post withdrawn'],reservation_updated:['Promjena termina','Booking updated']};
 return names[k]?L(...names[k]):actionName(k).replace(/_/g,' ');
};
function auditPage(){
 const get=period(),user=new URLSearchParams(location.search).get('staff'),forced=uuid(user)?user:'';
 const list=card(host,forced?L('Radnje odabranog zaposlenika','Selected employee activity'):L('Radnje osoblja','Staff activity'),'audit',forced?jump('audit',L('Svi zaposlenici','All staff')):null);
 const modules=[...activities,'issues','reception','cards'];
 const titles=k=>k==='reception'?roleLabel(k):label(k==='cards'?'custody':k);
 const log=recordsView(list,(h,rows)=>table(h,[L('Vrijeme','Time'),L('Djelatnik','Staff'),L('Modul','Service'),L('Radnja','Action')],rows.map(x=>[stamp(x.occurred_at),x.actor_label+' · '+roleLabel(x.actor_role),titles(x.module),translateAction(x.action_code)])),
 forced?[allOpt()]:[allOpt(),...modules.map(k=>[k,titles(k)])]);
 list.append(minor(L('Za storna i ispravke dolazaka otvori Financije → Ispravci recepcije.','For reversals and corrected arrivals, open Finances → Reception corrections.')),tools(jump('finance'),jump('staff')));
 return valid=>log(valid,get(),'audit',forced||undefined);
}
function shifts(where){
 const area=card(where,L('Predane smjene teretane','Closed gym shifts'),'staff');
 area.append(minor(L('Razdoblje se odnosi na trenutak predaje smjene. Iznosi su nakon storna u toj smjeni.','Dates refer to handover times. Totals include reversals posted within that shift.')));
 return recordsView(area,(h,rows)=>table(h,[L('Početak','Start'),L('Predaja','Handover'),L('Djelatnik','Staff'),tender('cash'),tender('card'),L('Storna','Reversals')],rows.map(x=>{
  const t=x.totals||{};return [stamp(x.opened_at),stamp(x.closed_at),personName(x),eur(t.cash-t.cash_void),eur(t.card-t.card_void),t.voids];
 })),[allOpt()]);
}
function gymPage(){
 const get=period(),root=stack(),current=stack();host.append(current,root);
 const d=card(host,L('Rezervacije i dolasci','Bookings and attendance'),'gym');
 const statuses={active:L('U teretani','Training'),booked:L('Rezervirano','Booked'),cancelled:L('Otkazano','Cancelled'),missed:L('Nedolazak','Missed'),done:L('Završeno','Completed'),over:L('Prekoračenje','Overrun')};
 const log=recordsView(d,(h,a)=>table(h,[L('Student','Student'),L('Termin','Booking'),L('Status','Status'),L('Ulazak','Entry'),L('Izlazak','Exit'),L('Kasni','Overrun')],a.map(x=>[personName(x),stamp(x.starts_at)+' – '+timeOf(x.ends_at),statuses[x.status],x.started_at?stamp(x.started_at):'—',x.ended_at?stamp(x.ended_at):'—',x.overtime_minutes?x.overtime_minutes+' min':'—'])),[allOpt(),...Object.entries(statuses)]);
 const events=card(host,L('Evidencija teretane','Gym operations'),'notes'),filter=choices([allOpt(),...Object.entries(opNames).map(([k,t])=>[k,L(...t)])]),history=stack();
 let offset=0;events.append(field(L('Događaj','Event'),filter),history);filter.onchange=()=>{offset=0;reload('ops');};
 const redraw=signature(),draw=signature();
 return async(valid,changes)=>{
  const dates=get();if(changes.has('period'))offset=0;
  const jobs=[log(valid,dates,'visits')];
  jobs.push(query('gym_operations_log','id,event_type,recorded_at,recorded_by,note',q=>{
   if(filter.value)q=q.eq('event_type',filter.value);
   return q.gte('recorded_at',wallISO(dates.p_from,0)).lt('recorded_at',wallISO(add(dates.p_to,1),0)).order('recorded_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+25);
  }).then(async r=>{
   if(!valid())return;const people=await names((r.data||[]).map(x=>({student_id:x.recorded_by})),valid);
   if(!valid())return;history.replaceChildren();if(!ok(r))return failed(history);
   for(const x of r.data.slice(0,25))row(history,opName(x.event_type),[stamp(x.recorded_at),people.has(x.recorded_by)?full(people.get(x.recorded_by)):'',x.note].filter(Boolean).join(' · '));
   if(!r.data.length)empty(history,L('Nema zapisa.','No records.'));pager(history,offset,r.data.length>25,n=>{offset=n;reload('ops');});
  }));
  if(!changes.has('page')&&!changes.has('filter')&&!changes.has('ops')){
   jobs.push(Promise.all([rpc('igk_admin_stats',dates),rpc('igk_admin_finance',dates)]).then(([s,p])=>{
    if(!valid())return;
    const r=readReport(s,dates,false),fin=readReport(p,dates,true);
    draw([r,fin],()=>{
     root.replaceChildren();if(!r||!fin)return failed(root);
     const a=r.days,S=k=>sum(a,k);
     kpis(root,[[L('Nakon storna','After reversals'),eur(sum(fin.days,'net')),L('Detalji uplata','Payment details'),'finance'],[L('Dolasci','Visits'),S('gym'),L('Studenata · ','Students · ')+r.users],[L('Prosječno trajanje','Mean duration'),r.duration==null?'—':r.duration+' min',L('Završeni treninzi','Completed sessions')],[L('Nedolasci','No-shows'),S('missed'),L('Otkazano · ','Cancelled · ')+S('cancelled')]]);
     const [a1,b1]=split(root);chart(card(a1,L('Stvarni dolasci','Actual visits'),'stats'),a,'gym',num);
     const b=card(b1,L('Najčešći sati dolaska','Peak arrival hours'),'gym'),top=r.hours.slice().sort((x,y)=>y.n-x.n).slice(0,4);
     for(const x of top)meter(b,clock(x.hour*60)+' – '+clock((x.hour+1)*60),x.n,top[0].n,x.n);
     if(!top.length)empty(b,L('Nema dolazaka.','No visits.'));
     pair(b,L('Prekoračenja','Overruns'),r.overruns+' · '+r.extra+' min');
     root.append(minor(L('Dolasci se broje prema stvarnom ulasku, otkazivanja i nedolasci prema datumu termina.','Attendance uses check-in dates. Cancellations and missed visits use booking dates.')));
    });
   }));
   jobs.push(Promise.all([rpc('igk_admin_now'),rpc('get_igk_gym_card_location'),rpc('gym_occupancy'),rpc('activity_closure_schedule',{p_from:wall().date,p_through:add(wall().date,30)}),query('gym_bookings','student_id,started_at,ends_at',z=>z.eq('status','active').order('ends_at').limit(25))]).then(async([state,loc,occ,cl,active])=>{
    if(!valid())return;const x=state.data,c=loc.data,o=occ.data?.[0],id=c?.holder_student_id||c?.missing_owner;
    const map=await names([{student_id:id},...(active.data||[])],valid);if(!valid())return;
    redraw([x,c,o,cl.data,active.data,[...map]],()=>{
     current.replaceChildren();if(!x)return failed(current);
     const box=card(current,L('Trenutno stanje','Current status'),'gym',jump('students',L('Članarine','Memberships'),'students',false,'?filter=member'));
     const where={held:L('Predano','Issued'),reception:L('Na recepciji','At reception'),with_student:L('Kod studenta','With student'),in_gym:L('U teretani','In gym'),missing:L('Nije vraćena','Missing'),unknown:L('Provjeriti','Verify')};
     const key=where[c?.location]||where[x.key]||'—';
     box.append(tools(tag(x.inside+' / '+(o?.capacity||6)),tag(o?o.is_open?L('Otvoreno','Open'):L('Ulaz zatvoren','Entry closed'):'—',o?.is_open?'good':'warm'),tag(L('Članarine · ','Members · ')+x.members),tag(L('Istekao termin · ','Overdue · ')+x.late,x.late?'warm':'')));
     pair(box,L('Kartica teretane','Gym key'),key,map.has(id)?full(map.get(id)):'');
     const eventNames={cleaning:L('Čišćenje','Cleaning'),fault:L('Kvar','Fault'),other:L('Privremeno zatvaranje','Temporary closure'),card:L('Problem s karticom teretane','Gym key issue'),id_left:L('Ostavljena domska','Card left behind'),id_missing:L('Nestala domska','Missing residence card')};
     for(const e of x.event_list||[])pair(box,eventNames[e.kind]||L('Događaj','Event'),e.n,e.deadline?L('Do ','Through ')+stamp(e.deadline):'');
     if(ok(active)&&active.data.length){
      const inRoom=el('details','d-extra');inRoom.append(el('summary','',L('Tko je trenutačno u teretani','Current visitors')));
      const visits=stack();inRoom.append(visits);
      for(const v of active.data)row(visits,map.has(v.student_id)?full(map.get(v.student_id)):'—',stamp(v.started_at)+' – '+timeOf(v.ends_at),
       Date.parse(v.ends_at)<Date.now()?tag(L('Termin istekao','Overdue'),'warm'):null);
      box.append(inRoom);
     }else if(x.inside)box.append(minor(L('Popis prisutnih trenutačno nije dostupan.','Visitor list unavailable.')));
     const next=cl.data?.find(x=>x.activity_code==='gym'&&Date.parse(x.ends_at)>Date.now());
     box.append(tools(jump('closures'),jump('custody'),jump('audit')));
     if(next)box.append(minor(L('Zatvaranje · ','Closure · ')+stamp(next.starts_at)+' – '+stamp(next.ends_at)));
    });
   }));
  }
  await Promise.all(jobs);
 };
}


const statuses=()=>({received:L('Zaprimljeno','Received'),reviewed:L('Pregledano','Reviewed'),progress:L('U rješavanju','In progress'),resolved:L('Riješeno','Resolved')});
const categories=()=>({laundry:label('laundry'),dryers:label('dryers'),room:L('Soba','Room'),internet:'Internet',veselica:'Veselica',sports:label('sports'),games:label('games'),common:L('Zajednički prostor','Common area'),other:L('Ostalo','Other')});
async function reportDetail(x,p){
 const m=modal(x.title,[p?full(p):'',detail(p),x.location,stamp(x.created_at)].filter(Boolean).join(' · '));
 const states=statuses(),next={received:'reviewed',reviewed:'progress',progress:'resolved'}[x.status],history=stack();
 m.content.append(tag(states[x.status]),el('p','d-copytext',x.description),el('h3','',L('Tijek prijave','Progress')),history);
 m.foot.append(action(L('Zatvori','Close'),()=>dismiss()));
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
 bar.append(jump('newClosure',label('newClosure'),'plus',true));
 const a=card(host,L('Raspored','Schedule'),'closures'),today=wall().date,from=dateInput(today,today,add(today,366));
 const kind=choices([['',L('Sve aktivnosti','All activities')],...activities.map(k=>[k,label(k)])]);
 const list=stack();a.append(tools(field(L('Od datuma','Starting on'),from),field(L('Aktivnost','Activity'),kind),action(L('Danas','Today'),()=>{from.value=wall().date;reload('search');})),list);
 let rows=[];
 function draw(){
  list.replaceChildren();
  for(const x of rows.filter(x=>Date.parse(x.ends_at)>Date.now()&&(!kind.value||x.activity_code===kind.value))){
   const b=stack(),ops=[];if(['laundry','dryers'].includes(x.activity_code)&&x.recurrence!=='once')ops.push(action(L('Preskoči termin','Skip occurrence'),()=>endClosure(x,true)));
   if(['laundry','dryers'].includes(x.activity_code))ops.push(action(x.recurrence==='once'?L('Prekini','End'):L('Prekini ponavljanje','End series'),()=>endClosure(x,false)));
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
function newClosurePage(){
 const activities=['laundry','dryers'];
 bar.append(jump('closures',L('Raspored','Schedule'),'closures'));
 const a=card(host,L('Odaberi skupinu uređaja','Select machines'),'closures'),items=wrap('d-grid'),choicesByKey=new Map();
 for(const key of activities){const c=check(label(key));c.x.type='radio';c.x.name='admin-closure';c.x.className='';c.x.disabled=true;items.append(c.node);choicesByKey.set(key,c.x);}
 a.append(minor(L('Perilice i sušilice zatvaraju se zasebno. Ako se termin preklapa s rezervacijom, odaberi drugo vrijeme.','Schedule washers and dryers separately. Choose another time if an existing reservation overlaps.')),items);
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
  if(targets.length!==1){err.textContent=L('Odaberi perilice ili sušilice.','Choose washers or dryers.');return;}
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

const canRelease=x=>x?.status==='ready'&&Number(x.outstanding_units)===0&&Array.isArray(x.obligations)&&x.obligations.length===0&&uuid(x.custody_id);
function showCard(where,x){
 const section=stack(),free=canRelease(x);section.classList.add('d-custody');where.append(section);
 const who=full(x),desc=[detail(x),stamp(x.opened_at)].filter(Boolean).join(' · ');
 row(section,who,desc,tag(x.needs_verification?L('Provjeri lokaciju','Verify location'):L('Na recepciji','At reception')),free?tag(L('Za povrat','Ready for return'),'good'):tag(L('Zaduženo · ','Outstanding · ')+x.outstanding_units,'warm'));
 for(const item of x.obligations||[]){
  const k=item.activity_code==='gym_key'?'gym':item.activity_code;
  const title=(lang()==='en'?item.label_en:item.label_hr)||label(k);
  const control=['sports','games'].includes(k)?jump('inventory',L('Pregled','View'),'',false,'#'+k):jump(k,L('Pregled','View'));
  row(section,title+' × '+item.remaining,item.started_at?stamp(item.started_at):'',control);
 }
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
 m.foot.append(jump('custody'),action(L('Zatvori','Close'),()=>dismiss()));
}

function directory(){
 const staff=view==='staff',get=staff?period():null;
 const opts=[allOpt(),['active',L('Aktivni','Active')],['inactive',L('Neaktivni','Inactive')],...(staff?[['admin',roleLabel('admin')],['reception',roleLabel('reception')]]:[['member',L('Aktivna članarina','Active membership')],['expired',L('Istekla članarina','Expired membership')],['nomember',L('Bez članarine','No membership')],['held',L('Domska na recepciji','Card held')]])];
 const initial=new URLSearchParams(location.search).get('filter'),filter=choices(opts,opts.some(([k])=>k===initial)?initial:'');
 const q=input('search',staff?L('Ime ili prezime','First or last name'):searchHint()),list=stack(),count=minor('');
 filter.setAttribute('aria-label',L('Vrsta računa','Account filter'));
 const a=card(host,staff?L('Imenik djelatnika','Staff directory'):L('Evidencija studenata','Student directory'),view);
 a.append(tools(q,filter),count,list);
 const logs=staff?shifts(host):null;
 let skip=0,timer;
 const find=()=>{clearTimeout(timer);skip=0;cycle++;list.replaceChildren(minor(L('Tražim…','Searching…')));timer=setTimeout(()=>{if(q.isConnected)reload('search');},260);};
 q.oninput=filter.onchange=find;
 return async(valid,changes)=>{
  const jobs=[];
  if(logs&&!changes.has('search'))jobs.push(logs(valid,get(),'shifts'));
  if(!changes.has('page')&&!changes.has('period'))jobs.push(rpc('igk_admin_directory',{p_group:view,p_search:q.value.trim(),p_skip:skip,p_filter:filter.value||'all'}).then(r=>{
   if(!valid())return;list.replaceChildren();count.textContent='';
   if(!Array.isArray(r.data?.rows))return failed(list);
   const {rows,total}=r.data;
   count.textContent=L('Rezultati · ','Results · ')+total;
   for(const p of rows){
    const status=tag(p.active?L('Aktivan','Active'):L('Neaktivan','Inactive'),p.active?'good':'');
    if(staff)row(list,full(p),roleLabel(p.role),status,jump('audit',L('Radnje','Activity'),'audit',false,'?staff='+encodeURIComponent(p.id)));
    else{
     const active=p.valid_until>wall().date;
     const member=p.valid_until?active?L('Članarina do uključivo ','Member through ')+dateFmt(add(p.valid_until,-1)):L('Članarina istekla','Expired membership'):L('Bez članarine','No membership');
     row(list,full(p),[detail(p),member,p.held?L('Domska na recepciji','Card at reception'):''].filter(Boolean).join(' · '),status,action(L('Detalji','Details'),()=>studentDetail(p)));
    }
   }
   if(!rows.length)empty(list,L('Nema odgovarajućih računa.','No matching accounts.'));
   pager(list,skip,total>skip+25,n=>{skip=n;reload('search');a.scrollIntoView({block:'start'});});
  }));
  await Promise.all(jobs);
 };
}
function itemName(x){return (lang()==='en'?x.name_en:x.name_hr)||x.name_hr||x.item_code;}
function stockEditor(key,x){
 const m=modal(x?itemName(x):L('Dodaj predmet','New item'),label(key));
 const total=qty(999,0,x?.total??0),out=qty(999,0,x?.unavailable??0),hr=input('text','',80),en=input('text','',80);
 if(!x)m.content.append(field(L('Naziv','Croatian name'),hr),field(L('Naziv na engleskom','English name'),en));
 m.content.append(field(L('Ukupna količina','Total stock'),total));
 if(x)m.content.append(field(L('Izvan uporabe','Out of service'),out),minor(L('Trenutno posuđeno · ','Currently on loan · ')+x.borrowed));
 const physical=check(L('Provjerio/la sam stvarno stanje zalihe.','I checked the stock count.'));m.content.append(physical.node);
 submit(m,x?L('Potvrdi zalihu','Confirm stock'):L('Dodaj predmet','Add item'),()=>{
  if(!physical.x.checked||!total.checkValidity()||!out.checkValidity()||Number(total.value)<Number(out.value)+(x?.borrowed||0))return L('Provjeri količine i potvrdi stanje. Ubroji i posuđene primjerke.','Check and confirm counts, including units on loan.');
  if(!x&&(!hr.value.trim()||!en.value.trim()))return L('Upiši oba naziva.','Enter both names.');
  return x?{name:'igk_admin_stock',args:{p_activity:key,p_item:x.item_code,p_total:Number(total.value),p_unavailable:Number(out.value),p_expected:x.updated_at,p_loaned:x.borrowed}}:
  {name:'loan_add_item',args:{p_activity:key,p_name_hr:hr.value.trim(),p_name_en:en.value.trim(),p_total:Number(total.value)}};
 });
}
function inventoryPage(){
 const key=['sports','games'].includes(location.hash.slice(1))?location.hash.slice(1):'sports';
 bar.append(jump('inventory',label('sports'),'sports',key==='sports','#sports'),jump('inventory',label('games'),'games',key==='games','#games'));
 const box=card(host,label(key),key,action(L('Dodaj predmet','Add item'),()=>stockEditor(key),true,'plus')),top=tools(),q=input('search',L('Naziv predmeta ili student','Item or student')),filter=choices([allOpt(),['unknown',L('Nepotvrđeno','Unconfirmed')],['loaned',L('Posuđeno','On loan')],['failure',L('Izvan uporabe','Out of service')],['damage',L('Prijave oštećenja','Damage reports')]]);
 filter.setAttribute('aria-label',L('Stanje zaliha','Stock status'));
 const list=stack();box.append(top,tools(q,filter),list);
 let data;
 function draw(){
  if(!data)return;
  list.replaceChildren();const {stock,loans,damage,people}=data;
  for(const x of stock){
   const code=x.item_code,held=loans.filter(v=>v.item_code===code),broken=damage.filter(v=>v.item_code===code),borrowed=sum(held,'remaining');
   const known=x.stock_confirmed&&Number.isInteger(x.total)&&Number.isInteger(x.unavailable);
   if(filter.value==='unknown'&&known||filter.value==='loaned'&&!borrowed||filter.value==='failure'&&!x.unavailable||filter.value==='damage'&&!broken.length)continue;
   if(!match(q.value,x.name_hr,x.name_en,...held.concat(broken).map(v=>full(people.get(v.student_id)))))continue;
   const block=wrap('d-mini');
   row(block,itemName(x),known?L('Ukupno ','Total ')+x.total+L(' · Posuđeno ',' · On loan ')+borrowed+L(' · Izvan uporabe ',' · Out of service ')+x.unavailable:L('Prije posudbe provjeri broj primjeraka.','Verify the count before lending.'),
    known?tag(L('Ispravno i slobodno · ','In stock · ')+(x.total-x.unavailable-borrowed),'good'):tag(L('Nepotvrđeno','Unconfirmed'),'warm'),
    action(known?L('Uredi','Edit'):L('Provjeri','Review'),()=>stockEditor(key,{...x,borrowed})));
   if(held.length||broken.length){
    const d=el('details','d-extra');d.append(el('summary','',L('Posudbe · ','Loans · ')+held.length+L('  /  Prijave · ','  /  Reports · ')+broken.length));block.append(d);
    const inner=stack();d.append(inner);d.open=filter.value==='damage'||filter.value==='loaned';
    for(const v of held)row(inner,people.has(v.student_id)?full(people.get(v.student_id)):'—',stamp(v.started_at),tag('× '+v.remaining));
    for(const v of broken)row(inner,L('Oštećenje','Damage')+' · '+stamp(v.created_at),v.description);
   }
   list.append(block);
  }
  if(!list.childElementCount)empty(list,L('Nema predmeta za odabrani prikaz.','No matching items.'));
 }
 const redraw=signature();
 q.oninput=filter.onchange=draw;
 return async valid=>{
  const [inventory,loans,reports]=await Promise.all([
   allRowsByCode(key,valid),
   allRows('equipment_loans','id,student_id,item_code,remaining,started_at',z=>z.eq('activity_code',key).gt('remaining',0),valid),
   allRows('loan_damage_reports','id,student_id,item_code,description,created_at',z=>z.eq('activity_code',key).is('resolved_at',null),valid)
  ]);
  if(!valid())return;
  if(!ok(inventory)||!ok(loans)||!ok(reports)){data=null;top.replaceChildren();redraw(null,()=>failed(list));return;}
  const people=await names([...loans.data,...reports.data],valid);if(!valid())return;
  data={stock:inventory.data,loans:loans.data,damage:reports.data,people};
  redraw([inventory.data,loans.data,reports.data,[...people]],()=>{
   top.replaceChildren(tag(L('Predmeta · ','Items · ')+data.stock.length),tag(L('Nepotvrđeno · ','Unconfirmed · ')+data.stock.filter(x=>!x.stock_confirmed).length),tag(L('Posuđeno · ','On loan · ')+sum(data.loans,'remaining')));
   draw();
  });
 };
}
async function allRowsByCode(key,valid){
 const data=[];
 for(let i=0;i<20&&valid();i++){
  const r=await query('loan_inventory','item_code,name_hr,name_en,stock_confirmed,total,unavailable,updated_at',z=>z.eq('activity_code',key).order('name_hr').order('item_code').range(i*200,i*200+199));
  if(!ok(r))return {error:true};data.push(...r.data);
  if(r.data.length<200)return {data};
 }
 return {error:true};
}
const rulesQuery=()=>query('residence_activities','activity_code,mode,rules,closure_allowed',q=>q.order('activity_code'));
function rulesText(r){
 const a=[];
 if(Array.isArray(r.opening))a.push(r.opening.join(' – '));
 else if(Number.isInteger(r.startHour)&&Number.isInteger(r.endHour))a.push(clock(r.startHour*60)+' – '+clock(r.endHour*60));
 if(Number.isInteger(r.capacity))a.push(L('Kapacitet · ','Capacity · ')+r.capacity);
 if(Number.isInteger(r.slotMinutes))a.push(L('Termin · ','Slot · ')+r.slotMinutes+' min');
 if(Number.isInteger(r.bookingDays))a.push(L('Dana unaprijed · ','Days ahead · ')+r.bookingDays);
 if(r.maxSlotsPerMachinePerDay)a.push(L('Dnevno po uređaju · ','Daily per machine · ')+r.maxSlotsPerMachinePerDay);
 if(Number.isInteger(r.maxMinutes))a.push(L('Dnevno · ','Daily · ')+r.maxMinutes+' min');
 if(r.cardRequired)a.push(L('Obvezna domska','Card required'));
 if(Array.isArray(r.cleaning)&&r.cleaningWeekday===2)a.push(L('Čišćenje utorkom ','Tuesday cleaning ')+r.cleaning.join(' – '));
 return a.join(' · ');
}
function activitiesPage(){
 bar.append(jump('closures',label('closures'),'closures'));
 const list=stack();host.append(list);
 return async valid=>{
  const [rules,now,l,d,faults]=await Promise.all([rulesQuery(),rpc('igk_admin_now'),machineSummary('laundry'),machineSummary('dryers'),query('machine_outages','activity_code,machine_number',q=>q.eq('outage_date',wall().date))]);
  if(!valid())return;list.replaceChildren();if(!ok(rules))return failed(list);
  const x=now.data;
  for(const key of activities){
   const r=rules.data.find(o=>o.activity_code===key),devices=key==='laundry'||key==='dryers';
   const nav=['sports','games'].includes(key)?jump('inventory',L('Otvori','Open'),'next',false,'#'+key):jump(key,L('Otvori','Open'),'next');
   const box=card(list,label(key),key,nav);
   const tags=tools(tag(!r?'—':r.mode==='off'?L('Isključeno','Off'):r.mode==='demo'?L('Testni način','Test mode'):r.mode));
   if(devices)tags.append(tag((key==='laundry'?l:d).text));
   if(key==='gym'&&x)tags.append(tag(L('Trenutno unutra · ','Inside now · ')+x.inside));
   if(key==='playstation'&&x)tags.append(tag(x.room?L('Zauzeto','Occupied'):L('Bez posjeta','No active visits')));
   box.append(tags,minor(rulesText(r?.rules||{})));
   if(devices&&ok(faults))for(const f of faults.data.filter(v=>v.activity_code===key))box.append(tag(L('Kvar uređaja ','Machine outage ')+f.machine_number,'warm'));
  }
 };
}
function pricesPage(){
 const list=card(host,L('Cijene usluga','Service prices'),'prices');const rows=stack();list.append(rows,minor(L('Prikazane su cijene iz pravila doma. Za pregled stvarnih uplata otvori Financije.','Prices come from the residence rules. View actual payments under Finances.')),tools(jump('finance'),jump('activities')));
 return async valid=>{
  const rules=await rulesQuery();if(!valid())return;rows.replaceChildren();if(!ok(rules))return failed(rows);
  for(const k of ['gym','laundry','dryers','playstation','sports','games']){
   const o=rules.data.find(x=>x.activity_code===k),r=o?.rules||{};
   const price=c=>o?.mode==='off'?L('Isključeno','Off'):Number.isInteger(c)?eur(c):L('Nije navedeno','Not specified');
   if(k==='gym'){pair(rows,L('Mjesečna članarina','Monthly membership'),price(r.membershipCents),label(k));
    pair(rows,L('Jednokratni trening','Single workout'),price(r.singleCents),r.singleMinutes?r.singleMinutes+' min':label(k));}
   else pair(rows,label(k),price(r.priceCents));
  }
 };
}
function settingsPage(){
 const info=card(host,L('Studentsko naselje','Residence'),'home');
 pair(info,'Ivan Goran Kovačić','IGK');pair(info,L('Vremenska zona','Time zone'),'Europe/Zagreb');
 pair(info,L('Račun','Account'),full(account),L('Administrator','Admin'));
 info.append(tools(jump('activities'),jump('prices'),jump('staff')));
 const select=choices(presets(),preferred()),box=card(host,L('Prikaz izvještaja','Report display'),'settings');
 const hint=minor(L('Postavka vrijedi u ovom pregledniku. Jezik i temu možeš promijeniti u zaglavlju.','Saved in this browser. Change language and theme in the header.'));
 box.append(field(L('Početno razdoblje','Default period'),select),hint,tools(action(L('Spremi postavku','Save preference'),()=>{
  try{localStorage.setItem(keyPref,select.value);toast(L('Postavka spremljena.','Preference saved.'));}catch{toast(L('Preglednik ne dopušta spremanje.','Browser storage unavailable.'),true);}
 },true)));
 return async()=>{};
}
function roomPage(){
 const box=card(host,L('Posjeti Veselici','Room visits'),'playstation'),list=stack(),catalog=card(host,L('Igre za PS5','PS5 games'),'games'),q=input('search',L('Naziv ili žanr','Title or genre')),grid=wrap('d-grid');
 box.append(list);catalog.append(q,grid);let games=[];
 const show=()=>{grid.replaceChildren();for(const x of games.filter(v=>match(q.value,v.title,v.genre_hr,v.genre_en)))grid.append(wrap('d-mini',el('strong','',x.title),minor(lang()==='hr'?x.genre_hr:x.genre_en)));
 if(!grid.childElementCount)empty(grid,L('Nema igara.','No results.'));};
 q.oninput=show;
 return async valid=>{
  const [r,cat,status]=await Promise.all([query('room_visits','id,student_id,started_at,ended_at',z=>z.eq('activity_code','playstation').order('started_at',{ascending:false}).limit(25)),
   query('room_game_catalog','title,genre_hr,genre_en,sort_order',z=>z.eq('activity_code','playstation').order('sort_order').limit(200)),rpc('room_availability')]);
  if(!valid())return;const people=await names(r.data||[],valid);if(!valid())return;
  list.replaceChildren();const state=status.data?.[0]?.status;
  list.append(tools(tag(({free:L('Slobodno','Free'),closed:L('Zatvoreno','Closed'),occupied:L('Zauzeto','Occupied')})[state]||'—'),jump('stats')));
  if(!ok(r))failed(list);else{
   list.append(minor(L('Posljednjih 25 posjeta','Last 25 visits')));
   table(list,[L('Student','Student'),L('Ulazak','Entry'),L('Izlazak','Exit')],r.data.map(x=>[people.has(x.student_id)?full(people.get(x.student_id)):'—',stamp(x.started_at),x.ended_at?stamp(x.ended_at):L('U tijeku','In progress')]));
  }
  games=cat.data||[];if(ok(cat))show();else failed(grid);
 };
}
window.addEventListener('hashchange',()=>{if(ready&&view==='inventory'){dismiss();void startPage();}});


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
  await ctrl.reconcile(host,changes.has('people')||changes.has(view)||changes.has('sync'));
 };
}
async function reload(change='sync'){
 if(!ready||!update)return;
 const seq=serial,n=++cycle,valid=()=>guard(seq)&&n===cycle;
 refreshing=true;
 try{
  const changes=change instanceof Set?change:new Set([change]);
  const alerts=alertsEnabled&&['sync','rent','check','people'].some(k=>changes.has(k));
  await Promise.all([update(valid,changes),alerts?refreshAlerts():null]);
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
   }else if(view==='rent'){
   dropRent();
   const page={owner:account.id,key:rentKey,seq:serial,paused:false};
   update=window.DormsyRentAdmin({client,uid:page.owner,rpc,L,el,btn,host,tools,stack,tag,row,card,minor,eur,stamp,dateFmt,timed,
    refreshAlerts,valid:()=>rentPage===page&&!page.paused&&guard(page.seq),toast});
   page.node=host.firstElementChild;page.update=update;
   rentPage=page;
  }else update=({home:dashboard,finance:financePage,stats:statsPage,gym:gymPage,audit:auditPage,students:directory,staff:directory,custody:custodyPage,inventory:inventoryPage,activities:activitiesPage,prices:pricesPage,settings:settingsPage,playstation:roomPage,issues:issuesPage,closures:closuresPage,newClosure:newClosurePage,laundry:devices,dryers:devices,board:boardPage})[view]();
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
document.addEventListener('visibilitychange',()=>{if(document.hidden){serial++;hide(true);}else retry();});
const alias=location.hash.slice(1);
if(view==='home'&&alias!=='home'&&Object.prototype.hasOwnProperty.call(pages,alias)){location.replace(path(alias));return;}
setMode();if(init())verify();


})();
