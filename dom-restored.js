/* V2.1.4 activity colours and restored read-only views; includes V2.1.2 hotfix: verify account before revealing UI; load module data independently. */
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

/* V2.4.8.11 · IGK. Each channel carries only invalidations from SQL 94.
 * All reads still go through the existing authenticated RPC / RLS client.
 * This module has no send path. A batch that arrives during a read is drained next. */
let gymStream=null, gymLeave=Promise.resolve(), gymCalendarUpdate=null;
const gymViews={
    student:['gym','home','bookings','closures'],
    reception:['gym','reception','custody','closures'],
    admin:['gym','admin','closures']
};
function startGymStream(){
    if(site!=='igk'||!gymViews[role]?.includes(view)||document.hidden)return null;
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
    const activeTab=()=>location.hash.slice(1)||'home';
    function routes(){
        const plan=new Map();
        const shared=['occupancy','rules','closures'];
        if(view==='admin'&&activeTab()!=='audit'&&!['activities','inventory'].includes(activeTab()))return plan;
        if(!student&&(['gym','custody'].includes(view)||(view==='admin'&&activeTab()==='audit'))){
            plan.set('staff',['bookings','key','custody','operations','payments','closures','rules']);
        }else{
            if(view!=='bookings')plan.set('state',shared);
            if(student&&view!=='closures'){
                plan.set('student:'+actor,['payments','bookings','custody','operations']);
                if(view==='gym')plan.set('day:'+watched,['availability']);
            }
        }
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
        if(refreshing||document.querySelector('dialog[open]')){
            flushTimer=setTimeout(drain,450);return;
        }
        const changes=new Set(dirty);dirty.clear();inFlight=true;
        const any=(...keys)=>keys.some(k=>changes.has(k));
        const full=any('sync','check');
        nextRead=Date.now()+(student?jitter(1550,950):role==='admin'?2000:850);
        try{
            let done=true;
            if(view==='gym'){
                const handler=student?window.updateDomGymMembership:
                    role==='reception'?gymReceptionController?.update:gymAdminController?.update;
                if(handler)done=await handler(changes);
                else if(student&&window.refreshDomGymMembership)await window.refreshDomGymMembership();
            }else if(view==='home'||view==='reception'){
                const work=[];
                if(any('sync','occupancy','rules','closures')||(!connected&&full)){
                    work.push(availability('gym').then(value=>{
                        if(!valid())return;
                        const target=document.querySelector(student?'[data-activity="gym"] .ov-availability':'[data-module="gym"] .rx-state');
                        statusNode(target,value,!student);
                    }));
                }
                if(student&&any('bookings','sync'))work.push(upcomingView(seq));
                await Promise.all(work);
            }else if(view==='bookings'&&(full||any('bookings'))){
                await gymCalendarUpdate?.();
            }else if((view==='custody'&&(full||any('bookings','key','custody')))||
                     (view==='closures'&&(full||any('closures','rules')))||
                     (view==='admin'&&routes().size)){
                await render();
            }
            failures=0;
            if(done===false)for(const key of changes)dirty.add(key);
            else if(valid()&&student&&any('payments','bookings','custody'))void refreshUnread();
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
                const channel=client.channel(prefix+key,{config:{private:true}});
                const rec={channel,ok:false};channels.set(key,rec);
                const current=()=>valid()&&channels.get(key)===rec;
                channel.on('broadcast',{event:'invalidate'},packet=>{
                    const scope=packet?.payload?.scope;
                    if(!current()||!allowed.includes(scope))return;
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
        }else if(slot!==lastSlot&&view==='gym')request('clock');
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
    function hash(){
        if(valid()&&view==='admin'){connected=false;void connect();}
    }
    function stop(){
        stopped=true;dayJoin?.resolve();dayJoin=null;resolveInitial();clearTimeout(flushTimer);clearTimeout(pollTimer);
        clearTimeout(retryTimer);clearInterval(scanTimer);dirty.clear();
        window.removeEventListener('offline',offline);window.removeEventListener('online',online);
        window.removeEventListener('hashchange',hash);
        for(const k of channels.keys())remove(k);
    }
    window.addEventListener('offline',offline);window.addEventListener('online',online);
    window.addEventListener('hashchange',hash);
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
function hide(){ready=false;gymStream?.stop();gymStream=null;gymCalendarUpdate=null;laundryController?.hide();staffLaundryController?.hide();staffDryerController?.hide();gymReceptionController?.hide();gymAdminController?.hide();const notices=$('da-header-notices');if(notices?.open)notices.close();for(const id of ['gym-confirm','gym-cancel-confirm']){const d=$(id);if(d?.open)d.close();}app.hidden=true;gate.hidden=false;}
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
async function logout(){signingOut=true;serial++;hide();gateMsg('Odjava…','Signing out…');let ok=false;try{ok=!(await timed(()=>client.auth.signOut({scope:'local'}),AUTH_TIMEOUT)).error;}catch{}finally{try{if(studentSession)studentSession.clear();else sessionStorage.removeItem(sk);}catch{}login(ok?'':'logoutError');}}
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
  gymStream=startGymStream();
  if(gymStream)await gymStream.begin();
  if(seq!==serial||!ready)return;
  void render(true);void refreshUnread();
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
    // The compact layout originally inserts HR/EN in a separate wrapper;
    // moving every action into one toolbar fixes alignment on mobile.
    if(compact&&toolbar.parentElement===compact)compact.append(toolbar);
    setTheme();
}
async function refreshUnread(){
 const badge=$('da-unread');if(!badge||!ready||role!=='student')return;
 const seq=serial;try{const {count,error}=await readRequest(()=>client.from('notifications').select('id',{count:'exact',head:true}).eq('residence_id',site).eq('student_id',account.id).is('read_at',null));
 if(seq!==serial||!ready)return;badge.hidden=!!error||!count;badge.textContent=count>99?'99+':String(count||0);
 }catch{if(seq===serial)badge.hidden=true;}
}
async function openHeaderNotifications(){
    if(!ready||role!=='student')return;
    let dialog=$('da-header-notices');
    if(!dialog){
        dialog=el('dialog','da-header-dialog');dialog.id='da-header-notices';dialog.setAttribute('aria-labelledby','da-header-notices-title');
        const title=el('h2');title.id='da-header-notices-title';
        const content=el('div');content.id='da-header-notices-content';content.setAttribute('aria-live','polite');
        const form=el('form');form.method='dialog';const close=el('button','da-notice-close');close.id='da-header-notices-close';close.type='submit';
        form.append(close);dialog.append(title,content,form);app.append(dialog);
    }
    const seq=serial;
    put('da-header-notices-title',L('Moje obavijesti','My notifications'));
    put('da-header-notices-close',L('U redu','Close'));
    const host=$('da-header-notices-content');host.replaceChildren(el('p','',L('Učitavanje…','Loading…')));
    if(!dialog.open)dialog.showModal();
    const r=await query('notifications','title_hr,title_en,created_at,read_at',q=>q.eq('student_id',account.id).order('created_at',{ascending:false}).limit(20));
    if(seq!==serial||!ready||!dialog.open)return;
    host.replaceChildren();
    if(textResult(host,r,L('Nema obavijesti.','No notifications.'))){
        for(const x of r.data){const row=el('div','da-notice-item');row.append(el('strong','',lang()==='en'?(x.title_en||x.title_hr):x.title_hr),el('small','',stamp(x.created_at)));host.append(row);}
    }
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
async function availability(k){if(k==='laundry'||k==='dryers')return machineSummary(k);if(k==='gym'){const r=await rpc('gym_occupancy');if(r.error)return errState(r.error);const x=r.data?.[0];return !x?pending():!x.is_open?closed():{text:L(`${x.free_count} od ${x.capacity} slobodno`,`${x.free_count} of ${x.capacity} free`),state:x.free_count?'free':'busy'};}if(k==='playstation'){const r=await rpc('room_availability');if(r.error)return errState(r.error);const x=r.data?.[0];return !x||x.status==='disabled'?pending():x.status==='closed'?closed():{text:x.available?L('Slobodno','Available'):L('Zauzeto','Occupied'),state:x.available?'free':'busy'};}const r=await rpc('loan_availability',{p_activity:k});if(r.error)return errState(r.error);const a=r.data||[];if(!a.length||a[0].mode!=='demo'||a.some(x=>x.total==null||x.available==null||!x.stock_confirmed))return pending();if(!a[0].is_open)return closed();const n=a.reduce((s,x)=>s+x.available,0),t=a.reduce((s,x)=>s+x.total,0);return {text:L(`${n} od ${t} dostupno`,`${n} of ${t} available`),state:n?'free':'busy'};}
function statusNode(node,s,rx=false){if(!node)return;node.dataset.state=s.state;if(rx)node.textContent=s.text;else node.replaceChildren(el('span','ov-dot'),el('span','',s.text));}
function panel(host,title,detail){const p=el('section','dc-panel');if(title)p.append(el('h2','',title));if(detail)p.append(el('p','restored-muted',detail));host.append(p);return p;}
function item(host,title,detail){const a=el('article','restored-item');a.append(el('strong','',title));if(detail!==undefined)a.append(el('small','',detail));host.append(a);return a;}
function textResult(host,r,empty){if(r.error){host.append(el('p','restored-muted',errState(r.error).text));return false;}if(!Array.isArray(r.data)||!r.data.length){host.append(el('p','restored-muted',empty));return false;}return true;}
function boardRows(host,r,limit=20){host.replaceChildren();if(!textResult(host,r,L('Trenutno nema novih objava doma.','No residence announcements.')))return;for(const x of r.data.slice(0,limit)){const a=el('article','restored-board-item');a.append(el('strong','',(x.important?'★ ':'')+(lang()==='en'?(x.title_en||x.title_hr):x.title_hr)),el('p','',lang()==='en'?(x.body_en||x.body_hr):x.body_hr),el('small','restored-muted',stamp(x.published_at)));host.append(a);}}
const boardQuery=()=>query('residence_announcements','title_hr,title_en,body_hr,body_en,important,published_at',q=>q.is('withdrawn_at',null).order('published_at',{ascending:false}).limit(20));
const bookingsQuery=()=>query('machine_reservations','id,activity_code,machine_number,booking_date,slot_minute,starts_at,cancelled_at',q=>q.eq('student_id',account.id).is('cancelled_at',null).gte('booking_date',wall().date).order('starts_at').limit(200));
function drawBookings(host,r,kind){host.replaceChildren();if(r.error){host.append(el('p','restored-muted',unknown().text));return;}const a=(r.data||[]).filter(x=>(!kind||x.activity_code===kind)&&new Date(x.starts_at).getTime()+1800000>Date.now());if(!a.length){host.append(el('p','restored-muted',L('Nema nadolazećih rezervacija.','No upcoming bookings.')));return;}for(const x of a)item(host,`${name(x.activity_code)} · ${x.machine_number}`,`${dateFmt(x.booking_date)} · ${clock(x.slot_minute)}–${clock(x.slot_minute+30)}`);}
async function home(){const diningLabel=document.querySelector('.menza-home-copy small');if(diningLabel)diningLabel.textContent=L('Današnji jelovnici','Today’s menus');put('restored-greeting',L(`Bok, ${account.firstName}!`,`Hi, ${account.firstName}!`));for(const b of document.querySelectorAll('[data-target]'))b.onclick=()=>location.href=b.dataset.target;const seq=serial;for(const k of modules)statusNode(document.querySelector(`[data-activity="${k}"] .ov-availability`),{text:L('Učitavanje…','Loading…'),state:'unknown'});const board=$('db-board-entries');if(board)board.replaceChildren(el('p','db-empty',L('Učitavanje objava…','Loading announcements…')));const upcoming=$('dorm-upcoming');if(upcoming){upcoming.hidden=true;upcoming.replaceChildren();}const all=modules.map(async k=>{const s=await availability(k);if(seq===serial&&ready)statusNode(document.querySelector(`[data-activity="${k}"] .ov-availability`),s);});const b=boardQuery().then(r=>{if(seq===serial&&ready)boardRows($('db-board-entries'),r,3);});const up=upcomingView(seq);put('ov-availability-note',L('Dostupnost prema testnoj bazi Supabase, ne fizičkom stanju uređaja.','Availability from the Supabase test database, not the physical device status.'));await Promise.all([...all,b,up]);}
function rxTile(k,s){const m=meta[k],a=link('rx-tile','',m[3]);a.dataset.module=k;a.style.setProperty('--rx-color',m[5]);a.style.setProperty('--rx-hover',m[6]);const st=el('span','rx-state');statusNode(st,s,true);a.append(art(k),el('strong','',name(k)),st);return a;}
function rxRow(k,t,sub,h){const a=link('rx-row','',h),c=el('span','rx-row-copy');c.append(el('strong','',t),el('small','',sub));a.append(art(k),c,el('span','dorm-arrow dorm-arrow-right'));return a;}
function rxKpi(k,t,v,sub,h){const a=link('rx-kpi','',h),top=el('div','rx-kpi-top');top.append(el('span','',t),art(k,'rx-kpi-icon'));a.append(top,el('strong','',v),el('small','',sub));return a;}
async function reception(){const seq=serial;put('rx-subtitle',L(`Recepcija · ${site==='igk'?'IGK':'Trsat'} · ${account.firstName} ${account.lastName}`,`Reception · ${site==='igk'?'IGK':'Trsat'} · ${account.firstName} ${account.lastName}`));put('rx-date',dateFmt(wall().date,{dateStyle:'full'}));put('rx-demo',L('Supabase · testno okruženje','Supabase · test environment'));const host=$('rx-modules'),ks=[...modules,...(site==='trsat'?['barbecue']:[]),'issues','students','stats'];host.replaceChildren(...ks.map(k=>rxTile(k,pending())));$('rx-quick').replaceChildren(rxRow('students',L('Pronađi studenta','Find a student'),'','recepcija-studenti.html'),rxRow('sports',L('Domske iskaznice i razduživanje','Residence cards and returns'),'','recepcija-razduzivanje.html'),rxRow('issues',L('Čišćenje / zatvaranje','Cleaning / closures'),'','recepcija-zatvaranja.html'),rxRow('stats',L('Konfiguracija','Configuration'),'','recepcija-konfiguracija.html'));for(const id of ['rx-alerts','rx-recent','rx-notes'])$(id).replaceChildren(el('p','rx-empty',L('Prikaz još nije povezan.','Not connected yet.')));put('rx-custody',L('Pregled zadržanih iskaznica iz baze.','View held cards from the database.'));$('rx-kpis').replaceChildren(rxKpi('laundry',L('Današnji termini','Today’s slots'),'—',L('Polusatni termini','Half-hour slots'),'recepcija-praonica.html'),rxKpi('sports',L('Aktivna zaduženja','Outstanding items'),'—',L('U povezivanju','Pending'),'recepcija-razduzivanje.html'),rxKpi('issues',L('Neriješene prijave','Open issues'),'—',L('Kvarovi i problemi doma','Residence issues'),'recepcija-prijave.html'));await Promise.all([...modules.map(async k=>{const s=await availability(k);if(seq===serial&&ready)statusNode(host.querySelector(`[data-module="${k}"] .rx-state`),s,true);}),query('machine_reservations','id',q=>q.eq('booking_date',wall().date).is('cancelled_at',null)).then(r=>{if(seq===serial&&ready&&!r.error)$('rx-kpis').children[0].querySelector('strong').textContent=r.data.length;}),query('issue_reports','id,status',q=>q.neq('status','resolved')).then(r=>{if(seq===serial&&ready&&!r.error)$('rx-kpis').children[2].querySelector('strong').textContent=r.data.length;})]);}
const tabs=[['home','Pregled','Overview','Sažetak naselja','Residence summary','#dceefa'],['students','Studenti','Students','Računi i iskaznice','Records and cards','#c3e6fb','admin-studenti.html'],['staff','Zaposlenici','Staff','Evidencija djelatnika','Staff directory','#d1d5db','admin-djelatnici.html'],['activities','Aktivnosti','Activities','Pravila i ograničenja','Rules and limits','#b4edf0'],...(site==='igk'?[['laundry','Praonica','Laundry','Raspored, kvarovi i zatvaranja','Schedule, outages and closures','#c3e6fb','admin-praonica.html'],['dryers','Sušilice','Dryers','Raspored, kvarovi i zatvaranja','Schedule, outages and closures','#b4edf0','admin-susilice.html'],['gym','Teretana','Gym','Članarine, statistika i zatvaranja','Memberships, statistics and closures','#d1d5db','admin-teretana.html']]:[]),['prices','Cjenik','Prices','Cijene usluga','Service prices','#efd18a'],['inventory','Inventar','Inventory','Uređaji, oprema i igre','Machines, equipment and games','#ffce9d'],['stats','Statistika','Statistics','Zbirni izvještaji naselja','Aggregate residence reports','#b9a2e8','admin-statistika.html'],['audit','Evidencija promjena','Change log','Radnje djelatnika','Staff actions','#f9d5d9'],['settings','Postavke naselja','Residence settings','Informacije i kontakti','Information and contacts','#dceee4','admin-postavke.html']];
const paths={gym:'M6 12h12M3 9v6m3-8v10m12-10v10m3-8v6',home:'M3 10 12 3l9 7M5 9v12h14V9M9 21v-7h6v7',students:'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0',staff:'M9 5V3h6v2M3 7h18v14H3zM3 12h18',activities:'M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2m10 10 2 2',prices:'M8 5h8M8 12h8M8 19h8',inventory:'M3 7 12 3l9 4v10l-9 4-9-4zM3 7l9 5 9-5M12 12v9',stats:'M3 3v18h18M7 16v-4m5 4V7m5 9v-6',audit:'M5 3h14v18H5zM8 8h8M8 12h8M8 16h5',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v4m0 12v4M2 12h4m12 0h4'};
function adminIcon(id){const a=el('span');a.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[id]||paths.home}"/></svg>`;return a.firstChild;}
async function admin(){const seq=serial,tab=location.hash.slice(1)||'home';put('admin-header-site',L('Administrator','Administrator')+' · '+(site==='igk'?'IGK':'Trsat')+' · '+account.firstName);put('admin-welcome',L('Administracija naselja','Residence administration'));put('admin-desc',L('Pravila, resursi i evidencija na jednom mjestu.','Rules, resources and records in one place.'));put('admin-site',site==='igk'?'IGK':'Trsat');put('admin-warning',site==='igk'?L('Testna baza · upravljanje praonicom, sušilicama i teretanom je povezano; ostali moduli postupno se aktiviraju.','Test database · laundry, dryer and gym management are connected; other modules are being enabled gradually.'):L('Stvarni računi · testna baza. Operativne izmjene još nisu omogućene.','Real accounts · test database. Operational changes are not enabled yet.'));const nav=$('admin-nav'),host=$('admin-content');nav.replaceChildren();for(const t of tabs){const a=link('','',t[6]||'#'+t[0]);a.append(adminIcon(t[0]),el('span','',L(t[1],t[2])));if(t[0]===tab)a.setAttribute('aria-current','page');nav.append(a);}host.replaceChildren();if(tab==='audit'){const p=panel(host,L('Evidencija aktivnosti djelatnika','Staff activity log'),L('Današnji zapisi iz Supabasea.','Today’s entries from Supabase.'));const r=await rpc('get_staff_activity_log',{p_limit:100});if(seq!==serial||!ready)return;if(textResult(p,r,L('Danas nema zapisa.','No entries today.')))for(const x of r.data)item(p,x.actor_label+' · '+x.action_code,stamp(x.occurred_at)+' · '+name(x.module));return;}if(['activities','inventory'].includes(tab)){const p=panel(host,L('Dostupnost aktivnosti','Activity availability'));const g=el('div','restored-grid');p.append(g);await Promise.all(modules.map(async k=>{const s=await availability(k);if(seq===serial&&ready)item(g,name(k),s.text);}));return;}if(tab!=='home'){panel(host,L('U povezivanju','Pending'),L('Ovaj dio još nije spojen na stvarne podatke.','This area is not connected yet.'));return;}const metrics=el('div','admin-metrics');for(const t of [L('Aktivni moduli','Enabled modules'),L('Studentski računi','Student accounts'),L('Djelatnici','Staff')]){const a=el('div','admin-metric');a.append(el('strong','','—'),el('small','',t));metrics.append(a);}host.append(metrics,el('h2','',L('Upravljanje naseljem','Manage residence')));const g=el('div','admin-grid');for(const t of tabs.slice(1)){const a=link('admin-card','',t[6]||'#'+t[0]),ar=el('span','admin-art'),c=el('div','admin-copy');ar.style.background=t[5];ar.append(adminIcon(t[0]));c.append(el('strong','',L(t[1],t[2])),el('small','',L(t[3],t[4])));a.append(ar,c,el('span','admin-next','›'));g.append(a);}host.append(g);/* Profile listing coverage depends on the existing RLS; leave aggregate counts pending rather than displaying incomplete totals. */}
let selectedDate=null,selectedMachine=null,period=-1,allExpanded=false,machineRows=[],dateRequest=0;
function dateLimit(){return site==='igk'?30:0;}
function drawDates(){const today=wall().date,max=add(today,dateLimit());if(!selectedDate||selectedDate<today||selectedDate>max)selectedDate=today;const delta=Math.round((new Date(selectedDate+'T12:00Z')-new Date(today+'T12:00Z'))/86400000),first=Math.floor(delta/7)*7;const picker=$('date-picker');picker.min=today;picker.max=max;picker.value=selectedDate;put('date-label',dateFmt(selectedDate,{dateStyle:'full'}));put('date-window',L('Pregled do '+dateFmt(max),'View through '+dateFmt(max)));$('prev-week').disabled=first===0;$('next-week').disabled=first+7>dateLimit();const g=$('dates');g.replaceChildren();for(let i=first;i<=Math.min(first+6,dateLimit());i++){const d=add(today,i),b=btn('choice date','',()=>changeDate(d));b.dataset.date=d;b.setAttribute('aria-pressed',String(d===selectedDate));b.append(el('span','',i===0?L('Danas','Today'):dateFmt(d,{weekday:'short'})),el('strong','',Number(d.slice(-2))),el('small','',dateFmt(d,{month:'short'})));g.append(b);} }
function changeDate(d){selectedDate=d;drawDates();loadMachines();}
const mKind=()=>view.includes('dryers')?'dryers':'laundry',mName=()=>mKind()==='dryers'?L('Sušilica','Dryer'):L('Perilica','Machine');
const states={free:['Slobodno','Available'],booked:['Zauzeto','Booked'],mine:['Moja rezervacija','My booking'],blocked:['Nedostupno','Unavailable'],past:['Prošlo','Past']};
function drawSlots(){const rows=machineRows.filter(x=>x.machine_number===selectedMachine);put('machine-pill',selectedMachine==null?'—':`${mName()} ${selectedMachine}`);const g=$('slots'),track=$('availability-track'),periods=$('periods');g.replaceChildren();track.replaceChildren();periods.replaceChildren();if(!rows.length)return;put('slot-hint',L('Dostupnost prema rasporedu · 30 min','Availability from the schedule · 30 min'));const labels=[[L('Cijeli dan','All day'),-1],[L('Noć','Night'),0],[L('Jutro','Morning'),1],[L('Popodne','Afternoon'),2],[L('Večer','Evening'),3]];for(const [t,i] of labels){const b=btn('choice',t,()=>{period=i;drawSlots();});b.setAttribute('aria-pressed',String(period===i));periods.append(b);}for(const x of rows){const a=el('span','availability-block');a.dataset.state=x.status;a.title=clock(x.slot_minute)+' · '+L(...(states[x.status]||['Nema podataka','Unknown']));track.append(a);}const visible=period===-1?[0,1,2,3]:[period];for(const i of visible){const a=rows.filter(x=>Math.floor(x.slot_minute/360)===i),card=el('section','period-card expanded'),toggle=btn('period-toggle','',()=>{content.hidden=!content.hidden;toggle.setAttribute('aria-expanded',String(!content.hidden));});toggle.append(el('strong','',`${clock(i*360)} – ${clock((i+1)*360)}`),el('span','free-count',`${a.filter(x=>x.status==='free').length} ${L('slob.','free')}`),el('span','machine-chevron'));const content=el('div','period-content');content.hidden=period===-1&&!allExpanded&&i!==visible.find(j=>rows.some(x=>Math.floor(x.slot_minute/360)===j&&x.status==='free'));toggle.setAttribute('aria-expanded',String(!content.hidden));for(const x of a){const b=el('button','choice slot');b.type='button';b.dataset.state=x.status;b.disabled=true;b.append(el('strong','',`${clock(x.slot_minute)}–${clock(x.slot_minute+30)}`),el('small','restored-slot-label',L(...(states[x.status]||['Nema podataka','Unknown']))));content.append(b);}card.append(toggle,content);g.append(card);}put('show-all',allExpanded?L('Sažmi sve','Collapse all'):L('Prikaži sve','Show all'));$('show-all').setAttribute('aria-pressed',String(allExpanded));const mine=rows.filter(x=>x.status==='mine').length;put('limit-count',String(mine));put('picked-count','0');put('selection',L('Pregled rasporeda · rezerviranje i otkazivanje još nisu aktivni.','Schedule preview · booking and cancellation are not enabled yet.'));}
async function loadMachines(){const req=++dateRequest,seq=serial,kind=mKind();put('status',L('Učitavanje rasporeda…','Loading schedule…'));$('machines').replaceChildren();$('slots').replaceChildren();$('availability-track').replaceChildren();put('machine-pill','—');put('limit-count','—');put('picked-count','0');const r=await rpc('machine_availability',{p_activity:kind,p_date:selectedDate});if(req!==dateRequest||seq!==serial||!ready)return;machineRows=Array.isArray(r.data)?r.data:[];if(r.error||!machineRows.length){put('status',r.error?errState(r.error).text:pending().text);selectedMachine=null;drawSlots();return;}put('status','');const ids=[...new Set(machineRows.map(x=>x.machine_number))];if(!ids.includes(selectedMachine))selectedMachine=ids[0];function drawMachines(){const g=$('machines');g.replaceChildren();for(const id of ids){const n=machineRows.filter(x=>x.machine_number===id&&x.status==='free').length,b=btn('choice machine','',()=>{selectedMachine=id;drawMachines();drawSlots();});b.dataset.machine=id;b.setAttribute('aria-pressed',String(id===selectedMachine));b.append($('washer-icon').content.cloneNode(true),el('strong','',`${mName()} ${id}`),el('small','',`${L('Slobodno','Free')}: ${n}`));g.append(b);}}drawMachines();drawSlots();}
async function machinePage(){if(view==='dryers'&&site==='igk'&&role==='student'&&typeof window.createDomDryerBooking==='function'){laundryController ||= window.createDomDryerBooking({$,L,el,btn,put,wall,add,dateFmt,clock,rpc,query,bookingsQuery,drawBookings,ready:()=>ready,account:()=>account,serial:()=>serial,refreshUnread,write:args=>timed(()=>client.rpc('book_machine_slots',args),20000),cancel:args=>timed(()=>client.rpc('cancel_machine_slot',args),20000)});return laundryController.render();}if(view==='laundry'&&site==='igk'&&role==='student'&&typeof window.createDomLaundryBooking==='function'){laundryController ||= window.createDomLaundryBooking({$,L,el,btn,put,wall,add,dateFmt,clock,rpc,query,bookingsQuery,drawBookings,ready:()=>ready,account:()=>account,serial:()=>serial,refreshUnread,write:args=>timed(()=>client.rpc('book_machine_slots',args),20000),cancel:args=>timed(()=>client.rpc('cancel_machine_slot',args),20000)});return laundryController.render();}document.body.classList.add('restored-readonly');drawDates();$('date-picker').onchange=e=>changeDate(e.target.value||wall().date);$('prev-week').onclick=()=>changeDate(add(selectedDate,-7)<wall().date?wall().date:add(selectedDate,-7));$('next-week').onclick=()=>changeDate(add(selectedDate,7)>add(wall().date,dateLimit())?add(wall().date,dateLimit()):add(selectedDate,7));$('show-all').onclick=()=>{allExpanded=!allExpanded;period=-1;drawSlots();};$('find-first').onclick=async()=>{const seq=serial;let d=wall().date;for(let i=0;i<=dateLimit();i++,d=add(d,1)){if(seq!==serial||!ready)return;const r=await rpc('machine_availability',{p_activity:mKind(),p_date:d});if(r.error)break;const x=(r.data||[]).filter(y=>y.status==='free').sort((a,b)=>a.slot_minute-b.slot_minute)[0];if(x){selectedMachine=x.machine_number;period=Math.floor(x.slot_minute/360);changeDate(d);return;}}put('status',L('Nije pronađen slobodan termin ili modul nije dostupan.','No available slot found or module unavailable.'));};$('book-tab').onclick=()=>{ $('book-panel').hidden=false;$('list-panel').hidden=true;$('book-tab').setAttribute('aria-selected','true');$('list-tab').setAttribute('aria-selected','false');};$('list-tab').onclick=async()=>{$('book-panel').hidden=true;$('list-panel').hidden=false;$('book-tab').setAttribute('aria-selected','false');$('list-tab').setAttribute('aria-selected','true');const seq=serial,r=await bookingsQuery();if(seq===serial&&ready)drawBookings($('upcoming'),r,mKind());};if($('rules-toggle'))$('rules-toggle').onclick=()=>{const p=$('rules-panel');p.hidden=!p.hidden;$('rules-toggle').setAttribute('aria-expanded',String(!p.hidden));};await loadMachines();}
async function staffMachine(host){if(site==='igk'&&view==='staff-dryers'&&['admin','reception'].includes(role)&&typeof window.createDomDryerStaff==='function'){staffDryerController ||= window.createDomDryerStaff({L,el,btn,panel,wall,add,dateFmt,stamp,clock,rpc,query,role,ready:()=>ready,account:()=>account,serial:()=>serial,write:(name,args)=>timed(()=>client.rpc(name,args),20000)});return staffDryerController.render(host);}if(site==='igk'&&view==='staff-laundry'&&['admin','reception'].includes(role)&&typeof window.createDomLaundryStaff==='function'){staffLaundryController ||= window.createDomLaundryStaff({L,el,btn,panel,wall,add,dateFmt,stamp,clock,rpc,query,role,ready:()=>ready,account:()=>account,serial:()=>serial,write:(name,args)=>timed(()=>client.rpc(name,args),20000)});return staffLaundryController.render(host);}const p=panel(host,L('Dostupnost uređaja','Machine availability'),L('Pregled iz baze; izmjene kvarova još nisu omogućene.','Database view; outage changes not enabled yet.'));const tools=el('div','restored-module-tools'),date=el('input');date.type='date';date.min=wall().date;date.max=add(wall().date,dateLimit());date.value=selectedDate||wall().date;tools.append(date);p.append(tools);const g=el('div','restored-grid');p.append(g);async function load(){selectedDate=date.value;g.replaceChildren(el('p','restored-muted',L('Učitavanje…','Loading…')));const seq=serial,r=await rpc('machine_availability',{p_activity:mKind(),p_date:date.value});if(seq!==serial||!ready)return;g.replaceChildren();if(!textResult(g,r,L('Modul u pripremi.','Module pending.')))return;for(const id of [...new Set(r.data.map(x=>x.machine_number))]){const rows=r.data.filter(x=>x.machine_number===id),a=item(g,`${mName()} ${id}`,`${rows.filter(x=>x.status==='free').length} ${L('slobodnih termina','available slots')}`),detail=el('details');detail.append(el('summary','',L('Termini','Slots')));for(const x of rows)detail.append(el('p','restored-slot-label',`${clock(x.slot_minute)} · ${L(...(states[x.status]||['Nema podataka','Unknown']))}`));a.append(detail);}}date.onchange=load;await load();}
/* V2.1.4 read-only views ported from the original overview / room / dining layouts.
   No demo storage or new database writes. All data is read through the authenticated client. */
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
    for(const x of gym.data){const start=Date.parse(x.starts_at),end=Date.parse(x.ends_at);if(Number.isFinite(start)&&Number.isFinite(end)&&end>start)grouped.push({module:'gym',date:x.booking_date,start:x.slot_minute,end:x.slot_minute+x.duration_minutes,startAt:start,endAt:end,status:x.status});}
    return {blocks:grouped.sort((a,b)=>a.startAt-b.startAt),failed:!!(machine.error||gym.error),machineFailed:!!machine.error};
}
function reservationCard(b,compact,canExport=false){
    const m=meta[b.module],row=compact?link('ov-booking','',`moje-rezervacije.html?datum=${encodeURIComponent(b.date)}&aktivnost=${encodeURIComponent(b.module)}`):el('article','ov-booking');
    row.style.setProperty('--ov-accent',m[5]);
    const ico=art(b.module,'ov-art');ico.style.background=m[4];
    const info=el('div','ov-booking-info');info.append(el('strong','',b.module==='gym'?name(b.module):`${name(b.module)} · ${b.machine}`),el('span','ov-time',`${compact?dateFmt(b.date)+' · ':''}${clock(b.start)}–${clock(b.end)}`));row.append(ico,info);
    if(compact){row.append(el('span','ov-chevron dorm-arrow dorm-arrow-right'));}
    else{const now=Date.now(),finished=b.status==='done'||(!b.status&&b.endAt<=now),active=b.status==='active'||(!b.status&&b.startAt<=now&&!finished),expired=b.status==='booked'&&b.endAt<=now,state=el('span','ov-state',finished?L('Završeno','Completed'):active?L('U tijeku','In progress'):expired?L('Termin istekao','Slot ended'):L('Potvrđeno','Confirmed'));state.dataset.state=finished||expired?'past':active?'active':'future';info.append(state);const actions=el('div','ov-booking-actions');const laundry=site==='igk'&&role==='student'&&b.module==='laundry'&&!finished&&window.DomLaundryCalendar;const dryer=site==='igk'&&role==='student'&&b.module==='dryers'&&!finished&&window.DomDryerCalendar;const exporter=laundry||dryer,exportClass=dryer?'da-dryer-calendar':'da-laundry-calendar';
        actions.append(link('ov-small',exporter?L('Upravljaj terminima','Manage slots'):L('Otvori aktivnost','Open activity'),laundry?'praonica.html?tab=rezervacije':dryer?'susilice.html?tab=rezervacije':m[2]));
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
    if(r.failed)host.append(el('p','ov-warning',L('Dio rezervacija nije moguće učitati iz Supabasea.','Some bookings could not be loaded from Supabase.')));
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
        if(site==='igk'&&window.DomLaundryCalendar){details.append(el('p','da-laundry-calendar-copy',window.DomDryerCalendar?L('Praonica i sušilice: odaberi rezervaciju za izvoz u osobni kalendar (.ics) ili otvori aktivnost za otkazivanje pojedinačnih termina. Uvezeni događaji ne ažuriraju se automatski nakon izmjene rezervacije.','Laundry and dryers: export a booking to your personal calendar (.ics), or open the activity to cancel individual slots. Imported events do not update automatically when bookings change.'):L('Praonica: odaberi rezervaciju za izvoz u osobni kalendar (.ics) ili otvori praonicu za otkazivanje pojedinačnih termina. Uvezeni događaji ne ažuriraju se automatski nakon izmjene rezervacije.','Laundry: export a booking to your personal calendar (.ics), or open laundry to cancel individual slots. Imported events do not update automatically when bookings change.')));}else details.append(el('p','restored-muted',L('Pregled praonice, sušilica i teretane. Izmjena rezervacija još nije povezana.','Laundry, dryer and gym schedule. Booking changes are not connected yet.')));
    };
    let read=0;
    async function updateCalendar(){
        const ticket=++read;
        const result=await readReservationWindow(first,last);
        if(seq!==serial||!ready||request!==calendarRequest||!host.contains(p)||ticket!==read)return;
        const focused=grid.contains(document.activeElement)?document.activeElement.dataset.date:null;
        records=result.blocks;failed=result.failed;machineFailed=result.machineFailed;loading=false;draw();
        if(focused)grid.querySelector('[data-date="'+focused+'"]')?.focus({preventScroll:true});
    }
    gymCalendarUpdate=updateCalendar;draw();await updateCalendar();
}
/* V2.1.6: source-aware live read-only dining view. The service credential stays on the server. */
let selectedDining=null;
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
    const select=code=>{selectedDining=code;draw();};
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
        info.append(el('span','',L('Provjera baze svakih 10 min','Database refresh every 10 min')));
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
    await load();
}
async function roomView(host){
    const seq=serial,safe=()=>seq===serial&&ready&&host.contains(statusPanel);
    const statusPanel=panel(host,L('Trenutna dostupnost','Current availability'));const status=el('div','v-status'),icon=art('playstation','v-status-art'),heading=el('h2','',L('Učitavanje…','Loading…')),state=el('span','da-room-state',L('Provjera statusa','Checking status'));status.append(icon,heading,state);statusPanel.append(status);
    const info=panel(host,site==='trsat'?L('O PlayStation sobi','About the PlayStation room'):L('O Veselici','About Veselica'),L('Prostor za druženje i PlayStation. Podaci o dostupnosti dolaze iz Supabasea.','Social and PlayStation room. Availability is read from Supabase.'));info.append(el('p','restored-muted',L('Ulazak, izlazak i zahtjevi za obavijest još nisu omogućeni u ovoj verziji.','Check-in, check-out and watch requests are not enabled in this version.')));
    const catalog=panel(host,L('Dostupne igre','Game catalogue')),grid=el('div','v-game-grid');catalog.append(grid);
    const history=role==='student'?panel(host,L('Moji posjeti','My visits')):null;
    const pStatus=rpc('room_availability').then(r=>{if(!safe())return;const x=r.data?.[0],s=r.error?errState(r.error):!x||x.status==='disabled'?pending():x.status==='closed'?closed():{text:x.available?L('Slobodno','Available'):L('Zauzeto','Occupied'),state:x.available?'free':'busy'};heading.textContent=s.text;state.dataset.state=s.state;state.textContent=x?.own_visit_active?L('Tvoj posjet je aktivan','Your visit is active'):x?.watching?L('Zahtjev za obavijest evidentiran','Availability watch recorded'):L('Stanje iz baze','Database status');});
    const pCat=query('room_game_catalog','title,genre_hr,genre_en,sort_order',q=>q.eq('activity_code','playstation').order('sort_order').limit(100)).then(r=>{if(!safe())return;if(textResult(grid,r,L('Nema dostupnog kataloga.','No catalogue available.')))for(const x of r.data){const a=el('article','restored-item');a.append(el('strong','',x.title),el('small','',lang()==='en'?x.genre_en:x.genre_hr));grid.append(a);}});
    const pHist=history?query('room_visits','started_at,ended_at',q=>q.eq('student_id',account.id).eq('activity_code','playstation').order('started_at',{ascending:false}).limit(30)).then(r=>{if(!safe())return;if(textResult(history,r,L('Nema evidentiranih posjeta.','No visits recorded.')))for(const x of r.data)item(history,stamp(x.started_at),x.ended_at?L('Završeno · ','Ended · ')+stamp(x.ended_at):L('U tijeku','In progress'));}):Promise.resolve();
    await Promise.all([pStatus,pCat,pHist]);
}

async function modulePage(){const host=$('restored-module');if(!host)return;host.replaceChildren();const seq=serial;const safe=()=>seq===serial&&ready;
if(view.startsWith('staff-'))return staffMachine(host);
if(view==='profile'){const p=panel(host,L('Moj račun','My account'));const dl=el('dl','restored-profile');for(const [t,v] of [[L('Ime i prezime','Name'),account.firstName+' '+account.lastName],['E-mail',user.email],[L('Studentski dom','Residence'),site==='igk'?'IGK':'Trsat'],[L('Uloga','Role'),L('Student','Student')]])dl.append(el('dt','',t),el('dd','',v||'—'));p.append(dl);return;}
if(view==='menza'){return diningView(host);}
if(view==='board'){const p=panel(host,L('Oglasna ploča','Noticeboard')),r=await boardQuery();if(safe()){const g=el('div','restored-list');p.append(g);boardRows(g,r);}return;}
if(view==='bookings'){return calendarView(host);}
if(view==='playstation'){return roomView(host);}
if(view==='gym'&&site==='igk'&&role==='admin'&&typeof window.createDomGymAdmin==='function'){gymAdminController ||= window.createDomGymAdmin({L,el,btn,panel,wall,add,dateFmt,stamp,clock,rpc,query,account:()=>account,serial:()=>serial,ready:()=>ready,write:(name,args)=>timed(()=>client.rpc(name,args),20000)});return gymAdminController.render(host);}
if(view==='gym'&&site==='igk'&&role==='reception'&&typeof window.createDomGymReception==='function'){gymReceptionController ||= window.createDomGymReception({L,el,btn,panel,wall,add,dateFmt,stamp,clock,rpc,query,account:()=>account,serial:()=>serial,ready:()=>ready,write:(name,args)=>timed(()=>client.rpc(name,args),20000)});return gymReceptionController.render(host);}
if(view==='gym'&&site==='igk'&&role==='student'&&typeof window.renderDomGymMembership==='function')return window.renderDomGymMembership(host,{stream:gymStream,L,el,btn,wall,add,dateFmt,clock,stamp,rpc,query,account:()=>account,serial:()=>serial,ready:()=>ready,refreshUnread,write:args=>timed(()=>client.rpc('book_gym_session',args),20000),cancelBooking:args=>timed(()=>client.rpc('cancel_gym_session',args),20000)});
if(view==='gym'){const p=panel(host,name(view),L('Trenutna dostupnost prema evidenciji Supabasea.','Current availability from Supabase records.')),s=await availability(view);if(safe())item(p,s.text,L('Operativne radnje još nisu omogućene.','Operational actions are not enabled yet.'));if(view==='gym'&&safe()){const q=await rpc('gym_availability',{p_date:wall().date});if(!safe())return;const g=el('div','restored-grid');p.append(g);if(textResult(g,q,L('Nema rasporeda.','No schedule.')))for(const x of q.data)item(g,clock(x.slot_minute??0),`${x.free_count??x.free??x.available??'—'} ${L('slobodno','free')}`);}return;}
if(view==='sports'||view==='games'){const p=panel(host,name(view),L('Inventar iz Supabasea · samo pregled.','Supabase inventory · view only.')),r=await rpc('loan_availability',{p_activity:view});if(!safe())return;const g=el('div','restored-grid');p.append(g);if(textResult(g,r,L('Nema dostupnog inventara.','No inventory available.')))for(const x of r.data)item(g,lang()==='en'?(x.name_en||x.name_hr):x.name_hr,x.stock_confirmed&&x.available!=null?L(`${x.available} od ${x.total} dostupno`,`${x.available} of ${x.total} available`):pending().text);return;}
if(view==='issues'){const p=panel(host,L('Prijave problema','Issue reports'),L('Prikaz postojećih prijava; nove prijave i promjene statusa još nisu povezane.','Existing reports; creation and status changes pending.')),r=await query('issue_reports','title,status,created_at',q=>q.order('created_at',{ascending:false}).limit(100));if(safe()&&textResult(p,r,L('Nema prijava.','No reports.')))for(const x of r.data)item(p,x.title,`${x.status} · ${stamp(x.created_at)}`);return;}
if(view==='closures'){const p=panel(host,L('Čišćenje i zatvaranja','Cleaning and closures')),r=await rpc('activity_closure_schedule',{p_from:wall().date,p_through:add(wall().date,7)});if(safe()&&textResult(p,r,L('Nema zakazanih zatvaranja.','No scheduled closures.')))for(const x of r.data)item(p,name(x.activity_code||'—'),`${x.reason||x.reason_hr||''} · ${stamp(x.occurrence_start||x.starts_at)}`);return;}
if(view==='custody'){const p=panel(host,L('Domske iskaznice i razduživanje','Residence cards and returns'),L('Samo pregled.','View only.')),r=await rpc('card_custody_overview');if(safe()&&textResult(p,r,L('Nema otvorenih zaduženja.','No outstanding custody records.')))for(const x of r.data)item(p,[x.first_name,x.last_name].filter(Boolean).join(' ')||x.card_number||L('Zaduženje','Custody record'),stamp(x.opened_at));return;}
if(view==='students'){const p=panel(host,L('Studenti','Students')),r=await query('profiles','first_name,last_name,role,active',q=>q.eq('role','student').order('last_name').limit(100));if(safe()&&textResult(p,r,L('Nema dostupnih studentskih profila.','No student profiles available.')))for(const x of r.data)item(p,x.first_name+' '+x.last_name,x.active?L('Aktivan','Active'):L('Neaktivan','Inactive'));return;}
panel(host,L('U povezivanju','Pending'),L('Izvorni izgled stranice je sačuvan. Poslovni dio još nije povezan sa Supabaseom.','Original page layout is preserved. The business module is not connected yet.'));}
async function render(force=false){if(!ready||(refreshing&&!force))return;const rid=++renderId;refreshing=true;try{if(view==='home')await home();else if(view==='reception')await reception();else if(view==='admin')await admin();else if(view==='laundry'||view==='dryers')await machinePage();else await modulePage();}catch{const h=$('restored-module')||$('rx-error')||$('status');if(h){h.hidden=false;h.append(el('p','restored-muted',L('Dio podataka nije dostupan.','Some data is unavailable.')));}}finally{if(rid===renderId)refreshing=false;}}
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
 if(!ready)retryAccount();
});
window.addEventListener('dorm-language-change',()=>{setTheme();gymStream?.redraw();if(ready)render(view==='menza'||(view==='gym'&&site==='igk'&&role==='student'));});window.addEventListener('hashchange',()=>{if(ready&&view==='admin')render();});window.addEventListener('pagehide',()=>{serial++;hide();});window.addEventListener('pageshow',e=>{if(e.persisted&&client)verify();});document.addEventListener('visibilitychange',()=>{if(document.hidden){serial++;hide();}else if(client)verify();});setInterval(()=>{if(ready&&!document.hidden&&['home','reception'].includes(view)){render();void refreshUnread();}},site==='igk'?55000+Math.floor(Math.random()*13000):60000);if(view==='gym'&&site==='igk'&&role==='student'&&!$('gym-stream')){setInterval(()=>{if(ready&&!document.hidden){if(typeof window.refreshDomGymMembership==='function')void window.refreshDomGymMembership();else render();}},60000);}if(view==='menza'){setInterval(()=>{if(ready&&!document.hidden)render();},600000);setInterval(()=>{if(ready&&!document.hidden&&diningDate!==wall().date)render(true);},15000);}if(init())verify();
})();
