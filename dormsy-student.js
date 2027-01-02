/* Dormsy 2.10.0 | IGK, student. Staff and Trsat use their existing entry point. */
(()=>{'use strict';
const $=id=>document.getElementById(id),root=new URL('./',document.currentScript.src),site=document.body.dataset.site,role=document.body.dataset.role,view=document.body.dataset.restoredView;
if(site!=="igk"||role!=="student")return;
if(['watches','closures','balance'].includes(view)){
 location.replace(view==='balance'?'profil.html':'mainpage.html');return;
}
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

/* V2.8.0 · IGK. Data invalidations from SQL 94, 98 and 100.
 * All reads still go through the existing authenticated RPC / RLS client.
 * This module has no send path. A batch that arrives during a read is drained next. */
let gymStream=null, gymLeave=Promise.resolve(), gymCalendarUpdate=null;
function startGymStream(){
    if(document.hidden)return null;
    const seq=serial, actor=account.id;
    const valid=()=>!stopped&&seq===serial&&ready&&actor===account?.id&&
        account.role===role&&account.residenceId==='igk'&&!document.hidden;
    const student=role==='student', desk=view==='gym'&&role==='reception';
    const prefix='dom:v1:igk:gym:', channels=new Map(), dirty=new Set();
    let stopped=false, started=false, connected=false, inFlight=false, authorized=false;
    let flushTimer, scanTimer, retryTimer, pollTimer, retry=0, nextRead=0, state='';
    let lastDay=wall().date, watched=lastDay, lastSlot=Math.floor(wall().minute/30);
    let resolveInitial,dayJoin=null, failures=0;
    const initial=new Promise(r=>{resolveInitial=r;});
    const jitter=(min,range)=>Math.round(min+Math.random()*range);
    function routes(){
        const plan=new Map();
        if(['gym','home','bookings'].includes(view)){
            plan.set('state',['occupancy','rules','closures']);
            plan.set('student:'+actor,['payments','bookings','custody','operations']);
            if(view==='gym')plan.set('day:'+watched,['availability']);
        }
        if(view==='profile')plan.set('student:'+actor,['payments','custody']);
        if(view==='menza')plan.set('@menza',['menus']);
        plan.set('@'+actor,['inbox','issues','visits','loans','damage','my_machines',...(view==='profile'?['balance']:[]),'card','profile','preferences']);
        if(['laundry','dryers','home','playstation','sports','games','board','bookings'].includes(view))
            plan.set('@campus',['calendar','board',...(view==='board'?['polls']:[]),'sports','games','playstation','laundry','dryers']);
        if(['laundry','dryers'].includes(view))plan.set('@'+view,['schedule']);
        return plan;
    }
    function indicator(next=state){
        state=next;
        const node=$('gym-stream');
        if(!valid()||!node)return;
        const labels={joining:['Spajanje…','Connecting…'],live:['Uživo','Live'],
            fallback:['Periodička provjera','Periodic checks'],offline:['Nema veze','Offline']};
        node.dataset.state=next;node.textContent=L(...labels[next]);
    }
    function poll(){
        clearTimeout(pollTimer);
        if(!valid()||!routes().size)return;
        // Front desk checks the physical check-in snapshot even with a healthy socket.
        const ms=desk?(connected?jitter(14500,3500):jitter(8500,2500)):
            connected?jitter(78000,24000):jitter(24000,15000);
        pollTimer=setTimeout(()=>{
            if(valid()&&navigator.onLine!==false)request('check');
            poll();
        },ms);
    }
    function request(scope){
        if(!valid())return;
        dirty.add(scope);
        if(!started||inFlight||flushTimer||navigator.onLine===false)return;
        // A fixed first window prevents starvation if changes keep arriving.
        const ms=Math.max(nextRead-Date.now(),student?jitter(280,1550):jitter(170,300));
        flushTimer=setTimeout(drain,ms);
    }
    async function drain(){
        flushTimer=null;
        if(!valid()||!dirty.size||navigator.onLine===false)return;
        if(refreshing||writing||document.querySelector('dialog[open]:not(#da-header-notices)')){
            flushTimer=setTimeout(drain,500);return;
        }
        const changes=new Set(dirty);dirty.clear();inFlight=true;
        const any=(...keys)=>keys.some(k=>changes.has(k));
        const full=any('sync','check');
        nextRead=Date.now()+jitter(1500,900);
        try{
            const done=await refreshStudent(changes,valid);
            failures=0;
            if(done===false)for(const key of changes)dirty.add(key);
            
        }catch{
            nextRead=Date.now()+jitter(Math.min(60000,5000*2**Math.min(4,failures++)),5000);dirty.add('sync');
        }finally{
            inFlight=false;
            if(dirty.size)request(dirty.values().next().value);
        }
    }
    function remove(key){
        const rec=channels.get(key);if(!rec)return;
        channels.delete(key);
        const leaving=Promise.resolve().then(()=>client.removeChannel(rec.channel)).catch(()=>{});
        gymLeave=Promise.allSettled([gymLeave,leaving]).then(()=>{});
    }
    function scheduleRetry(){
        if(!valid()||retryTimer||navigator.onLine===false||!routes().size)return;
        const ms=Math.min(60000,4500*2**Math.min(retry++,4));
        retryTimer=setTimeout(()=>{
            retryTimer=null;
            if(!valid()||connected)return;
            for(const [key,rec] of channels)if(!rec.ok)remove(key);
            void connect();
        },jitter(ms,ms/2));
    }
    function checkStatus(){
        const plan=routes();
        const ok=navigator.onLine!==false&&[...plan.keys()].every(k=>channels.get(k)?.ok);
        if(!ok){
            if(connected){connected=false;poll();}
            indicator(navigator.onLine===false?'offline':'fallback');scheduleRetry();return;
        }
        clearTimeout(retryTimer);retryTimer=null;retry=0;
        if(!connected&&started&&plan.size){
            if(!dayJoin)request('sync');
            else if(!dayJoin.beforeRead)request('availability');
        }
        dayJoin?.resolve();dayJoin=null;
        connected=true;indicator('live');poll();resolveInitial();
    }
    let connectionRun=0;
    async function connect(){
        const run=++connectionRun;
        if(!valid())return;
        const plan=routes();
        for(const key of channels.keys())if(!plan.has(key))remove(key);
        if(!plan.size){checkStatus();return;}
        if(navigator.onLine===false){checkStatus();resolveInitial();return;}
        if(!connected)indicator('joining');
        try{
            await gymLeave;
            if(!valid()||run!==connectionRun)return;
            if(!authorized){
                await timed(()=>client.realtime.setAuth(),6000);
                if(!valid()||run!==connectionRun)return;
                authorized=true;
            }
            for(const [key,allowed] of plan){
                if(channels.has(key))continue;
                const channel=client.channel(key.startsWith('@')?'dom:v1:igk:students:'+key.slice(1):prefix+key,{config:{private:true}});
                const rec={channel,ok:false};channels.set(key,rec);
                const current=()=>valid()&&channels.get(key)===rec;
                channel.on('broadcast',{event:'invalidate'},packet=>{
                    const scope=packet?.payload?.scope;
                    if(!current())return;
                    if(!allowed.includes(scope)){
                        if(key!=='@'+view||!['laundry','dryers'].includes(view)||typeof scope!=='string'||scope!=='day:'+laundryController?.currentDay())return;
                        request('schedule');return;
                    }
                    if(key==='@campus'&&!relevantCampus(scope))return;
                    if(key.startsWith('day:')&&key!=='day:'+watched)return;
                    request(scope);
                }).subscribe(status=>{
                    if(!current())return;
                    if(status==='SUBSCRIBED'){
                        rec.ok=true;
                        if([...routes().keys()].every(k=>channels.get(k)?.ok))checkStatus();
                    }else if(['TIMED_OUT','CHANNEL_ERROR','CLOSED'].includes(status)){
                        if(!key.startsWith('day:')){dayJoin?.resolve();dayJoin=null;}
                        rec.ok=false;checkStatus();
                    }
                });
            }
            if([...plan.keys()].every(k=>channels.get(k)?.ok))checkStatus();
            else scheduleRetry();
        }catch{if(valid()&&run===connectionRun){authorized=false;checkStatus();resolveInitial();}}
    }
    async function watchDay(date,beforeRead=false){
        if(!student||view!=='gym'||!valid()||date===watched)return;
        const now=wall().date;
        if(![now,add(now,1),add(now,2)].includes(date))return;
        dayJoin?.resolve();dayJoin=null;
        if(connected){
            let resolve;const promise=new Promise(r=>{resolve=r;});
            dayJoin={promise,resolve,beforeRead};
        }
        const change=dayJoin;
        watched=date;connected=false;void connect();
        if(beforeRead&&change){
            try{await timed(()=>change.promise,950);}
            catch{change.beforeRead=false;}
        }
    }
    function scan(){
        if(!valid())return;
        const now=wall(),slot=Math.floor(now.minute/30);
        if(now.date!==lastDay){
            lastDay=now.date;watchDay(lastDay);request('sync');
        }else if(slot!==lastSlot)request('clock');
        lastSlot=slot;
    }
    function offline(){
        if(!valid())return;
        for(const k of channels.keys())remove(k);
        dayJoin?.resolve();dayJoin=null;authorized=false;connectionRun++;clearTimeout(retryTimer);retryTimer=null;checkStatus();
    }
    function online(){
        if(valid()){authorized=false;void connect();request('sync');}
    }
    function stop(){
        stopped=true;dayJoin?.resolve();dayJoin=null;resolveInitial();clearTimeout(flushTimer);clearTimeout(pollTimer);
        clearTimeout(retryTimer);clearInterval(scanTimer);dirty.clear();
        window.removeEventListener('offline',offline);window.removeEventListener('online',online);
        
        for(const k of channels.keys())remove(k);
    }
    window.addEventListener('offline',offline);window.addEventListener('online',online);
    
    scanTimer=setInterval(scan,2200);
    void connect();
    return {stop,watchDay,request,redraw:()=>indicator(),async begin(){
        // Subscribe first so a commit between the first read and join cannot be lost.
        // Never block the normal application indefinitely on a failed join.
        try{await timed(()=>initial,1250);}catch{}
        if(!valid())return;
        started=true;
        if(!connected)checkStatus();
        poll();if(dirty.size)request(dirty.values().next().value);
    }};
}

let laundryController,staffLaundryController,staffDryerController,gymReceptionController,gymAdminController;
function hide(){resetStudent();ready=false;gymStream?.stop();gymStream=null;gymCalendarUpdate=null;laundryController?.hide();staffLaundryController?.hide();staffDryerController?.hide();gymReceptionController?.hide();gymAdminController?.hide();const notices=$('da-header-notices');if(notices?.open)notices.close();for(const id of ['gym-confirm','gym-cancel-confirm']){const d=$(id);if(d?.open)d.close();}app.hidden=true;gate.hidden=false;}
function show(){gate.hidden=true;app.hidden=false;ready=true;}
function gateMsg(hr,en,retry=false){put('restored-gate-msg',L(hr,en));$('restored-retry').hidden=!retry;}
function login(reason=''){hide();const u=new URL('index.html',root);if(reason)u.searchParams.set('reason',reason);location.replace(u.href);}
function dest(a){return new URL((a.residenceId==='trsat'?'trsat/':'')+({student:'mainpage.html',reception:'recepcija.html',admin:'admin.html'}[a.role]),root).href;}
function validKey(k){if(typeof k!=='string')return false;if(/^sb_publishable_[A-Za-z0-9_-]+$/.test(k))return !k.includes('REPLACE_ME');try{let p=k.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');return JSON.parse(atob(p.padEnd(Math.ceil(p.length/4)*4,'='))).role==='anon';}catch{return false;}}
let studentSession;
function init(){const c=window.DOM_AUTH_CONFIG;try{const u=new URL(c.url);if(u.protocol!=='https:'||!u.hostname.endsWith('.supabase.co')||u.pathname!=='/'||u.search||u.hash||u.username||u.password||!validKey(c.key))throw Error();sessionStorage.setItem(sk+'-check','1');sessionStorage.removeItem(sk+'-check');if(!window.DormsySecurity)throw Error('SECURITY_INIT');
 if(role==='student' && window.DormsyStudentSession){
  studentSession=window.DormsyStudentSession.studentPage(()=>{serial++;login('expired');});
 }
 const storage=studentSession?.auth || {storage:sessionStorage,storageKey:sk};
 client=window.supabase.createClient(u.origin,c.key,{auth:{...storage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});window.DormsySecurity.attach(client);client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'&&!signingOut){serial++;login('expired');}});return true;}catch{gateMsg('Prijava nije dostupna. Provjeri konfiguraciju i vezu.','Authentication unavailable. Check your connection and configuration.',true);return false;}}
async function logout(){signingOut=true;serial++;hide();
 try{await timed(()=>Promise.resolve(window.DormsyAlerts?.logout(rpc)),1800);}catch{}
 gateMsg('Odjava…','Signing out…');let ok=false;try{ok=!(await timed(()=>client.auth.signOut({scope:'local'}),AUTH_TIMEOUT)).error;}catch{}finally{try{if(studentSession)studentSession.clear();else sessionStorage.removeItem(sk);}catch{}login(ok?'':'logoutError');}}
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
  if(seq!==serial)return;if(session.error)throw session.error;if(!session.data.session){studentSession?.clear();return login('expired');}
  const {data:ud,error:ue}=await check(()=>client.auth.getUser());
  if(seq!==serial)return;if(ue||!ud?.user){if(ue&&(!ue.status||ue.status===429||ue.status>=500))throw ue;return logout();}
  const {data:a,error:ae}=await check(()=>client.rpc('get_my_account'));
  if(seq!==serial)return;if(ae)throw ae;
  if(!a||a.status!=='ok'||a.id!==ud.user.id||!roles.includes(a.role)||!['igk','trsat'].includes(a.residenceId)){await logout();return;}
  // A saved student login can never become a persistent staff login.
  if(studentSession?.existing && a.role!=='student'){await logout();return;}
  if(a.role!==role||a.residenceId!==site){location.replace(dest(a));return;}
  if(studentSession?.upgrade?.(a)){location.reload();return;}
  account=a;user=ud.user;ready=true;
  if(studentSession?.existing && view==='home'){
   void window.DormsyAlerts?.resume?.(rpc,()=>ready && serial===seq && account?.id===a.id);
  }
  gymStream=startGymStream();
  if(gymStream)await gymStream.begin();
  if(seq!==serial||!ready)return;
  void render(true);void refreshUnread();void reminders();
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
/* Shared header: the existing module titles, cards and navigation remain unchanged. */
const isDashboard = (role === 'student' && view === 'home') ||
    (role === 'reception' && view === 'reception') ||
    (role === 'admin' && view === 'admin');
const headerPaths = {
    home:'<path d="M3 10 12 3l9 7M5 9v12h14V9M9 21v-7h6v7"/>',
    bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-9 12a3 3 0 0 0 6 0"/>',
    profile:'<circle cx="12" cy="8" r="3.5"/><path d="M4 21v-2a7 7 0 0 1 7-7h2a7 7 0 0 1 7 7v2"/>',
    moon:'<path d="M20.9 13.35A9 9 0 0 1 10.65 3.1a9 9 0 1 0 10.25 10.25Z"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
    logout:'<path d="M10 17l5-5-5-5m5 5H3m11-9h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5"/>'
};
function headerIcon(kind){
    const wrap=el('span');
    wrap.innerHTML=`<svg aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" viewBox="0 0 24 24">${headerPaths[kind]}</svg>`;
    return wrap.firstChild;
}
function headerLabel(node,hr,en,visible){
    const title=L(hr,en);
    node.setAttribute('aria-label',title);
    node.title=title;
    if(visible){let text=node.querySelector('.da-header-text');if(!text){text=el('span','da-header-text');node.append(text);}text.textContent=title;}
}
function updateHeaderLabels(){
    const header={
        profile:['Moj profil','My profile'],
        bookings:['Moje rezervacije','My bookings','Sve aktivnosti na jednom mjestu','All your activities in one place'],
        issues:['Prijava problema','Report a problem','Prijavi kvar i prati rješavanje','Report an issue and track its progress'],
        board:['Oglasna ploča','Noticeboard','Novosti i važne informacije doma','Residence news and updates'],
        menza:['Menza','Dining','Aktualni jelovnici Studentskog centra Rijeka','Daily menus from Student Centre Rijeka'],
        playstation:['Veselica','Veselica','PlayStation 5 i prostor za druženje','PlayStation 5 and common room'],
        gym:['Teretana','Gym','IGK','IGK']
    }[view];
    if(header){
        const title=app.querySelector('h1'),sub=title?.parentNode.querySelector('p');
        if(title)title.textContent=L(header[0],header[1]);
        if(sub)sub.textContent=L(header[2]||'Studentsko naselje IGK',header[3]||'IGK Student Residence');
        document.title='Dormsy | '+L(header[0],header[1]);
    }
    document.querySelectorAll('[data-da-header-kind]').forEach(node=>{
        const kind=node.dataset.daHeaderKind;
        if(kind==='home')headerLabel(node,'Početna','Home',true);
        if(kind==='bell')headerLabel(node,'Obavijesti','Notifications',false);
        if(kind==='profile')headerLabel(node,'Moj profil','My profile',false);
        if(kind==='logout')headerLabel(node,'Odjava','Sign out',true);
    });
}
function setTheme(){
    let t;try{t=localStorage.getItem('dom-app-login-theme');}catch{}
    const dark=t==='dark';document.documentElement.dataset.theme=dark?'dark':'light';
    document.querySelectorAll('[data-real-theme]').forEach(b=>{
        b.replaceChildren(headerIcon(dark?'sun':'moon'));
        headerLabel(b,dark?'Svijetla tema':'Tamna tema',dark?'Light mode':'Dark mode',false);
    });
    updateHeaderLabels();
}
function buildHeader(){
    // Remove the profile's old exit panel, not just its button.
    if(!isDashboard)document.querySelectorAll('[data-real-logout]').forEach(a=>{const panel=a.closest('.dc-exit');(panel||a).remove();});
    let toolbar=document.querySelector('.dorm-header-actions')||document.querySelector('.top-actions');
    const compact=document.querySelector('.compact-header');
    const theme=document.querySelector('[data-real-theme]')||el('button');
    const existingLanguage=document.querySelector('.dorm-language');
    if(!toolbar){
        toolbar=el('div');
        (compact||app).prepend(toolbar);
    }
    toolbar.classList.add('da-header-actions');
    const language=existingLanguage||window.DORM_I18N.languageControl();
    language.classList.add('da-header-language');
    const controls=[];
    function control(kind,node,iconOnly){
        node.className='da-header-button'+(iconOnly?' da-header-icon':'');
        node.dataset.daHeaderKind=kind;
        if(node.tagName==='BUTTON')node.type='button';
        node.replaceChildren(headerIcon(kind));
        controls.push(node);
        return node;
    }
    if(!isDashboard){
        let home=document.querySelector('.home-return,.dc-back,.ov-home')||el('a');
        home.href=new URL((site==='trsat'?'trsat/':'')+({student:'mainpage.html',reception:'recepcija.html',admin:'admin.html'}[role]),root).href;
        control('home',home,false);
    }
    controls.push(language);
    theme.className='da-header-button da-header-icon da-header-theme';theme.type='button';theme.dataset.realTheme='true';
    theme.addEventListener('click',()=>{try{localStorage.setItem('dom-app-login-theme',document.documentElement.dataset.theme==='dark'?'light':'dark');}catch{}setTheme();});
    controls.push(theme);
    if(role==='student'){
        const bell=control('bell',$('notifications')||el('button'),true);bell.id='notifications';
        const badge=el('span','da-unread');badge.id='da-unread';badge.hidden=true;bell.append(badge);
        bell.addEventListener('click',openHeaderNotifications);
    }
    if(role==='student'&&isDashboard){
        const profile=document.querySelector('.dc-profile-link')||el('a');profile.href=new URL((site==='trsat'?'trsat/':'')+'profil.html',root).href;
        control('profile',profile,true);
    }
    if(isDashboard){
        const signOut=control('logout',document.querySelector('[data-real-logout]')||el('button'),false);
        signOut.dataset.realLogout='true';
        signOut.addEventListener('click',e=>{e.preventDefault();if(client&&ready)logout();});
    }
    toolbar.replaceChildren(...controls);
    if(!$('gym-stream')){
        const status=el('span','st-stream');status.id='gym-stream';status.setAttribute('role','status');
        const title=app.querySelector(isDashboard?'.eyebrow':'h1');
        if(title)title.after(status);
    }
    // The compact layout originally inserts HR/EN in a separate wrapper;
    // moving every action into one toolbar fixes alignment on mobile.
    if(compact&&toolbar.parentElement===compact)compact.append(toolbar);
    setTheme();
}
let unreadRequest=0;
async function refreshUnread(){
 const badge=$('da-unread');if(!badge||!ready||role!=='student')return;
 const seq=serial,ticket=++unreadRequest;
 try{
  const {count,error,data}=await readRequest(()=>client.from('notifications')
   .select('id,source_id,event_type,event_key,created_at',{count:'exact'})
   .eq('residence_id',site).eq('student_id',account.id).is('read_at',null)
   .order('created_at',{ascending:false}).order('id',{ascending:false}).limit(8));
  if(seq!==serial||ticket!==unreadRequest||!ready||error)return;
  badge.hidden=!count;badge.textContent=count>99?'99+':String(count||0);
  window.DormsyAlerts?.observe(data);
 }catch{}
}
// Student-specific UI. Realtime events are hints, never trusted records.
let pageUpdate=null,diningRefresh=null,writing=false,notifyRead=0,reminding=false,scopeOwner=null,hasCurrentGym=false;
let liveGymRead=null;
function gymSnapshot(){
 const request=liveGymRead;
 if(request&&request.seq===serial&&Date.now()-request.at<500)return request.data;
 const data=rpc('igk_gym_live');
 liveGymRead={seq:serial,at:Date.now(),data};return data;
}
const drafts=new Map();
const yes=(r)=>!!r&&!r.error&&Array.isArray(r.data);
const minor=t=>el('p','st-sub',t);
const chip=(label,tone='')=>{const s=el('span','st-chip',label);s.dataset.tone=tone;return s;};
const command=(text,fn,primary=false)=>btn('st-btn'+(primary?' st-primary':''),text,fn);
const go=(text,url)=>link('st-btn',text,url);
const group=(...children)=>{const a=el('div','st-actions');a.append(...children);return a;};
const block=(parent,title,copy)=>{const a=el('section','st-card');if(title)a.append(el('h2','',title));if(copy)a.append(minor(copy));parent.append(a);return a;};
const line=(parent,title,description,...right)=>{
 const a=el('div','st-line'),text=el('div','st-copy');text.append(el('strong','',title));
 if(description)text.append(minor(description));a.append(text);if(right.length)a.append(group(...right));parent.append(a);return a;
};
const inp=(type,limit=120)=>{let a=el(type==='textarea'?'textarea':'input','st-input');if(type!=='textarea')a.type=type;a.maxLength=limit;return a;};
const options=rows=>{const a=el('select','st-input');for(const [v,t] of rows){const o=el('option','',t);o.value=v;a.append(o);}return a;};
const field=(label,control)=>{const a=el('label','st-field');a.append(el('span','',label),control);return a;};
const fold=(label,opened=false)=>{const a=el('details','st-fold');a.open=opened;a.append(el('summary','',label));return a;};
const euros=c=>new Intl.NumberFormat(lang()==='en'?'en-IE':'hr-HR',{style:'currency',currency:'EUR'}).format(c/100);
const my=(table,columns,fn=q=>q)=>query(table,columns,q=>fn(q.eq('student_id',account.id)));
const stateError=(host,again)=>{host.dataset.failed='1';host.replaceChildren(minor(L('Podatke trenutačno nije moguće učitati.','Data is temporarily unavailable.')));if(again)host.append(command(L('Pokušaj ponovno','Try again'),again));};
function resetStudent(){
 window.DormsyAlerts?.clear();unreadRequest++;
 if(view==='profile'||view==='board')$('restored-module')?.replaceChildren();
 pageUpdate=diningRefresh=liveGymRead=null;hasCurrentGym=false;notifyRead++;
 $('student-message')?.remove();$('da-header-notices')?.remove();
 if(scopeOwner&&account?.id!==scopeOwner)drafts.clear();
}
function message(text,error=false){
 const open=$('da-header-notices')?.open;
 let a=$('student-message');if(!a){a=el('div','st-toast');a.id='student-message';a.setAttribute('role','status');}
 (open?$('da-header-notices'):app).append(a);a.textContent=text;a.dataset.error=String(error);
 clearTimeout(a.closeAfter);a.closeAfter=setTimeout(()=>a.remove(),error?8500:4500);
}
const writeErrors={
 POLL_CLOSED:['Glasanje je završilo ili je objava povučena.','Voting has closed or the post was withdrawn.'],
 POLL_ALREADY_VOTED:['Tvoj je glas već zabilježen.','You have already voted.'],
 INVALID_POLL_CHOICE:['Provjeri odabrani odgovor.','Check your selection.'],
 ITEM_ALREADY_AVAILABLE:['Predmet je sada dostupan.','This item is available now.'],ROOM_ALREADY_FREE:['Veselica je sada slobodna.','The room is available now.'],
 OWN_VISIT_ACTIVE:['Već koristiš Veselicu.','You are already using the room.'],ISSUES_DISABLED:['Dom trenutno ne prima prijave.','Reports are currently disabled.'],
 INVALID_ISSUE:['Provjeri kategoriju i obavezna polja.','Check the category and required fields.'],ACCESS_DENIED:['Radnja nije dopuštena za ovaj račun.','Action unavailable for this account.'],
 BALANCE_CHANGED:['Stanje je u međuvremenu promijenjeno. Provjeri zadnji unos.','The balance has changed. Check the latest entry.'],
 BALANCE_TOO_LOW:['Trošak prelazi upisani saldo.','This expense exceeds the recorded balance.'],BAD_AMOUNT:['Provjeri iznos.','Check the amount.']
};
async function commit(button,fn,args,success,after){
 if(writing||!ready||!button.isConnected)return;
 if(navigator.onLine===false||window.DormsyConnection?.offline){message(L('Nema veze. Pokušaj kad se ponovno povežeš.','Offline. Retry after reconnecting.'),true);return;}
 const session=serial,owner=account.id;
 writing=true;button.disabled=true;button.setAttribute('aria-busy','true');
 const edit=button.closest('form'),fields=edit?Array.from(edit.querySelectorAll('input,textarea,select')).filter(x=>!x.disabled):[];
 fields.forEach(x=>x.disabled=true);
 let result;try{result=await timed(()=>client.rpc(fn,args),18000);}catch(error){result={error};}
 finally{writing=false;button.disabled=false;button.removeAttribute('aria-busy');fields.forEach(x=>x.disabled=false);}
 if(!ready||session!==serial||owner!==account?.id)return;
 if(result?.error||!result||result.data==null){
  const e=writeErrors[result?.error?.message];
  message(e?L(...e):L('Nema potvrde spremanja. Prije ponovnog slanja provjeri evidenciju.','Save not confirmed. Check your records before retrying.'),true);
  gymStream?.request('sync');return;
 }
 message(success);await after?.(result.data);if(ready&&session===serial)void refreshUnread();
}
async function reminders(){
 if(reminding||!ready||navigator.onLine===false)return;
 const seq=serial;reminding=true;
 try{const r=await rpc('refresh_my_notifications');if(seq===serial&&r.data>0)void refreshUnread();}finally{reminding=false;}
}
function relevantCampus(scope){
 if(scope==='polls')return view==='board';
 if(scope==='board')return ['board','home'].includes(view);
 if(scope==='calendar')return true;
 if(view==='home'||view===scope)return true;
 return view==='bookings'&&['sports','games','playstation'].includes(scope);
}
async function refreshStudent(changes,valid){
 const any=(...k)=>k.some(x=>changes.has(x)),full=any('sync','check');
 const jobs=[];let done=true;
 if(full||any('occupancy','rules','closures','operations','bookings'))liveGymRead=null;
 if(full||any('inbox','payments','bookings','custody','my_machines')){
  jobs.push(refreshUnread());
  if($('da-header-notices')?.open)jobs.push(loadNotifications());
 }
 if(view==='gym'){
  if(full||any('bookings','operations','payments','occupancy','clock','rules','closures','availability')){
   jobs.push(Promise.resolve(window.updateDomGymMembership?.(changes)).then(r=>{if(r===false)done=false;}));
  }
 }else if(view==='home'){
  for(const k of modules){
   const needed=any(k,'calendar','clock','sync')||(full&&!changes.has('sync')&&$('gym-stream')?.dataset.state!=='live')||(k==='gym'&&any('occupancy','rules','closures'));
   if(needed)jobs.push(availability(k).then(s=>{if(valid())statusNode(document.querySelector('[data-activity="'+k+'"] .ov-availability'),s);}));
  }
  if(full||any('clock','calendar','operations','closures','bookings','my_machines')||(hasCurrentGym&&any('occupancy')))jobs.push(upcomingView(serial));
  if(full||any('visits','loans','card','custody'))jobs.push(currentSummary());
  if(full||any('board'))jobs.push(boardQuery().then(r=>{if(valid())boardRows($('db-board-entries'),r,3);}));
 }else if(view==='bookings'){
  if(full||any('bookings','clock','closures','operations','my_machines','calendar')||(hasCurrentGym&&any('occupancy')))jobs.push(gymCalendarUpdate?.());
  const h=document.querySelector('.st-extras');if(h&&(full||any('visits','loans','card','custody')))jobs.push(extras(h));
 }else if(['laundry','dryers'].includes(view)){
  if(full||any('calendar','schedule','clock','my_machines'))jobs.push(Promise.resolve(laundryController?.liveUpdate(full||any('my_machines'))).then(r=>{if(r===false)done=false;}));
 }else if(view==='menza'){
  if(any('sync','menus'))jobs.push(diningRefresh?.());
 }else{
  const topics={profile:['inbox','profile','card','preferences','payments','custody','loans','visits','balance'],issues:['issues'],board:['board','polls'],playstation:['playstation','visits','calendar','clock'],sports:['sports','loans','damage','calendar','clock'],games:['games','loans','damage','calendar','clock']};
  if(full||any(...(topics[view]||[])))jobs.push(pageUpdate?.(changes));
 }
 await Promise.all(jobs);return done;
}
function gymLabel(b){
 if(b.status==='done')return L('Završeno','Completed');
 if(b.status==='active')return b.endAt<=Date.now()?L('Čeka se izlazak','Check-out pending'):L('U tijeku','In progress');
 if(Date.now()>=b.endAt)return L('Termin je istekao','Slot ended');
 if(Date.now()<b.startAt)return L('Rezervirano','Booked');
 if(!b.live)return L('Provjeri status','Check status');
 if(b.live.pause||!b.live.is_open)return L('Ulazak na čekanju','Entry paused');
 if(b.live.waiting?.booking===b.id)return b.live.free_count>0?L('Javi se recepciji','See reception'):L('Čekanje evidentirano','Wait recorded');
 return b.live.free_count===0?L('Teretana je puna','Gym full'):L('Čeka se ulazak','Awaiting check-in');
}
function gymCalendarFile(b){
 const utc=t=>new Date(t).toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Dormsy//IGK//HR','BEGIN:VEVENT','UID:'+b.id+'@dormsy-igk','DTSTAMP:'+utc(Date.now()),'DTSTART:'+utc(b.startAt),'DTEND:'+utc(b.endAt),'SUMMARY:'+L('Teretana','Gym')+' · IGK','LOCATION:IGK','END:VEVENT','END:VCALENDAR',''];
 const a=link('','',URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8'})));a.download='Dormsy-IGK-'+b.date+'.ics';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
function homeTools(){
 const note=$('ov-availability-note');if(!note)return;
 note.textContent=L('Dostupnost prema rezervacijama i evidenciji recepcije.','Availability reflects bookings and reception records.');
 if(!$('st-current')){
  const a=el('div','st-summary');a.id='st-current';a.hidden=true;$('dorm-upcoming')?.before(a);
 }
 void currentSummary();
}
const custody=()=>my('card_custody','opened_at,needs_verification',q=>q.is('returned_at',null).limit(1));
const custodyLabel=c=>c.data[0]?.needs_verification?L('Provjeri domsku iskaznicu na recepciji','Check your residence card at reception'):L('Domska iskaznica na recepciji','Residence card at reception');
const held=()=>my('equipment_loans','activity_code,item_code,started_at,remaining',q=>q.gt('remaining',0).order('started_at',{ascending:false}));
const activeRoom=()=>my('room_visits','started_at',q=>q.eq('activity_code','playstation').is('ended_at',null).limit(1));
async function currentSummary(){
 const box=$('st-current'),s=serial;if(!box)return;
 const c=await custody();if(s!==serial||!ready)return;
 box.hidden=!yes(c)||!c.data.length;
 if(!box.hidden)box.replaceChildren(link('st-current-card',custodyLabel(c)+L(' · Pregled zaduženja ›',' · View active loans ›'),'moje-rezervacije.html#zaduzenja'));
}
async function extras(host){
 const s=serial;const [loans,room,card]=await Promise.all([held(),activeRoom(),custody()]);
 if(!ready||s!==serial||!host.isConnected)return;
 host.replaceChildren();host.id='zaduzenja';
 const area=block(host,L('Moja zaduženja','My current loans'));
 if(yes(card)&&card.data.length)area.append(chip(custodyLabel(card),'warm'));
 if(yes(room)&&room.data.length)line(area,'Veselica',stamp(room.data[0].started_at),go(L('Otvori','Open'),'veselica.html'));
 for(const k of ['sports','games']){
  const n=loans.data?.filter(x=>x.activity_code===k).reduce((sum,x)=>sum+x.remaining,0);
  if(n)line(area,name(k),L('Za vratiti · ','To return · ')+n,go(L('Pojedinosti','Details'),meta[k][2]));
 }
 if(![loans,room,card].every(yes))area.append(minor(L('Dio evidencije nije dostupan.','Some records are unavailable.')));
 else if(!room.data.length&&!loans.data.length)area.append(minor(L('Nema aktivnih posudbi ni posjeta Veselici.','No active loans or room visits.')));
 if(location.hash==='#zaduzenja'&&!host.dataset.located){host.dataset.located='1';host.scrollIntoView({block:'start'});}
}

let unreadOnly=false,noticeLimit=25;
function openHeaderNotifications(){
 if(!ready)return;
 let dlg=$('da-header-notices');
 if(!dlg){
  dlg=el('dialog','da-header-dialog st-inbox');dlg.id='da-header-notices';dlg.setAttribute('aria-labelledby','st-notice-title');
  dlg.addEventListener('close',()=>{notifyRead++;noticeLimit=25;});
  app.append(dlg);
 }
 if(!dlg.open)dlg.showModal();
 void loadNotifications();
}
async function loadNotifications(){
 const box=$('da-header-notices'),seq=serial,ticket=++notifyRead;
 if(!box?.open)return;
 if(!box.firstChild)box.append(minor(L('Učitavanje…','Loading…')));
 const r=await my('notifications','id,source_id,module,event_type,event_key,title_hr,title_en,read_at,created_at',q=>(unreadOnly?q.is('read_at',null):q).order('created_at',{ascending:false}).limit(noticeLimit+1));
 if(seq!==serial||!box.open||ticket!==notifyRead||!ready)return;
 const at=box.scrollTop;
 const title=el('h2','',L('Obavijesti','Notifications'));title.id='st-notice-title';
 const close=command(L('Zatvori','Close'),()=>box.close());
 box.replaceChildren(group(title,close));
 const mark=async(b,id)=>commit(b,'mark_notification_read',{p_id:id},L('Označeno kao pročitano.','Marked as read.'),loadNotifications);
 const toggle=command(unreadOnly?L('Prikaži sve','Show all'):L('Samo nepročitane','Unread only'),()=>{unreadOnly=!unreadOnly;noticeLimit=25;void loadNotifications();});
 toggle.setAttribute('aria-pressed',String(unreadOnly));
 const all=command(L('Pročitaj sve','Mark all as read'),()=>mark(all,null));
 const prefsLink=go(L('Postavke','Settings'),'profil.html#obavijesti');
 if(view==='profile')prefsLink.addEventListener('click',()=>{
  box.close();const fold=$('obavijesti');if(fold)fold.open=true;
 });
 box.append(group(toggle,all,prefsLink));
 if(!yes(r))box.append(minor(L('Obavijesti nisu dostupne.','Notifications unavailable.')));
 else if(!r.data.length)box.append(minor(unreadOnly?L('Sve si pročitao/la.','All caught up.'):L('Još nema obavijesti.','No notifications yet.')));
 else{
  for(const x of r.data.slice(0,noticeLimit)){
   const t=lang()==='en'?x.title_en||x.title_hr:x.title_hr;
   const rent=x.module==='reception'&&x.event_key?.startsWith('rent107:');
   const dest=rent?'profil.html#racuni-'+x.source_id:x.event_type==='announcement'?'obavijesti-doma.html'+(x.source_id?'#objava-'+x.source_id:''):x.module==='reception'&&['reported','updated'].includes(x.event_type)?'prijava-problema.html':meta[x.module]?.[2];
   const row=el('div','st-notice');row.dataset.new=String(!x.read_at);
   const desc=dest?link('st-target',t,dest):el('strong','',t);
   if(rent&&view==='profile')desc.addEventListener('click',e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
    e.preventDefault();box.close();history.replaceState(null,'',dest);$('racuni')?.dispatchEvent(new Event('rent-focus'));
   });
   if(view==='board'&&x.event_type==='announcement')desc.addEventListener('click',e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
    e.preventDefault();box.close();history.replaceState(null,'',dest);void render(true);
   });
   const wrap=el('div');wrap.append(desc,minor(stamp(x.created_at)));row.append(wrap);
   if(!x.read_at){const read=command(L('Pročitano','Mark read'),()=>mark(read,x.id));row.append(read);}
   box.append(row);
  }
  if(r.data.length>noticeLimit)box.append(command(L('Učitaj još','Show more'),()=>{noticeLimit+=25;void loadNotifications();}));
 }
 box.scrollTop=at;
}
function savedFields(key,map){
 const data=drafts.get(key)||{};
 for(const [k,x] of Object.entries(map)){
  if(Object.hasOwn(data,k))x.type==='checkbox'?x.checked=data[k]:x.value=data[k];
  x.addEventListener('input',()=>{drafts.set(key,Object.fromEntries(Object.entries(map).map(([field,node])=>[field,node.type==='checkbox'?node.checked:node.value])));});
 }
}
function profileIcon(kind){
 const paths={
  invoice:'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6m-6 4h6m-6 4h3',
  wallet:'M20 9V7a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2m0 0a2 2 0 0 1 2-2h12v4M3 4v14a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-3m1-6h-5a3 3 0 1 0 0 6h5zM16 13h.2',
  payment:'M4 4.5h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2zM2 9h20M6 15h4',
  bell:'M19 11c0-5-3-8-7-8s-7 3-7 8v3l-2 3h18l-2-3zM10 20q2 3 4 0M12 3V1',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18m-12 5 2 2 4-4',
  gym:'M2 10v4m3-8v12m3-10v8m8-8v8m3-10v12m3-8v4M5 12h14',
  logout:'M9 4H5q-2 0-2 2v12q0 2 2 2h4M9 12h12m-5-5 5 5-5 5'
 };
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','id-icon');
 path.setAttribute('d',paths[kind]);svg.append(path);return svg;
}
function profileFold(label,icon){
 const box=fold(label);
 box.firstChild.prepend(profileIcon(icon));
 box.classList.add('id-fold');
 return box;
}
function rentPanel(host){
 const box=profileFold(L('Moji računi','My invoices'),'invoice');
 box.id='racuni';box.style.gridColumn='1/-1';box.style.scrollMarginTop='92px';
 const list=el('div','rent-stack'),seq=serial,uid=account.id;
 const alive=()=>ready&&seq===serial&&uid===account?.id&&box.isConnected;
 let version=0,last='',located=false;
 const status=minor('');status.setAttribute('role','status');
 box.append(minor(L('Računi za smještaj · Iznos i rok prema izvornom računu.','Accommodation invoices · Amount and due date from the original invoice.')),list,status);
 host.append(box);
 const month=d=>dateFmt(d,{month:'long',year:'numeric'}).replace(/^./u,x=>x.toLocaleUpperCase('hr'));
 const locate=()=>{
  if(!alive()||!/^#racuni(?:-|$)/.test(location.hash))return;
  box.open=true;
  const target=document.getElementById(location.hash.slice(1));
  const node=target&&box.contains(target)?target:box;
  requestAnimationFrame(()=>{if(alive())node.scrollIntoView({block:'center'});});
 };
 box.addEventListener('rent-focus',locate);
 async function readBatch(x){
  if(!alive()||!uid||!x.id||!Number.isSafeInteger(x.bytes)||x.bytes<100||x.bytes>5242880||
     !/^[0-9a-f]{64}$/.test(x.digest))throw Error('PDF_META');
  const r=await timed(()=>client.rpc('igk_rent_document',{p_id:x.id,p_actor:uid}),45000);
  if(!alive()||r?.error||typeof r?.data!=='string'||r.data.length>7300000)throw Error('PDF_SESSION');
  const raw=atob(r.data);
  if(raw.length!==x.bytes||!raw.startsWith('%PDF-'))throw Error('PDF_LENGTH');
  const bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(!alive()||digest!==x.digest)throw Error('PDF_MISMATCH');
  return bytes;
 }
 async function download(x,button){
  if(!alive()||button.disabled)return;
  button.disabled=true;const original=button.textContent;
  button.textContent=L('Preuzimanje…','Downloading…');status.textContent='';
  try{
   const bytes=x.batch===true?await readBatch(x):await window.DormsyRentFile.read({client,uid,file:x,active:alive,timed});
   if(!alive()||!button.isConnected)return;
   const tmp=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
   const a=el('a');a.href=tmp;a.download=(x.test?'Dormsy-TEST-':'Dormsy-')+x.start.slice(0,7)+'.pdf';box.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(tmp),30000);
  }catch(e){
   if(alive()){status.textContent=window.DormsyRentFile?.explain(e,L)||L('Preuzimanje nije uspjelo. Provjeri vezu ili dostupnost računa.','Download failed. Check your connection or invoice availability.');void read(alive);}
  }finally{button.disabled=false;button.textContent=original;}
 }
 async function read(valid){
  const n=++version,r=await rpc('igk_rent_mine');
  if(!valid()||!alive()||n!==version)return;
  if(!yes(r)){last='';return stateError(list,()=>read(alive));}
  const fingerprint=JSON.stringify(r.data);
  if(last===fingerprint)return;
  last=fingerprint;list.replaceChildren();delete list.dataset.failed;
  if(!r.data.length)list.append(minor(L('Još nema računa za smještaj.','No accommodation invoices yet.')));
  for(const x of r.data){
   const b=command(L('Preuzmi PDF','Download PDF'),()=>download(x,b),true);
   b.setAttribute('aria-label',b.textContent+' · '+month(x.start));
   const item=el('article','rent-entry');item.id='racuni-'+x.id;
   const copy=el('div','st-copy');
   copy.append(el('strong','',month(x.start)),minor(L('Račun ','Invoice ')+x.number+' · '+L('Izdano ','Issued ')+dateFmt(x.issued)),
    minor(L('Razdoblje ','Period ')+dateFmt(x.start)+' – '+dateFmt(x.end)));
   if(x.test)copy.append(chip(L('TEST · Ne plaćati','TEST · Do not pay'),'warm'));
   const total=el('div','rent-total');
   total.append(el('strong','',euros(x.cents)),minor(L('Rok plaćanja ','Due ')+dateFmt(x.due)));
   if(x.paid_at){
    const how=x.method==='bank'?L('Uplata preko banke','Bank transfer'):x.method==='cash'?L('Gotovina','Cash'):L('Kartica','Card');
    const source=x.recorded_role==='admin'?L('Administracija','Administration'):L('Recepcija','Reception');
    copy.append(minor(how+' · '+(x.bank_date?dateFmt(x.bank_date):stamp(x.paid_at))+' · '+source));
    total.append(chip(L('Plaćeno','Paid'),'ok'));
   }else if(x.paid_at===null){
    total.append(chip(L('Bez evidentirane uplate','No payment recorded'),'warm'));
   }
   item.append(copy,total,b);list.append(item);
  }
  if(r.data.some(x=>x.paid_at===null))list.append(minor(L('Uplate potvrđuju recepcija ili administracija.','Payments are confirmed by reception or administration.')));
  if(!located){located=true;locate();}
 }
 return read;
}

function setupProfile(host){
 const wallet=el('div','id-wallet'),info=el('div','id-info');
 const pass=$('dormsy-id-template').content.firstElementChild.cloneNode(true);
 pass.querySelector('[data-room-label]').textContent=L('Objekt – soba','Building – room');
 pass.querySelector('#id-pass-title').textContent=L('Saldo kartice','Card balance');
 const room=pass.querySelector('[data-room-number]');
 wallet.append(pass);
 const balance=setupBalance(wallet,pass.querySelector('[data-credit]'));
 const top=block(info,L('Moj račun','My account'));top.classList.add('id-account');
 const tools=group(go(L('Teretana','Gym'),'teretana.html'),go(L('Moje rezervacije','My bookings'),'moje-rezervacije.html'));
 tools.firstChild.prepend(profileIcon('gym'));tools.lastChild.prepend(profileIcon('calendar'));
 const pay=profileFold(L('Uplate za teretanu','Gym payments'),'payment');info.append(pay);
 const settings=profileFold(L('Obavijesti','Notifications'),'bell');
 settings.id='obavijesti';const mount=el('div');
 const pushOwner=account.id,pushSequence=serial;
 window.DormsyAlerts?.mount(settings,rpc,()=>ready&&serial===pushSequence&&account?.id===pushOwner);
 settings.append(minor(L('Odaberi što želiš primati i koliko ranije želiš podsjetnik.','Choose what to receive and when you want reminders.')),mount);
 const exit=command(L('Odjavi se','Sign out'),logout);exit.prepend(profileIcon('logout'));
 const foot=group(exit);foot.classList.add('id-exit');
 host.append(wallet,info);
 const readRent=rentPanel(host);
 host.append(settings,foot);
 function showPreferences(){
  if(location.hash!=='#obavijesti')return;
  settings.open=true;settings.scrollIntoView({block:'start'});
 }
 if(location.hash==='#obavijesti')requestAnimationFrame(showPreferences);
 let lastSettings='';
 function drawSettings(value){
  const cfg=JSON.stringify(value);if(cfg===lastSettings||drafts.has('prefs')&&mount.querySelector('form'))return;
  lastSettings=cfg;const form=el('form','st-form'),fields={};
  for(const [key,hr,en] of [['confirmed','Potvrde rezervacija','Booking confirmations'],['cancelled','Otkazivanja','Cancellations'],['announcement','Nove objave doma','New residence announcements'],['membership','Članarina za teretanu','Gym membership'],['start','Početak termina','Slot starts'],['end','Završetak termina','Slot ends']]){
   const lab=el('label','st-check'),x=inp('checkbox');x.checked=!!value[key];fields[key]=x;lab.append(x,el('span','',L(hr,en)));form.append(lab);
   if(['start','end'].includes(key)){
    const k=key+'Minutes',time=options((key==='start'?[5,10,15,30]:[5,10,15]).map(n=>[n,n+L(' min prije',' min before')]));
    time.value=String(value[k]);time.setAttribute('aria-label',L(hr,en));fields[k]=time;lab.append(time);
   }
  }
  savedFields('prefs',fields);
  const save=command(L('Spremi postavke','Save preferences'),async()=>{
   const p={};for(const [k,node] of Object.entries(fields))p[k]=node.type==='checkbox'?node.checked:Number(node.value);
   await commit(save,'save_notification_preferences',{p_settings:p},L('Postavke su spremljene.','Preferences saved.'),v=>{drafts.delete('prefs');lastSettings='';drawSettings(v);});
  },true);
  form.onsubmit=e=>e.preventDefault();form.append(save);mount.replaceChildren(form);
 }
 async function readAccount(valid){
  const [pr,card,prefs,payments]=await Promise.all([
   query('profiles','first_name,last_name,card_number,pavilion,room_number',q=>q.eq('id',account.id).limit(1)),custody(),rpc('get_notification_preferences'),
   my('gym_payments','amount_cents,paid_at,method,kind,valid_until',q=>q.order('paid_at',{ascending:false}).limit(20))
  ]);
  if(!valid())return;
  const p=pr.data?.[0]||{};
  const first=p.first_name||account.firstName||'',last=p.last_name||account.lastName||'';
  const identity=el('div','id-student'),avatar=el('span','id-monogram',((first.trim()[0]||'')+(last.trim()[0]||'')).toLocaleUpperCase('hr')||'IGK');
  avatar.setAttribute('aria-hidden','true');
  const name=el('div','st-copy');
  name.append(el('h2','',[first,last].filter(Boolean).join(' ')||L('Moj račun','My account')),minor(user.email||L('Student','Student')));
  identity.append(avatar,name);
  const a=String(p.pavilion??'').trim(),b=String(p.room_number??'').trim();
  room.textContent=a||b?(a||'—')+' – '+(b||'—'):'—';
  room.classList.toggle('id-long',room.textContent.length>11);
  top.replaceChildren(identity);
  line(top,L('Studentski dom','Residence'),'Ivan Goran Kovačić');
  const heldCard=yes(card)&&card.data.length;
  line(top,L('Domska iskaznica','Residence card'),p.card_number||'—',chip(!yes(card)?L('Nepoznato','Unknown'):heldCard?(card.data[0].needs_verification?L('Potrebna provjera','Check with reception'):L('Na recepciji','At reception')):L('Nije zadužena','Not held at reception'),heldCard||!yes(card)?'warm':'ok'));
  top.append(tools);
  if(!yes(pr))top.append(minor(L('Dio profila nije dostupan.','Some profile data is unavailable.')));
  if(prefs.error||!prefs.data){if(!mount.querySelector('form'))stateError(mount,()=>pageUpdate?.());}
  else drawSettings(prefs.data);
  pay.replaceChildren(pay.firstChild);
  if(!yes(payments)||!payments.data.length)pay.append(minor(!yes(payments)?L('Podaci nisu dostupni.','Data unavailable.'):L('Nema evidentiranih uplata.','No payments recorded.')));
  else for(const x of payments.data)line(pay,x.kind==='month'?L('Članarina','Membership'):L('Jednokratni trening','Single visit'),stamp(x.paid_at)+' · '+(x.method==='cash'?L('Gotovina','Cash'):L('Kartica','Card')),chip(euros(x.amount_cents)));
 }
 // Each source discards only its own stale responses.
 let ledgerRead=0,profileRead=0;
 return async(valid,changes)=>{
  const full=!changes||changes.has('sync')||changes.has('check');
  const jobs=[];
  if(full||changes.has('inbox'))jobs.push(readRent(valid));
  if(full||changes.has('balance')){
   const n=++ledgerRead;jobs.push(balance(()=>valid()&&n===ledgerRead));
  }
  if(full||['profile','card','preferences','payments','custody','loans','visits'].some(k=>changes.has(k))){
   const n=++profileRead;jobs.push(readAccount(()=>valid()&&n===profileRead));
  }
  await Promise.all(jobs);
 };
}
function setupBalance(host,total){
 const main=profileFold(L('Uredi saldo i pregledaj unose','Edit balance and view entries'),'wallet');
 host.append(main);
 main.append(minor(L('Saldo vodiš ručno. Ovi unosi ne mijenjaju stanje na fizičkoj kartici.','This is your personal record. Entries do not change the balance on your physical card.')));
 const form=el('form','st-form'),log=el('div','id-history');
 const acts={set:L('Postavi stanje','Set balance'),topup:L('Nadoplata','Top-up'),laundry:L('Pranje','Laundry'),dryers:L('Sušenje','Drying')};
 const action=options(Object.entries(acts)),amount=inp('text',10);amount.inputMode='decimal';amount.placeholder='0,00';amount.required=true;
 const error=minor('');error.setAttribute('role','status');
 const button=el('button','st-btn st-primary',L('Zabilježi','Record entry'));button.type='submit';button.disabled=true;
 form.append(field(L('Vrsta unosa','Entry type'),action),field(L('Iznos u eurima','Amount in euros'),amount),button,error);main.append(form,log);
 let revision=null,prev=null,changed=false;
 form.onsubmit=async e=>{
  e.preventDefault();if(revision===null||writing||button.disabled)return;
  if(changed){changed=false;error.textContent=L('Stanje se promijenilo. Provjeri saldo pa ponovno potvrdi.','The balance has changed. Check it before submitting again.');return;}
  const val=amount.value.trim().replace(',','.'),n=Math.round(Number(val)*100);
  if(!/^\d{1,6}([.]\d{1,2})?$/.test(val)||(!n&&action.value!=='set')){error.textContent=L('Upiši valjan iznos s najviše dvije decimale.','Enter an amount with up to two decimals.');return;}
  if(['dryers','laundry'].includes(action.value)&&n>prev){error.textContent=L('Trošak prelazi upisano stanje.','Amount exceeds recorded balance.');return;}
  await commit(button,'igk_record_my_balance',{p_expected:revision,p_action:action.value,p_cents:n},L('Promjena je spremljena.','Entry recorded.'),async()=>{
   amount.value='';error.textContent='';changed=false;button.disabled=true;
   await pageUpdate?.(new Set(['balance']));
  });
 };
 return async valid=>{
  const r=await rpc('igk_my_balance');if(!valid())return;
  const x=r.data?.[0];
  const ok=yes(r)&&(!r.data.length||(Number.isSafeInteger(x?.balance)&&Number.isSafeInteger(x?.revision)));
  if(!ok){
   button.disabled=true;total.textContent=L('Nedostupan','Unavailable');total.classList.add('id-long');
   stateError(log,()=>pageUpdate?.(new Set(['balance'])));return;
  }
  if(revision!==null&&revision!==(x?.revision||0)&&amount.value)changed=true;
  revision=x?.revision||0;prev=x?.balance??null;button.disabled=false;
  const display=x?euros(prev).replace('EUR','€'):L('Nije upisan','Not recorded');
  if(total.textContent!==display)total.textContent=display;
  total.classList.toggle('id-long',!x||display.length>9);
  if(!x)action.value='set';
  for(const o of action.options)o.disabled=!x&&o.value!=='set';
  delete log.dataset.failed;log.replaceChildren();
  if(!x){log.append(minor(L('Za početak upiši stanje s kartice.','Start by entering your card balance.')));return;}
  const history=fold(L('Zadnje promjene','Recent entries'),!!log.dataset.expanded);
  history.ontoggle=()=>{if(history.open)log.dataset.expanded='1';else delete log.dataset.expanded;};
  for(const row of r.data)line(history,acts[row.action]+' · '+euros(row.cents),stamp(row.recorded_at),chip(euros(row.balance)));
  log.append(history);
 };
}
function issueCategories(){
 return [['room','Soba','Room'],['internet','Internet','Internet'],['laundry','Praonica','Laundry'],['dryers','Sušilice','Dryers'],['common','Zajednički prostor','Common area'],['veselica','Veselica','Veselica'],['sports','Sportska oprema','Sports equipment'],['games','Društvene igre','Board games'],['other','Ostalo','Other']].map(([key,h,e])=>[key,L(h,e)]);
}
function setupIssues(host){
 const p=block(host,L('Nova prijava','New report'),L('Navedi gdje je problem i što se dogodilo. Status možeš pratiti ispod obrasca.','Tell us where the issue is and what happened. Track its progress below.'));
 const cat=options(issueCategories()),title=inp('text',100),where=inp('text',120),desc=inp('textarea',2000);
 title.placeholder=L('Npr. Ne radi rasvjeta','e.g. Lights do not work');where.placeholder=L('Objekt, kat, soba ili naziv prostora','Building, floor, room or area');desc.rows=4;
 const params=new URLSearchParams(location.search);
 if(issueCategories().some(([v])=>v===params.get('kategorija')))cat.value=params.get('kategorija');
 for(const c of [title,where,desc])c.required=true;
 savedFields('issue',{title,where,desc,cat});
 const form=el('form','st-form'),send=el('button','st-btn st-primary',L('Pošalji prijavu','Submit report'));send.type='submit';
 const feedback=minor('');feedback.setAttribute('role','status');
 form.append(field(L('Kategorija','Category'),cat),field(L('Lokacija','Location'),where),field(L('Naslov','Title'),title),field(L('Opis problema','Description'),desc),group(send,feedback));p.append(form);
 form.onsubmit=async e=>{
  e.preventDefault();
  if(!title.value.trim()||!where.value.trim()||[...desc.value.trim()].length<5){
   feedback.textContent=L('Ispuni sva polja. Opis mora imati barem 5 znakova.','Fill in all fields. Describe the issue in at least 5 characters.');return;
  }
  feedback.textContent='';
  const body={p_category:cat.value,p_title:title.value.trim(),p_location:where.value.trim(),p_description:desc.value.trim()};
  await commit(send,'create_issue_report',body,L('Prijava je poslana.','Report submitted.'),async()=>{
   drafts.delete('issue');form.reset();feedback.textContent=L('Zaprimljeno','Received');await pageUpdate?.();
  });
 };
 const history=block(host,L('Moje prijave','My reports')),list=el('div'),filter=options([['all',L('Sve prijave','All reports')],['open',L('U obradi','Open')],['done',L('Riješene','Resolved')]]);
 history.append(field(L('Prikaži','Show'),filter),list);
 const states={received:L('Zaprimljeno','Received'),reviewed:L('Pregledano','Reviewed'),progress:L('U rješavanju','In progress'),resolved:L('Riješeno','Resolved')};
 let data=[],limit=20;
 const draw=()=>{
  const opened=new Set(Array.from(list.querySelectorAll('details[open]')).map(x=>x.dataset.id));
  list.replaceChildren();
  for(const x of data.slice(0,limit).filter(x=>filter.value==='all'||(x.status==='resolved')===(filter.value==='done'))){
   const d=fold(x.title,opened.has(x.id));d.dataset.id=x.id;
   const state=chip(states[x.status]||x.status,x.status==='resolved'?'ok':'warm');d.firstChild.append(state);
   d.append(minor(x.location+' · '+stamp(x.created_at)),el('p','st-body',x.description));
   const trail=el('div');d.append(trail);
   const get=async()=>{
    if(!d.open||trail.childElementCount)return;
    const seq=serial;trail.append(minor(L('Učitavanje…','Loading…')));
    const r=await query('issue_status_history','status,changed_at',q=>q.eq('issue_id',x.id).order('changed_at'));
    if(!d.isConnected||!ready||seq!==serial)return;trail.replaceChildren();
    if(!yes(r))trail.append(minor(L('Povijest nije dostupna.','History unavailable.')));
    else for(const row of r.data)line(trail,states[row.status]||row.status,stamp(row.changed_at));
   };
   d.ontoggle=get;list.append(d);if(d.open)void get();
  }
  if(!list.childElementCount)list.append(minor(L('Nema prijava za odabrani prikaz.','No reports in this view.')));
  if(data.length>limit)list.append(command(L('Učitaj starije','Load older'),()=>{limit+=20;void pageUpdate?.();}));
 };
 filter.onchange=draw;
 return async valid=>{
  const r=await my('issue_reports','id,category,title,location,description,status,created_at,updated_at',q=>q.order('created_at',{ascending:false}).limit(limit+1));
  if(!valid())return;if(!yes(r))return stateError(list,()=>pageUpdate?.());
  if(!list.firstChild||JSON.stringify(data)!==JSON.stringify(r.data)||list.dataset.failed){data=r.data;delete list.dataset.failed;draw();}
 };
}
const itemName=x=>lang()==='en'?x.name_en||x.name_hr:x.name_hr;
function setupRoom(host){
 const status=block(host,L('Dostupnost prostora','Room availability')),body=el('div');status.append(body,minor(L('Za korištenje predaj domsku iskaznicu na recepciji. Nema rezervacija unaprijed.','Hand in your residence card at reception. No advance booking.')),group(go(L('Prijavi problem','Report an issue'),'prijava-problema.html?kategorija=veselica')));
 const games=block(host,L('Igre za PS5','PS5 games')),search=inp('search'),grid=el('div','st-grid');search.placeholder=L('Naziv igre ili žanr','Game title or genre');search.setAttribute('aria-label',search.placeholder);games.append(search,grid);
 const visits=fold(L('Moji posjeti','My visits'));host.append(visits);
 let catalog=[];
 function draw(){
  grid.replaceChildren();
  for(const x of catalog.filter(x=>matches(search.value,x.title,x.genre_hr,x.genre_en))){
   const a=el('article','st-tile');a.append(el('strong','',x.title),minor((lang()==='en'?x.genre_en:x.genre_hr)||'PS5'));grid.append(a);
  }
  if(!grid.firstChild)grid.append(minor(L('Nema igara za prikaz.','No matching games.')));
 }
 search.oninput=draw;
 return async valid=>{
  const [r,cat,h]=await Promise.all([rpc('room_availability'),query('room_game_catalog','title,genre_hr,genre_en,sort_order',q=>q.eq('activity_code','playstation').order('sort_order').limit(200)),my('room_visits','started_at,ended_at',q=>q.eq('activity_code','playstation').order('started_at',{ascending:false}).limit(30))]);
  if(!valid())return;
  const x=r.data?.[0];body.replaceChildren();
  if(!x||r.error)stateError(body,()=>pageUpdate?.());
  else{
   const status={free:L('Slobodno','Available'),occupied:L('Zauzeto','Occupied'),closed:L('Zatvoreno','Closed'),disabled:L('Nije dostupno','Unavailable')};
   const active=x.own_visit_active;
   body.append(el('div','st-total',active?L('Tvoj posjet je u tijeku','Your visit is active'):status[x.status]||'—'));
   if(active)body.append(minor(L('Pri odlasku javi se na recepciju po domsku iskaznicu.','Check out at reception and collect your residence card.')));
  }
  if(yes(cat)){catalog=cat.data;draw();}else stateError(grid,()=>pageUpdate?.());
  visits.replaceChildren(visits.firstChild);if(!yes(h)||!h.data.length)visits.append(minor(h.error?L('Podaci nisu dostupni.','Data unavailable.'):L('Nema posjeta.','No visits.')));
  else for(const x of h.data)line(visits,stamp(x.started_at),x.ended_at?L('Izlazak · ','Checked out · ')+stamp(x.ended_at):L('U tijeku','In progress'));
 };
}
function matches(q,...values){
 const clean=s=>String(s||'').toLocaleLowerCase('hr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
 const text=clean(values.join(' '));return clean(q).trim().split(/\s+/).every(v=>text.includes(v));
}

function setupInventory(host){
 const k=view;
 const p=block(host,L('Dostupno za posudbu','Items for loan'),L('Za posudbu se javi recepciji s domskom iskaznicom.','Borrow at reception with your residence card.'));
 const search=inp('search');search.placeholder=k==='sports'?L('Pronađi opremu','Find equipment'):L('Pronađi igru','Find a game');search.setAttribute('aria-label',search.placeholder);
 const filter=options([['all',L('Sve','All')],['free',L('Dostupno','Available')],['mine',L('Kod mene','Borrowed')]]);
 filter.setAttribute('aria-label',L('Filtriraj popis','Filter list'));
 const list=el('div','st-grid'),summary=el('div','st-actions');
 p.append(group(search,filter),summary,list);
 const record=fold(L('Moje posudbe','My loans')),damage=fold(L('Prijavi oštećenje','Report damage')),reports=fold(L('Moje prijave oštećenja','My damage reports'));
 host.append(record,damage,reports);
 const form=el('form','st-form'),select=options([]),description=inp('textarea',500);
 description.required=true;select.required=true;description.rows=3;
 const send=el('button','st-btn st-primary',L('Pošalji prijavu','Send report'));send.type='submit';
 form.append(field(L('Predmet','Item'),select),field(L('Opis oštećenja','Description of damage'),description),send);damage.append(form);
 const draft='damage-'+k;savedFields(draft,{description});
 select.onchange=()=>drafts.set(draft+'-item',select.value);
 form.onsubmit=async e=>{
  e.preventDefault();if(!description.value.trim()||!select.value)return;
  await commit(send,'loan_report_damage',{p_activity:k,p_item:select.value,p_description:description.value.trim()},L('Oštećenje je prijavljeno.','Damage reported.'),async()=>{
   description.value='';drafts.delete(draft);drafts.delete(draft+'-item');damage.open=false;reports.open=true;await pageUpdate?.();
  });
 };
 let stock=[],counts=new Map(),stockOK=false;
 const draw=()=>{
  list.replaceChildren();if(!stockOK)return stateError(list,()=>pageUpdate?.());
  const sorted=stock.slice().sort((a,b)=>(counts.has(b.item_code)?1:0)-(counts.has(a.item_code)?1:0)||itemName(a).localeCompare(itemName(b),lang()));
  for(const x of sorted){
   const code=x.item_code,item=itemName(x),mine=counts.get(code);
   const known=x.mode==='demo'&&x.stock_confirmed&&Number.isInteger(x.available)&&Number.isInteger(x.total),free=known&&x.is_open&&x.available>0;
   if(!matches(search.value,x.name_hr,x.name_en)||filter.value==='free'&&!free||filter.value==='mine'&&!mine)continue;
   const box=el('article','st-tile');
   box.append(el('strong','',item),chip(!known?L('Količina nije potvrđena','Stock unconfirmed'):!x.is_open?L('Zatvoreno','Closed'):free?L('Dostupno ','Available ')+x.available+' / '+x.total:L('Nema slobodnih','Unavailable'),free?'ok':''));
   if(mine)box.append(chip(L('Kod mene · ','Borrowed · ')+mine,'warm'));
   list.append(box);
  }
  if(!list.firstChild)list.append(minor(L('Nema predmeta za odabrani prikaz.','No items in this view.')));
 };
 filter.onchange=draw;search.oninput=draw;
 let signature='';
 return async valid=>{
  const [inventory,loans,damageLog]=await Promise.all([
   rpc('loan_availability',{p_activity:k}),
   my('equipment_loans','item_code,quantity,remaining,started_at,returned_at',q=>q.eq('activity_code',k).order('remaining',{ascending:false}).order('started_at',{ascending:false}).limit(80)),
   my('loan_damage_reports','item_code,description,created_at,resolved_at',q=>q.eq('activity_code',k).order('created_at',{ascending:false}).limit(25))
  ]);
  if(!valid())return;
  const next=JSON.stringify([inventory.data,loans.data,damageLog.data]);
  if(signature===next&&[inventory,loans,damageLog].every(yes))return;
  signature=next;stockOK=yes(inventory);stock=stockOK?inventory.data:[];
  counts=new Map();
  const names=new Map(stock.map(x=>[x.item_code,itemName(x)]));
  const old=select.value||drafts.get(draft+'-item');
  select.replaceChildren();for(const [v,t] of names){const o=el('option','',t);o.value=v;select.append(o);}
  if(old&&names.has(old))select.value=old;
  send.disabled=!names.size;summary.replaceChildren();
  record.replaceChildren(record.firstChild);reports.replaceChildren(reports.firstChild);
  if(!yes(loans))record.append(minor(L('Evidencija nije dostupna.','Records unavailable.')));
  else if(!loans.data.length)record.append(minor(L('Još nema posudbi.','No loans yet.')));
  else for(const x of loans.data){
   if(x.remaining>0)counts.set(x.item_code,(counts.get(x.item_code)||0)+x.remaining);
   line(record,names.get(x.item_code)||x.item_code,stamp(x.started_at)+' · '+x.quantity+' ×',chip(x.remaining?L('Za vratiti · ','Return · ')+x.remaining:L('Vraćeno','Returned'),x.remaining?'warm':'ok'));
  }
  if(counts.size)summary.append(chip(L('Za vratiti · ','To return · ')+[...counts.values()].reduce((a,b)=>a+b,0),'warm'));
  if(!yes(damageLog)||!damageLog.data.length)reports.append(minor(damageLog.error?L('Prijave nisu dostupne.','Reports unavailable.'):L('Nema prijava.','No reports.')));
  else for(const x of damageLog.data)line(reports,names.get(x.item_code)||x.item_code,x.description+' · '+stamp(x.created_at),chip(x.resolved_at?L('Riješeno','Resolved'):L('Zaprimljeno','Received'),x.resolved_at?'ok':'warm'));
  draw();
 };
}
function setupBoard(host){
 if(window.DormsyBoard){
  const refresh=()=>pageUpdate?.(new Set(['board']));
  const vote=(button,id,choice)=>commit(button,'igk_board_vote',{p_id:id,p_choice:choice},L('Glas je zabilježen.','Vote recorded.'),refresh);
  return window.DormsyBoard.mount({host,L,rpc,stamp,refresh,vote});
 }
 const p=block(host,L('Objave doma','Residence news')),search=inp('search');search.placeholder=L('Pretraži objave','Search notices');search.setAttribute('aria-label',search.placeholder);
 const pinned=inp('checkbox'),label=el('label','st-check');label.append(pinned,el('span','',L('Samo važne','Important only')));
 const list=el('div');p.append(group(search,label),list);let rows=[],limit=20;
 function draw(){
  list.replaceChildren();
  const filtered=rows.slice(0,limit).filter(v=>(!pinned.checked||v.important)&&matches(search.value,v.title_hr,v.body_hr,v.title_en,v.body_en));
  for(const v of filtered){
   const a=el('article','st-post');
   if(v.important)a.append(chip(L('Važno','Important'),'warm'));
   a.append(el('h3','',lang()==='en'?v.title_en||v.title_hr:v.title_hr),minor(stamp(v.published_at)),el('p','st-body',lang()==='en'?v.body_en||v.body_hr:v.body_hr));list.append(a);
  }
  if(!filtered.length)list.append(minor(L('Nema odgovarajućih objava.','No matching announcements.')));
  if(rows.length>limit)list.append(command(L('Učitaj starije objave','Load older posts'),()=>{limit+=20;void pageUpdate?.();}));
 }
 search.oninput=draw;pinned.onchange=draw;
 return async valid=>{
  const r=await query('residence_announcements','title_hr,title_en,body_hr,body_en,important,published_at',q=>q.is('withdrawn_at',null).order('published_at',{ascending:false}).limit(limit+1));
  if(!valid())return;if(!yes(r))return stateError(list,()=>pageUpdate?.());
  rows=r.data;draw();
 };
}
async function studentPage(host){
 if(scopeOwner!==account.id){drafts.clear();scopeOwner=account.id;}
 const create={issues:setupIssues,profile:setupProfile,playstation:setupRoom,sports:setupInventory,games:setupInventory,board:setupBoard}[view];
 if(!create)return stateError(host);
 const page=el('div','st-page');host.append(page);
 const update=create(page),seq=serial;let version=0;
 pageUpdate=async changes=>{const n=++version,valid=()=>ready&&seq===serial&&host.contains(page)&&(view==='profile'||n===version);
  try{await update(valid,changes);}catch(e){if(valid())message(L('Dio podataka nije učitan. Pokušaj ponovno.','Some data could not be loaded. Try again.'),true);}
 };
 const progress=minor(L('Učitavanje…','Loading…'));progress.setAttribute('role','status');page.prepend(progress);
 await pageUpdate();progress.remove();
}

buildHeader();

document.querySelectorAll('[data-pending-form]').forEach(f=>f.addEventListener('submit',e=>e.preventDefault()));
const tz='Europe/Zagreb',wall=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return {date:`${p.year}-${p.month}-${p.day}`,minute:Number(p.hour)*60+Number(p.minute)};};
const add=(date,n)=>{const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const dateFmt=(date,opts={dateStyle:'medium'})=>new Intl.DateTimeFormat(lang()==='en'?'en-GB':'hr-HR',{timeZone:'UTC',...opts}).format(new Date(date+'T12:00:00Z'));
const stamp=x=>{try{return new Intl.DateTimeFormat(lang()==='en'?'en-GB':'hr-HR',{timeZone:tz,dateStyle:'short',timeStyle:'short'}).format(new Date(x));}catch{return '—';}};
const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const meta={laundry:['Praonica','Laundry','praonica.html','recepcija-praonica.html','#c3e6fb','#258bc7','#d0ebfc'],dryers:['Sušilice','Dryers','susilice.html','recepcija-susilice.html','#b4edf0','#149b83','#c5f1f3'],gym:['Teretana','Gym','teretana.html','recepcija-teretana.html','#d1d5db','#626d79','#dbe0e5'],playstation:[site==='trsat'?'PlayStation soba':'Veselica',site==='trsat'?'PlayStation room':'Veselica','veselica.html','recepcija-veselica.html','#b9a2e8','#7956b3','#e1d4f6'],sports:['Sportska oprema','Sports equipment','sportska-oprema.html','recepcija-sportska-oprema.html','#efd18a','#a37b2c','#f8e6bc'],games:['Društvene igre','Board games','drustvene-igre.html','recepcija-drustvene-igre.html','#ffce9d','#b95d20','#ffe5cd'],issues:['Prijave problema','Issue reports','prijava-problema.html','recepcija-prijave.html','#f9d5d9','#bd4545','#fbe4e7'],students:['Studenti','Students','profil.html','recepcija-studenti.html','#dceefa','#17699e','#e4f2fc'],stats:['Dnevni pregled','Daily overview','moje-rezervacije.html','recepcija-statistika.html','#dceee4','#26795d','#e3f3eb'],barbecue:['Roštilj','Barbecue','rostilj.html','recepcija-rostilj.html','#f4dfc5','#a9622e','#faead7']};
const name=k=>meta[k]?L(meta[k][0],meta[k][1]):k;
const modules=['laundry','dryers','gym','playstation','sports','games'];
function art(k,cls='rx-art'){const a=el('span',cls);a.style.setProperty('--rx-art',meta[k]?.[4]||'#dceefa');a.innerHTML=window.DORM_RECEPTION_ICONS?.[k]||'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 12h8"/></svg>';a.setAttribute('aria-hidden','true');return a;}
const pending=()=>({text:L('U pripremi','Pending'),state:'unknown'}),unknown=()=>({text:L('Nema podataka','Status unavailable'),state:'unknown'}),closed=()=>({text:L('Zatvoreno','Closed'),state:'closure'});
function errState(e){return /ACTIVITY_NOT_AVAILABLE|RULES_NOT_CONFIGURED|GYM_DISABLED|GYM_NOT|ROOM_DISABLED|NOT_CONFIGURED|ROOM_NOT_AVAILABLE|GYM_NOT_AVAILABLE|ACTIVITY_DISABLED/i.test(e?.message||'')?pending():unknown();}
async function rpc(n,args={}){try{const {data,error}=await readRequest(()=>client.rpc(n,args));if(error)return {error};return {data};}catch(error){return {error};}}
async function query(table,columns,fn=q=>q){try{// Custody links inherit residence from the parent episode.
 const links=table==='card_custody_items';
 const fields=links?columns+',card_custody!inner(residence_id)':columns;
 const {data,error}=await readRequest(()=>fn(client.from(table).select(fields).eq(links?'card_custody.residence_id':'residence_id',site)));return error?{error}:{data};}catch(error){return {error};}}
async function machineSummary(k){let r=await rpc('machine_availability_now',{p_activity:k});let label=L('slobodno sada','free now');if(r.error&&['PGRST202','42883'].includes(r.error.code)){let {date,minute}=wall();let slot=(Math.floor(minute/30)+1)*30;if(slot===1440){date=add(date,1);slot=0;}r=await rpc('machine_availability',{p_activity:k,p_date:date});if(!r.error){r.data=(r.data||[]).filter(x=>x.slot_minute===slot);label=L(`slobodno u ${clock(slot)}`,`free at ${clock(slot)}`);if(date!==wall().date)label+=L(' sutra',' tomorrow');}}if(r.error)return errState(r.error);const a=r.data;if(!Array.isArray(a)||!a.length)return pending();const count=a.filter(x=>x.status==='free').length;return {text:L(`${count} od ${a.length} ${label}`,`${count} of ${a.length} ${label}`),state:count?'free':a.every(x=>x.status==='blocked')?'closure':'busy'};}
async function availability(k){if(k==='laundry'||k==='dryers')return machineSummary(k);if(k==='gym'){const r=await gymSnapshot();if(r.error)return errState(r.error);const x=r.data;return !x||!Number.isInteger(x.capacity)?unknown():x.pause?{state:'closure',text:L('Ulazak na čekanju','Entry paused')}:!x.is_open?closed():{text:L(`${x.free_count} od ${x.capacity} slobodno`,`${x.free_count} of ${x.capacity} free`),state:x.free_count?'free':'busy'};}if(k==='playstation'){const r=await rpc('room_availability');if(r.error)return errState(r.error);const x=r.data?.[0];return !x||x.status==='disabled'?pending():x.status==='closed'?closed():{text:x.available?L('Slobodno','Available'):L('Zauzeto','Occupied'),state:x.available?'free':'busy'};}const r=await rpc('loan_availability',{p_activity:k});if(r.error)return errState(r.error);const a=r.data||[];if(!a.length||a[0].mode!=='demo')return pending();if(!a[0].is_open)return closed();
if(a.some(x=>x.total==null||x.available==null||!x.stock_confirmed)){
 const n=a.filter(x=>x.stock_confirmed&&x.available>0).length;
 return n?{text:L('Dostupno vrsta · ','Available types · ')+n,state:'free'}:{text:L('Provjeri na recepciji','Ask reception'),state:'unknown'};
}const n=a.reduce((s,x)=>s+x.available,0),t=a.reduce((s,x)=>s+x.total,0);return {text:L(`${n} od ${t} dostupno`,`${n} of ${t} available`),state:n?'free':'busy'};}
function statusNode(node,s,rx=false){if(!node)return;node.dataset.state=s.state;if(rx)node.textContent=s.text;else node.replaceChildren(el('span','ov-dot'),el('span','',s.text));}
function panel(host,title,detail){const p=el('section','dc-panel');if(title)p.append(el('h2','',title));if(detail)p.append(el('p','restored-muted',detail));host.append(p);return p;}
function item(host,title,detail){const a=el('article','restored-item');a.append(el('strong','',title));if(detail!==undefined)a.append(el('small','',detail));host.append(a);return a;}
function textResult(host,r,empty){if(r.error){host.append(el('p','restored-muted',errState(r.error).text));return false;}if(!Array.isArray(r.data)||!r.data.length){host.append(el('p','restored-muted',empty));return false;}return true;}
function boardRows(host,r,limit=20){host.replaceChildren();if(!textResult(host,r,L('Trenutno nema novih objava doma.','No residence announcements.')))return;
 if(window.DormsyBoard)return window.DormsyBoard.summary(host,r.data.slice(0,limit),L,stamp);
 for(const x of r.data.slice(0,limit)){const a=el('article','restored-board-item');a.append(el('strong','',(x.important?'★ ':'')+(lang()==='en'?(x.title_en||x.title_hr):x.title_hr)),el('p','',lang()==='en'?(x.body_en||x.body_hr):x.body_hr),el('small','restored-muted',stamp(x.published_at)));host.append(a);}}
const boardQuery=()=>window.DormsyBoard?query('residence_announcements','id,board_topic,title_hr,title_en,body_hr,body_en,important,published_at,poll_until',q=>q.is('withdrawn_at',null).order('important',{ascending:false}).order('published_at',{ascending:false}).order('id',{ascending:false}).limit(3)):query('residence_announcements','title_hr,title_en,body_hr,body_en,important,published_at',q=>q.is('withdrawn_at',null).order('published_at',{ascending:false}).limit(20));
const bookingsQuery=()=>query('machine_reservations','id,activity_code,machine_number,booking_date,slot_minute,starts_at,cancelled_at',q=>q.eq('student_id',account.id).is('cancelled_at',null).gte('booking_date',wall().date).order('starts_at').limit(200));
function drawBookings(host,r,kind){host.replaceChildren();if(r.error){host.append(el('p','restored-muted',unknown().text));return;}const a=(r.data||[]).filter(x=>(!kind||x.activity_code===kind)&&new Date(x.starts_at).getTime()+1800000>Date.now());if(!a.length){host.append(el('p','restored-muted',L('Nema nadolazećih rezervacija.','No upcoming bookings.')));return;}for(const x of a)item(host,`${name(x.activity_code)} · ${x.machine_number}`,`${dateFmt(x.booking_date)} · ${clock(x.slot_minute)}–${clock(x.slot_minute+30)}`);}
async function home(){const diningLabel=document.querySelector('.menza-home-copy small');if(diningLabel)diningLabel.textContent=L('Današnji jelovnici','Today’s menus');put('restored-greeting',L(`Bok, ${account.firstName}!`,`Hi, ${account.firstName}!`));for(const b of document.querySelectorAll('[data-target]'))b.onclick=()=>location.href=b.dataset.target;const seq=serial;for(const k of modules)statusNode(document.querySelector(`[data-activity="${k}"] .ov-availability`),{text:L('Učitavanje…','Loading…'),state:'unknown'});const board=$('db-board-entries');if(board)board.replaceChildren(el('p','db-empty',L('Učitavanje objava…','Loading announcements…')));const upcoming=$('dorm-upcoming');if(upcoming){upcoming.hidden=true;upcoming.replaceChildren();}const all=modules.map(async k=>{const s=await availability(k);if(seq===serial&&ready)statusNode(document.querySelector(`[data-activity="${k}"] .ov-availability`),s);});const b=boardQuery().then(r=>{if(seq===serial&&ready)boardRows($('db-board-entries'),r,3);});const up=upcomingView(seq);homeTools();await Promise.all([...all,b,up]);}
async function machinePage(){if(view==='dryers'&&site==='igk'&&role==='student'&&typeof window.createDomDryerBooking==='function'){laundryController ||= window.createDomDryerBooking({$,L,el,btn,put,wall,add,dateFmt,clock,rpc,query,bookingsQuery,drawBookings,ready:()=>ready,account:()=>account,serial:()=>serial,refreshUnread,write:args=>timed(()=>client.rpc('book_machine_slots',args),20000),cancel:args=>timed(()=>client.rpc('cancel_machine_slot',args),20000)});return laundryController.render();}if(view==='laundry'&&site==='igk'&&role==='student'&&typeof window.createDomLaundryBooking==='function'){laundryController ||= window.createDomLaundryBooking({$,L,el,btn,put,wall,add,dateFmt,clock,rpc,query,bookingsQuery,drawBookings,ready:()=>ready,account:()=>account,serial:()=>serial,refreshUnread,write:args=>timed(()=>client.rpc('book_machine_slots',args),20000),cancel:args=>timed(()=>client.rpc('cancel_machine_slot',args),20000)});return laundryController.render();}throw Error('MACHINE_NOT_LOADED');}
async function readReservationWindow(first,last){
    // Query only the authenticated user's own rows; RLS also enforces residence.
    const owner=account.id,session=serial;
    const fetchAll=async (table,cols,configure)=>{
        const rows=[];const pageSize=250;
        for(let i=0;i<8;i++){
            if(!ready||serial!==session||account?.id!==owner)return {data:[],error:new Error('SESSION_CHANGED')};
            const r=await query(table,cols,q=>configure(q.eq('student_id',owner).gte('booking_date',first).lte('booking_date',last)).order('starts_at').order('id').range(i*pageSize,(i+1)*pageSize-1));
            if(r.error)return {data:rows,error:r.error};
            if(!Array.isArray(r.data))return {data:rows,error:new Error('INVALID_ROWS')};
            rows.push(...r.data);if(r.data.length<pageSize)return {data:rows};
        }
        return {data:rows,error:new Error('PAGE_LIMIT')};
    };
    const [machine,gym]=await Promise.all([
        fetchAll('machine_reservations','id,activity_code,machine_number,booking_date,slot_minute,starts_at,cancelled_at',q=>q.is('cancelled_at',null)),
        fetchAll('gym_bookings','id,booking_date,slot_minute,duration_minutes,starts_at,ends_at,status',q=>q.in('status',['booked','active','done']))
    ]);
    const grouped=[];const groups=new Map();
    for(const x of machine.data){
        const start=Date.parse(x.starts_at);if(!Number.isFinite(start)||!['laundry','dryers'].includes(x.activity_code))continue;
        const key=[x.activity_code,x.machine_number,x.booking_date].join('|');
        if(!groups.has(key))groups.set(key,[]);groups.get(key).push(x);
    }
    for(const rows of groups.values()){
        rows.sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at));let prev;
        for(const x of rows){const start=Date.parse(x.starts_at),end=start+1800000;
            if(prev&&prev.endAt===start){prev.endAt=end;prev.end=x.slot_minute+30;prev.slots.push(x);}
            else {prev={module:x.activity_code,machine:x.machine_number,date:x.booking_date,start:x.slot_minute,end:x.slot_minute+30,startAt:start,endAt:end,slots:[x]};grouped.push(prev);}
        }
    }
    for(const x of gym.data){const start=Date.parse(x.starts_at),end=Date.parse(x.ends_at);if(Number.isFinite(start)&&Number.isFinite(end)&&end>start)grouped.push({id:x.id,module:'gym',date:x.booking_date,start:x.slot_minute,end:x.slot_minute+x.duration_minutes,startAt:start,endAt:end,status:x.status});}
    const now=Date.now();
    const current=grouped.find(b=>b.module==='gym'&&b.status==='booked'&&b.startAt<=now&&now<b.endAt);
    if(current&&session===serial&&ready){
        const snap=await gymSnapshot();
        if(!snap.error&&snap.data) current.live=snap.data;
    }
    return {blocks:grouped.sort((a,b)=>a.startAt-b.startAt),failed:!!(machine.error||gym.error),machineFailed:!!machine.error};
}
function reservationCard(b,compact,canExport=false){
    const m=meta[b.module],row=compact?link('ov-booking','',`moje-rezervacije.html?datum=${encodeURIComponent(b.date)}&aktivnost=${encodeURIComponent(b.module)}`):el('article','ov-booking');
    row.style.setProperty('--ov-accent',m[5]);
    const ico=art(b.module,'ov-art');ico.style.background=m[4];
    const info=el('div','ov-booking-info');info.append(el('strong','',b.module==='gym'?name(b.module):`${name(b.module)} · ${b.machine}`),el('span','ov-time',`${compact?dateFmt(b.date)+' · ':''}${clock(b.start)}–${clock(b.end)}`));row.append(ico,info);
    if(compact&&b.module==='gym'&&b.startAt<=Date.now())info.append(el('span','st-minor',gymLabel(b)));
    if(compact){row.append(el('span','ov-chevron dorm-arrow dorm-arrow-right'));}
    else{const now=Date.now(),finished=b.status==='done'||(!b.status&&b.endAt<=now),active=b.status==='active'||(!b.status&&b.startAt<=now&&!finished),expired=b.status==='booked'&&b.endAt<=now,state=el('span','ov-state',b.module==='gym'?gymLabel(b):finished?L('Završeno','Completed'):active?L('U tijeku','In progress'):expired?L('Termin istekao','Slot ended'):L('Potvrđeno','Confirmed'));state.dataset.state=finished||expired?'past':active?'active':'future';info.append(state);const actions=el('div','ov-booking-actions');const laundry=site==='igk'&&role==='student'&&b.module==='laundry'&&!finished&&window.DomLaundryCalendar;const dryer=site==='igk'&&role==='student'&&b.module==='dryers'&&!finished&&window.DomDryerCalendar;const exporter=laundry||dryer,exportClass=dryer?'da-dryer-calendar':'da-laundry-calendar';
        actions.append(link('ov-small',exporter?L('Upravljaj terminima','Manage slots'):L('Otvori aktivnost','Open activity'),laundry?'praonica.html?tab=rezervacije':dryer?'susilice.html?tab=rezervacije':m[2]));
        if(b.module==='gym'&&!finished&&!expired)actions.append(btn('ov-small',L('Dodaj u kalendar','Add to calendar'),()=>gymCalendarFile(b)));
        if(exporter&&canExport){const seq=serial,id=account.id,req=calendarRequest,feedback=el('span',exportClass+'-feedback');feedback.setAttribute('role','status');const exportButton=btn('ov-small '+exportClass+'-export',L('Dodaj u kalendar','Add to calendar'),()=>{
            if(!ready||seq!==serial||account?.id!==id||req!==calendarRequest||!row.isConnected)return;
            try{exporter.download(b.slots,lang()==='en');feedback.dataset.kind='info';feedback.textContent=L('Otvori preuzetu .ics datoteku u kalendaru.','Open the downloaded .ics file in your calendar.');}catch{feedback.dataset.kind='error';feedback.textContent=L('Izvoz nije uspio. Osvježi rezervacije i pokušaj ponovno.','Export failed. Refresh bookings and try again.');}
        });actions.append(exportButton,feedback);}
        row.append(actions);}
    return row;
}
let upcomingRead=0;
async function upcomingView(seq){
    const ticket=++upcomingRead;
    const host=$('dorm-upcoming');if(!host)return;
    const r=await readReservationWindow(wall().date,add(wall().date,30));if(seq!==serial||!ready||ticket!==upcomingRead)return;
    hasCurrentGym=r.blocks.some(b=>b.live||b.status==='booked'&&b.startAt<=Date.now()&&b.endAt>Date.now());
    const upcoming=r.blocks.filter(b=>b.status==='active'||(b.endAt>Date.now()&&b.status!=='done'));
    host.replaceChildren();host.hidden=!upcoming.length&&!r.failed;if(host.hidden)return;
    const head=el('div','ov-section-head');head.append(el('h2','',L('Moje aktivnosti','My activities')),link('ov-all',L('Sve rezervacije','All bookings'),'moje-rezervacije.html'));host.append(head);
    if(upcoming.length){
        host.append(el('p','ov-subtitle',L('Tvoje nadolazeće rezervacije','Your upcoming bookings')));
        const list=el('div','ov-upcoming-list');list.tabIndex=0;list.setAttribute('role','region');list.setAttribute('aria-label',L('Nadolazeće rezervacije','Upcoming bookings'));
        for(let i=0;i<upcoming.length;i+=4){const page=el('div','ov-upcoming-page');for(const b of upcoming.slice(i,i+4))page.append(reservationCard(b,true));list.append(page);}
        host.append(list);const n=list.children.length;
        if(n>1){let at=0;const nav=el('div','ov-carousel-nav'),count=el('span','ov-carousel-count');const go=i=>{at=Math.max(0,Math.min(n-1,i));list.scrollTo({left:list.children[at].offsetLeft-list.children[0].offsetLeft,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});sync();};const prev=btn('ov-carousel-arrow','‹',()=>go(at-1)),next=btn('ov-carousel-arrow','›',()=>go(at+1));prev.setAttribute('aria-label',L('Prethodne rezervacije','Previous bookings'));next.setAttribute('aria-label',L('Sljedeće rezervacije','Next bookings'));function sync(){prev.disabled=at===0;next.disabled=at===n-1;count.textContent=`${at+1} / ${n}`;}list.addEventListener('scroll',()=>{let best=Infinity;for(let i=0;i<n;i++){const distance=Math.abs(list.scrollLeft-(list.children[i].offsetLeft-list.children[0].offsetLeft));if(distance<best){best=distance;at=i;}}sync();},{passive:true});list.addEventListener('keydown',e=>{if(e.target===list&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();go(at+(e.key==='ArrowRight'?1:-1));}});nav.append(prev,count,next);host.append(nav);sync();}
    }
    if(r.failed)host.append(el('p','ov-warning',L('Dio rezervacija nije moguće učitati.','Some bookings could not be loaded.')));
}
const requestedCalendar=new URLSearchParams(location.search),requestedDate=requestedCalendar.get('datum');
let calendarDay=/^\d{4}-\d{2}-\d{2}$/.test(requestedDate||'')&&Number.isFinite(Date.parse(requestedDate+'T12:00Z'))&&new Date(requestedDate+'T12:00Z').toISOString().slice(0,10)===requestedDate?requestedDate:null;
let calendarFilter=['laundry','dryers','gym'].includes(requestedCalendar.get('aktivnost'))?requestedCalendar.get('aktivnost'):'all',calendarRequest=0;
async function calendarView(host){
    const seq=serial,request=++calendarRequest;calendarDay=calendarDay||wall().date;
    const first=calendarDay.slice(0,7)+'-01',d=new Date(first+'T12:00Z');d.setUTCMonth(d.getUTCMonth()+1);const nextMonth=d.toISOString().slice(0,10),last=add(nextMonth,-1);
    const p=el('section','ov-calendar-panel'),head=el('div','ov-cal-header'),nav=el('div','ov-month-nav');
    const shift=n=>{const x=new Date(first+'T12:00Z');x.setUTCMonth(x.getUTCMonth()+n);calendarDay=x.toISOString().slice(0,10);void calendarView(host);};
    const prev=btn('ov-nav','‹',()=>shift(-1)),next=btn('ov-nav','›',()=>shift(1));prev.setAttribute('aria-label',L('Prethodni mjesec','Previous month'));next.setAttribute('aria-label',L('Sljedeći mjesec','Next month'));
    nav.append(prev,el('h2','ov-month',dateFmt(first,{month:'long',year:'numeric'})),next);const tools=el('div','ov-cal-tools');tools.append(btn('ov-today',L('Danas','Today'),()=>{calendarDay=wall().date;void calendarView(host);}));if(site==='igk'&&(window.DomLaundryCalendar||window.DomDryerCalendar))tools.append(btn('ov-today ov-cal-refresh',L('Osvježi','Refresh'),()=>{void calendarView(host);}));head.append(nav,tools);
    const filters=el('div','ov-filters'),grid=el('div','ov-cal-grid'),legend=el('div','ov-legend'),details=el('section','ov-day-panel');
    p.append(head,filters,grid,legend);host.replaceChildren(p,details);
    const mine=el('section','st-extras');host.append(mine);
    void extras(mine);
    let records=[],failed=false,loading=true,machineFailed=false;
    const draw=()=>{
        filters.replaceChildren();for(const k of ['all','laundry','dryers','gym']){const b=btn('ov-filter',k==='all'?L('Sve','All'):name(k),()=>{calendarFilter=k;draw();});b.setAttribute('aria-pressed',String(calendarFilter===k));if(meta[k])b.style.setProperty('--ov-accent',meta[k][5]);filters.append(b);}
        grid.replaceChildren();for(let i=0;i<7;i++)grid.append(el('span','ov-weekday',dateFmt(add('2026-01-05',i),{weekday:'short'})));
        const offset=(new Date(first+'T12:00Z').getUTCDay()+6)%7,days=Number(last.slice(-2)),n=Math.ceil((offset+days)/7)*7;
        const list=records.filter(b=>calendarFilter==='all'||b.module===calendarFilter);
        for(let i=0;i<n;i++){
            if(i<offset||i>=offset+days){grid.append(el('span','ov-day-empty'));continue;}
            const date=add(first,i-offset),b=btn('ov-day','',()=>{calendarDay=date;draw();grid.querySelector(`[data-date="${date}"]`)?.focus();});b.dataset.date=date;b.setAttribute('aria-pressed',String(date===calendarDay));if(date===wall().date)b.setAttribute('aria-current','date');b.setAttribute('aria-label',dateFmt(date,{dateStyle:'full'}));
            const dots=el('span','ov-day-dots');for(const k of [...new Set(list.filter(x=>x.date===date).map(x=>x.module))]){const dot=el('span','ov-cal-dot');dot.style.background=meta[k][5];dots.append(dot);}b.append(el('strong','ov-day-num',i-offset+1),dots);grid.append(b);
        }
        legend.replaceChildren();for(const k of ['laundry','dryers','gym']){const x=el('span','ov-legend-item'),dot=el('span','ov-cal-dot');dot.style.background=meta[k][5];x.append(dot,el('span','',name(k)));legend.append(x);}
        details.replaceChildren();const entries=list.filter(b=>b.date===calendarDay),top=el('div','ov-section-head');top.append(el('h2','',dateFmt(calendarDay,{dateStyle:'full'})),el('span','ov-count',loading?'—':String(entries.length)));details.append(top);
        if(loading)details.append(el('p','ov-empty',L('Učitavanje rezervacija…','Loading bookings…')));else if(entries.length){const rows=el('div','ov-day-list');for(const b of entries)rows.append(reservationCard(b,false,!machineFailed));details.append(rows);}else details.append(el('p','ov-empty',failed?L('Podaci nisu dostupni.','Data unavailable.'):L('Nema rezervacija za ovaj dan.','No bookings for this day.')));
        if(failed)details.append(el('p','ov-warning',L('Dio podataka nije učitan; prikaz možda nije potpun.','Some data could not be loaded; the view may be incomplete.')));
        if(site==='igk'&&window.DomLaundryCalendar){details.append(el('p','da-laundry-calendar-copy',window.DomDryerCalendar?L('Dodaj termin u osobni kalendar (.ics). Za otkazivanje otvori aktivnost. Uvezeni događaji ne ažuriraju se automatski nakon izmjene rezervacije.','Add a booking to your calendar (.ics). Open the activity to cancel. Imported events do not update automatically when bookings change.'):L('Praonica: odaberi rezervaciju za izvoz u osobni kalendar (.ics) ili otvori praonicu za otkazivanje pojedinačnih termina. Uvezeni događaji ne ažuriraju se automatski nakon izmjene rezervacije.','Laundry: export a booking to your personal calendar (.ics), or open laundry to cancel individual slots. Imported events do not update automatically when bookings change.')));}else details.append(el('p','restored-muted',L('Pregled praonice, sušilica i teretane. Izmjena rezervacija još nije povezana.','Laundry, dryer and gym schedule. Booking changes are not connected yet.')));
    };
    let read=0;
    async function updateCalendar(){
        const ticket=++read;
        const result=await readReservationWindow(first,last);
        if(seq!==serial||!ready||request!==calendarRequest||!host.contains(p)||ticket!==read)return;
        const focused=grid.contains(document.activeElement)?document.activeElement.dataset.date:null;
        hasCurrentGym=result.blocks.some(b=>b.live||b.status==='booked'&&b.startAt<=Date.now()&&b.endAt>Date.now());
        records=result.blocks;failed=result.failed;machineFailed=result.machineFailed;loading=false;draw();
        if(focused)grid.querySelector('[data-date="'+focused+'"]')?.focus({preventScroll:true});
    }
    gymCalendarUpdate=updateCalendar;draw();await updateCalendar();
}
/* V2.1.6: source-aware live read-only dining view. The service credential stays on the server. */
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
async function modulePage(){
 const host=$('restored-module');if(!host)return;
 host.replaceChildren();pageUpdate=null;
 if(view==='menza')return diningView(host);
 if(view==='bookings')return calendarView(host);
 if(view==='gym'&&typeof window.renderDomGymMembership==='function')return window.renderDomGymMembership(host,{stream:gymStream,L,el,btn,wall,add,dateFmt,clock,stamp,rpc,query,account:()=>account,serial:()=>serial,ready:()=>ready,refreshUnread,write:args=>timed(()=>client.rpc('book_gym_session',args),20000),cancelBooking:args=>timed(()=>client.rpc('cancel_gym_session',args),20000)});
 return studentPage(host);
}
async function render(force=false){if(!ready||(refreshing&&!force))return;const rid=++renderId;refreshing=true;try{if(view==='home')await home();else if(view==='laundry'||view==='dryers')await machinePage();else await modulePage();}catch{const h=$('restored-module')||$('rx-error')||$('status');if(h){h.hidden=false;h.append(el('p','restored-muted',L('Dio podataka nije dostupan.','Some data is unavailable.')));}}finally{if(rid===renderId)refreshing=false;}}
function retryAccount(){
 if(!signingOut && !document.hidden && !ready && (client||init()))void verify();
}
$('restored-retry').onclick=retryAccount;
window.addEventListener('dormsy:offline',()=>{
 // Invalidate a pending check only. Do not tear down the UI, form state or live channel controller.
 if(!ready && !signingOut){
  serial++;
  gateMsg('Nema internetske veze. Provjeri Wi-Fi ili mobilne podatke.','No internet connection. Check your Wi-Fi or mobile data.',true);
 }
});
window.addEventListener('dormsy:reconnected',()=>{
 if(!ready)retryAccount();else gymStream?.request('sync');
});
window.addEventListener('dorm-language-change',()=>{setTheme();gymStream?.redraw();if(ready){render(true);if($('da-header-notices')?.open)void loadNotifications();}});window.addEventListener('pagehide',()=>{serial++;hide();});window.addEventListener('pageshow',e=>{if(e.persisted&&client)verify();});document.addEventListener('visibilitychange',()=>{if(document.hidden){serial++;hide();}else if(client)verify();});setInterval(()=>{if(ready&&!document.hidden&&navigator.onLine!==false)void reminders();},60000+Math.floor(Math.random()*13000));if(view==='menza'){setInterval(()=>{if(ready&&!document.hidden)diningRefresh?.();},600000);setInterval(()=>{if(ready&&!document.hidden&&diningDate!==wall().date)render(true);},15000);}if(init())verify();
})();
