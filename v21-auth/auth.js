/* V2.1.1 authenticated application shell; never reads demo data. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const mode = document.body.dataset.mode;
  const appRoot = new URL('../',document.currentScript.src);
  const protectedPage = mode !== 'login';
  const roles = ['student', 'reception', 'admin'];
  const sites = ['igk', 'trsat'];
  const storageKey = 'dom-app-v21-auth-session';
  let client, account, user, busy = false, generation = 0;
  let lang = 'hr', theme = 'light', errorKey = '', statusKey = '';
  const messages = {
    config: ['Postavi URL projekta i javni ključ u config.js.','Set the project URL and public key in config.js.'],
    sdk: ['Biblioteka za prijavu nije dostupna. Provjeri internetsku vezu.','The authentication library is unavailable. Check your internet connection.'],
    storage: ['Sesijska pohrana nije dostupna.','Session storage is unavailable.'],
    checking: ['Provjera računa…','Checking account…'],
    signing: ['Prijava u tijeku…','Signing in…'],
    invalid: ['Prijava nije uspjela. Provjeri e-mail i lozinku.','Sign-in failed. Check your email and password.'],
    offline: ['Nema internetske veze. Provjeri Wi-Fi ili mobilne podatke.','No internet connection. Check your Wi-Fi or mobile data.'],
    network: ['Usluga prijave trenutačno nije dostupna. Pokušaj ponovno.','Sign-in is temporarily unavailable. Try again.'],
    denied: ['Račun nema aktivan podržani profil. Obrati se administratoru.','Your account does not have an active supported profile. Contact an administrator.'],
    expired: ['Sesija je istekla. Prijavi se ponovno.','Your session expired. Please sign in again.'],
    logout: ['Odjava u tijeku…','Signing out…'],
    logoutError: ['Odjava nije potvrđena na serveru. Lokalna sesija je uklonjena.','Server sign-out was not confirmed. The local session was removed.']
  };
  const roleNames = {student:['Student','Student'],reception:['Recepcija','Reception'],admin:['Administrator','Administrator']};
  const tr = pair => pair[lang === 'en' ? 1 : 0];
  const read = (key, fallback) => {try{return localStorage.getItem(key) || fallback;}catch{return fallback;}};
  const save = (key,value) => {try{localStorage.setItem(key,value);}catch{}};
  lang = read('dom-app-language','hr') === 'en' ? 'en':'hr';
  theme = read('dom-app-login-theme','light') === 'dark' ? 'dark':'light';
  function render() {
    document.documentElement.lang = lang;
    document.documentElement.dataset.theme = theme;
    document.title = 'Dormsy | ' + (mode==='login' ? tr(['Prijava','Sign in']) : tr(['Moj račun','My account']));
    for(const el of document.querySelectorAll('[data-hr][data-en]')) el.textContent = el.dataset[lang];
    for(const el of document.querySelectorAll('[data-lang]')) el.setAttribute('aria-pressed',String(el.dataset.lang===lang));
    $('theme').innerHTML = theme === 'dark' ? '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>' : '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M20.9 13.35A9 9 0 0 1 10.65 3.1a9 9 0 1 0 10.25 10.25Z"/></svg>';
    $('theme').setAttribute('aria-label',tr(theme==='dark'?['Svijetla tema','Light mode']:['Tamna tema','Dark mode']));
    $('theme').title=$('theme').getAttribute('aria-label');
    if($('show-password')) $('show-password').textContent = $('password').type==='text' ? tr(['Sakrij','Hide']):tr(['Prikaži','Show']);
    $('error').textContent = errorKey ? tr(messages[errorKey]) : '';
    $('status').textContent = statusKey ? tr(messages[statusKey]) : '';
    if(account && user && mode==='account') {
      $('account-title').textContent=tr(['Moj račun','My account']);
      for(const node of document.querySelectorAll('[data-person-name]'))node.textContent=account.firstName||'';
      $('person').textContent=[account.firstName,account.lastName].filter(Boolean).join(' ');
      $('account-email').textContent=user.email || '—';
      $('site').textContent=account.residenceId==='igk'?'IGK':'Trsat';
      $('role').textContent=tr(roleNames[account.role]);
    }
  }
  function notify(e='',s=''){
    errorKey=e;statusKey=s;render();
    if(e==='network'||e==='sdk')void window.DormsyConnection?.checkFailure();
  }
  function offline(){
    if(!window.DormsyConnection?.offline && navigator.onLine!==false)return false;
    notify('offline');
    void window.DormsyConnection?.checkFailure();
    return true;
  }
  function setBusy(v){busy=v;if($('remember-student'))$('remember-student').disabled=v;if($('submit'))$('submit').disabled=v||!client;if($('logout'))$('logout').disabled=v||!client;}
  function hideAccount(){account=null;user=null;if($('account-content')){$('account-content').hidden=true;for(const id of ['person','account-email','site','role'])$(id).textContent='';for(const node of document.querySelectorAll('[data-person-name]'))node.textContent='';}if($('auth-gate'))$('auth-gate').hidden=false;}
  function destination(a){const page={student:'mainpage.html',reception:'recepcija.html',admin:'admin.html'}[a.role];return new URL((a.residenceId==='trsat'?'trsat/':'')+page,appRoot).href;}
  function safeAccount(a,u){return a && a.status==='ok' && a.id===u.id && sites.includes(a.residenceId) && roles.includes(a.role);}
  function redirectLogin(reason='') {hideAccount();const url=new URL('index.html',appRoot);if(reason)url.searchParams.set('reason',reason);location.replace(url.href);}
  function clearLocal(){try{sessionStorage.removeItem(storageKey);}catch{}}
  function validKey(k) {
    if(typeof k!=='string')return false;
    if(/^sb_publishable_[A-Za-z0-9_-]+$/.test(k))return !k.includes('REPLACE_ME');
    try{const a=k.split('.'); if(a.length!==3)return false;const p=a[1].replace(/-/g,'+').replace(/_/g,'/');return JSON.parse(atob(p.padEnd(Math.ceil(p.length/4)*4,'='))).role==='anon';}catch{return false;}
  }
  function setup() {
    const cfg=window.DOM_AUTH_CONFIG;
    let url;
    try {url=new URL(cfg?.url);if(url.protocol!=='https:'||!url.hostname.endsWith('.supabase.co')||url.hostname.includes('your-project')||url.username||url.password||url.pathname!=='/'||url.search||url.hash||!validKey(cfg.key))throw Error();}catch{notify('config');return false;}
    if(!window.DormsySecurity||!window.supabase?.createClient){notify('sdk');return false;}
    try{sessionStorage.setItem(storageKey+'-check','1');sessionStorage.removeItem(storageKey+'-check');}catch{notify('storage');return false;}
    if(!window.DormsySecurity)throw Error('SECURITY_INIT');client=window.supabase.createClient(url.origin,cfg.key,{auth:{storage:sessionStorage,storageKey,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
    // Do not call async SDK methods inside the auth-state callback.
    window.DormsySecurity.attach(client);client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'&&mode==='account'&&!busy){generation++;redirectLogin('expired');}});
    return true;
  }
  async function endSession(){try{const {error}=await client.auth.signOut({scope:'local'});return !error;}catch{return false;}finally{clearLocal();}}
  async function check({login=false,submitted=false}={}) {
    const id=++generation;
    hideAccount();
    if(offline()){setBusy(false);if($('retry'))$('retry').hidden=false;return;}
    setBusy(true);notify('','checking');if($('retry'))$('retry').hidden=true;
    try{
      const sessionResult=await client.auth.getSession();
      if(id!==generation)return;
      if(sessionResult.error)throw sessionResult.error;
      if(!sessionResult.data.session){if(login){notify();return;}redirectLogin('expired');return;}
      const {data:ud,error:ue}=await client.auth.getUser();
      if(id!==generation)return;
      if(ue||!ud?.user){if(ue && (!ue.status||ue.status===429||ue.status>=500))throw ue;await endSession();if(login)notify('expired');else redirectLogin('expired');return;}
      const {data:a,error:ae}=await client.rpc('get_my_account');
      if(id!==generation)return;
      if(ae)throw ae;
      if(!safeAccount(a,ud.user)){await endSession();if(login)notify('denied');else redirectLogin('denied');return;}
      if(submitted && mode==='login' && a.role==='student'){
        window.DormsyStudentSession?.remember(a,$('remember-student')?.checked===true);
      }
      if(login || document.body.dataset.site!==a.residenceId || document.body.dataset.role!==a.role){location.replace(destination(a));return;}
      account=a;user=ud.user;notify();$('account-content').hidden=false;if($('auth-gate'))$('auth-gate').hidden=true;
    }catch{if(id===generation){hideAccount();notify('network');if($('retry'))$('retry').hidden=false;}}
    finally{if(id===generation)setBusy(false);}
  }
  for(const el of document.querySelectorAll('[data-lang]'))el.addEventListener('click',()=>{lang=el.dataset.lang;save('dom-app-language',lang);render();});
  $('theme').addEventListener('click',()=>{theme=theme==='dark'?'light':'dark';save('dom-app-login-theme',theme);render();});
  if (mode==='login' && window.DormsyStudentSession?.resume()) return;
  render();if(!setup())return;
  window.addEventListener('dormsy:offline',()=>{
    if(protectedPage && !account){generation++;hideAccount();setBusy(false);notify('offline');}
  });
  window.addEventListener('dormsy:reconnected',()=>{
    if(busy || document.hidden)return;
    if(protectedPage && !account)void check();
    else if(!protectedPage && ['network','offline'].includes(errorKey))void check({login:true});
  });
  if(mode==='login'){
    const reason=new URLSearchParams(location.search).get('reason');
    $('show-password').addEventListener('click',()=>{const p=$('password');p.type=p.type==='password'?'text':'password';$('show-password').setAttribute('aria-pressed',String(p.type==='text'));render();});
    $('login-form').addEventListener('submit',async e=>{
      e.preventDefault();if(busy||offline())return;setBusy(true);notify('','signing');
      const password=$('password').value;$('password').value='';$('password').type='password';$('show-password').setAttribute('aria-pressed','false');
      try{const {error}=await client.auth.signInWithPassword({email:$('email').value.trim(),password});if(error){notify(!error.status||error.status>=500?'network':'invalid');return;}window.DormsySecurity.reset();await check({login:true,submitted:true});}
      catch{notify('network');}finally{setBusy(false);}
    });
    if(['denied','expired','logoutError'].includes(reason)){notify(reason);setBusy(false);}else check({login:true});
  }else{
    $('logout')?.addEventListener('click',async()=>{if(busy)return;generation++;hideAccount();setBusy(true);notify('','logout');const ok=await endSession();redirectLogin(ok?'':'logoutError');});
    $('retry').addEventListener('click',()=>{if(!busy)check();});
    // Clear displayed account information before leaving or when the tab is hidden;
    // revalidate server-side before revealing it again on return.
    window.addEventListener('pagehide',hideAccount);
    window.addEventListener('pageshow',e=>{if(e.persisted&&!busy)check();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden){generation++;hideAccount();setBusy(false);}else check();});
    check();
  }
})();
