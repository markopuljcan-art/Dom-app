/* Dormsy IGK • student consent, delivery hints and in-app notices */
(()=>{
 'use strict';
 if(document.body.dataset.role!=='student'||document.body.dataset.site!=='igk')return;
 const root=new URL('./',document.currentScript.src),worker=new URL('dormsy-sw.js',root);
 const L=(a,b)=>window.DORM_I18N?.language()==='en'?b:a;
 const node=(t,c,text)=>{const a=document.createElement(t);a.className=c;if(text)a.textContent=text;return a;};
 const supported=()=>isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
 const lang=()=>window.DORM_I18N?.language()==='en'?'en':'hr';
 const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
 const describe=s=>{const x=s.toJSON();return {endpoint:x.endpoint,p256dh:x.keys?.p256dh,auth:x.keys?.auth,lang:lang()};};
 const current=async()=>{
  const reg=await navigator.serviceWorker.getRegistration(root.href);
  if(!reg||reg.scope!==root.href||reg.active?.scriptURL!==worker.href)return null;
  return {reg,sub:await reg.pushManager.getSubscription()};
 };
 async function registration(){
  const old=await navigator.serviceWorker.getRegistration(root.href);
  if(old?.scope===root.href&&old.active&&old.active.scriptURL!==worker.href)throw Error('OTHER_SW');
  await navigator.serviceWorker.register(worker.href,{scope:root.href,updateViaCache:'none'});
  const reg=await Promise.race([navigator.serviceWorker.ready,new Promise((_,no)=>setTimeout(()=>no(Error('WORKER')),14000))]);
  if(reg.scope!==root.href||reg.active?.scriptURL!==worker.href)throw Error('WORKER');
  return reg;
 }
 let last=null,timer;
 function clear(){last=null;clearTimeout(timer);document.getElementById('ds-alert')?.remove();}
 function observe(items){
  if(!Array.isArray(items))return;
  const prev=last;
  if(!prev)last={ids:new Set(),floor:0};
  const fresh=items.filter(x=>!last.ids.has(x.id)&&Date.parse(x.created_at)>=last.floor&&
    (x.event_type==='announcement'&&x.event_key==='announcement:'+x.source_id||
     x.event_type==='updated'&&x.event_key==='rent107:'+x.source_id));
  items.forEach(x=>{last.ids.add(x.id);last.floor=Math.max(last.floor,Date.parse(x.created_at)||0);});
  if(last.ids.size>128)last.ids=new Set(Array.from(last.ids).slice(-64));
  if(!prev||document.hidden||!fresh.length||document.querySelector('dialog[open]'))return;
  const x=fresh[0],board=x.event_type==='announcement';
  const page=board?'obavijesti-doma.html#objava-':'profil.html#racuni-';
  const alert=node('aside','ds-alert');alert.id='ds-alert';alert.setAttribute('role','status');
  const a=node('a','');a.href=page+encodeURIComponent(x.source_id);
  a.append(node('b','',board?L('Nova objava','New post'):L('Novi račun za smještaj','New housing invoice')),
   node('span','',fresh.length>1?L('Sve nove poruke su na zvoncu.','See all new messages under the bell.'):board?L('Otvori oglasnu ploču','Open the noticeboard'):L('Pogledaj račun na profilu','View in your profile')));
  const close=node('button','', '×');close.type='button';close.setAttribute('aria-label',L('Zatvori','Close'));close.onclick=()=>alert.remove();
  alert.append(a,close);document.getElementById('ds-alert')?.remove();
  document.getElementById('restored-app').append(alert);
  clearTimeout(timer);timer=setTimeout(()=>{if(!alert.matches(':focus-within,:hover'))alert.remove()},8500);
  a.addEventListener('click',e=>{
   if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
   alert.remove();
   if(a.pathname!==location.pathname)return;
   e.preventDefault();history.replaceState(null,'',a.href);
   if(board)location.reload();
   else document.getElementById('racuni')?.dispatchEvent(new Event('rent-focus'));
  });
 }
 // Restore only an existing, opted-in device owned by the verified student.
 // Never prompt, subscribe, or reconnect a device that was switched off.
 const resumeFlag='dormsy.igk.push.checked';
 let restoring;
 async function reconnect(sub, api, valid, status, publicKey){
  if(!status?.mine || status.enabled || Notification.permission!=='granted' || !valid())return status;
  const key=publicKey || (await api('config'))?.publicKey;
  if(!key || !valid())return status;
  const old=sub.options?.applicationServerKey;
  if(old){
   const wanted=decode(key), previous=new Uint8Array(old);
   if(wanted.length!==previous.length || !wanted.every((v,i)=>previous[i]===v))return status;
  }
  return api('on',{...describe(sub),key});
 }
 async function resume(rpc,valid){
  if(restoring)return;
  try{
   if(!supported() || Notification.permission!=='granted' || sessionStorage.getItem(resumeFlag))return;
   restoring=(async()=>{
    const sub=(await current())?.sub;
    if(!sub || !valid())return;
    const api=async(action,device={})=>{
     if(!valid())throw Error('SESSION');
     const r=await rpc('igk_push_device',{p_action:action,p_device:device});
     if(!valid() || r.error || !r.data)throw Error('PUSH');
     return r.data;
    };
    const status=await api('status',{endpoint:sub.endpoint});
    const result=await reconnect(sub,api,valid,status);
    if(valid() && result?.enabled)sessionStorage.setItem(resumeFlag,'1');
   })();
   await restoring;
  }catch{ /* The profile can retry without blocking the dashboard. */ }
  finally{restoring=null;}
 }
 function mount(box,rpc,valid){
  const area=node('section','ds-push');area.id='ds-push';
  const head=node('strong','',L('Obavijesti na uređaju','Device notifications'));
  const detail=node('p','',L('Primaj poruke o novim računima i objavama čak i kad je Dormsy zatvoren. Uključi ih samo na osobnom uređaju.','Get new invoice and post alerts even with Dormsy closed. Only enable them on a personal device.'));
  const state=node('p','ds-status');state.setAttribute('role','status');
  const buttons=node('div','ds-buttons');
  area.append(head,detail,state,buttons);box.append(area);
  const open=()=>area.isConnected&&valid();
  const api=async(action,device={})=>{
   if(!open())throw Error('SESSION');
   const r=await rpc('igk_push_device',{p_action:action,p_device:device});
   if(!open()||r.error||!r.data)throw Error(r.error?.message||'PUSH');
   return r.data;
  };
  let busy=false,loaded=false;
  const button=(label,fn,primary=false)=>{
   const b=node('button','st-btn'+(primary?' st-primary':''),label);b.type='button';
   b.onclick=async()=>{
    if(!open()||busy)return;
    busy=true;for(const btn of buttons.children)btn.disabled=true;
    try{await fn();}catch(e){if(open())failure(e);}
    finally{busy=false;for(const btn of buttons.children)btn.disabled=false;}
   };buttons.append(b);
  };
  function failure(e){
   if(e.message==='TEST_WAIT')state.textContent=L('Pričekaj minutu između probnih poruka.','Wait one minute between tests.');
   else if(e.message==='DEVICE_LIMIT')state.textContent=L('Dosegnut je broj uređaja. Isključi neki od starih uređaja.','Device limit reached. Disable an older device first.');
   else if(e.message==='DEVICE_BUSY')state.textContent=L('Ovaj uređaj koristi drugi profil. Isključi obavijesti na tom profilu.','This device is linked to another profile. Disable notifications on that profile first.');
   else if(window.Notification?.permission==='denied')denied();
   else state.textContent=L('Ne mogu potvrditi stanje obavijesti. Provjeri vezu i pokušaj ponovno.','Unable to confirm notification status. Check your connection and retry.');
   if(!buttons.childElementCount)button(L('Provjeri ponovno','Check again'),()=>read());
  }
  function denied(){state.textContent=L('Obavijesti su blokirane. Dopusti ih u postavkama uređaja pa ponovno otvori profil.','Notifications are blocked. Allow them in device settings and reopen your profile.');}
  async function enable(pub){
   // Permission is requested synchronously from the student's button, including on iOS.
   const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
   if(permission!=='granted'){if(permission==='denied')denied();else state.textContent=L('Obavijesti nisu uključene.','Notifications remain off.');return;}
   if(!open())return;
   state.textContent=L('Povezivanje uređaja…','Connecting device…');
   const reg=await registration();let sub=await reg.pushManager.getSubscription();
   const key=decode(pub);
   if(sub?.options?.applicationServerKey){
    const old=new Uint8Array(sub.options.applicationServerKey);
    if(old.length!==key.length||!old.every((x,i)=>x===key[i])){await sub.unsubscribe();sub=null;}
   }
   if(!open())return;
   if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
   const config=await api('on',{...describe(sub),key:pub});if(!config.enabled)throw Error('PUSH');
   await read();
  }
  async function read(){
   if(!open())return;
   buttons.replaceChildren();state.textContent=L('Provjeravam uređaj…','Checking device…');
   const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
   if(ios&&!navigator.standalone&&!matchMedia('(display-mode: standalone)').matches){
    state.textContent=L('U Safariju odaberi Dijeli → Dodaj na početni zaslon. Otvori Dormsy preko te ikone i vrati se ovdje.','In Safari choose Share → Add to Home Screen. Open Dormsy from that icon and return here.');return;
   }
   if(!supported()){state.textContent=L('Ovaj preglednik ne podržava push. Poruke su dostupne na zvoncu.','Push is not supported here. Use the bell to check your messages.');return;}
   const {publicKey}=await api('config'),sub=(await current())?.sub;
   let status=sub&&publicKey?await api('status',{endpoint:sub.endpoint}):null;
   if(status?.mine && !status.enabled && window.DormsyStudentSession?.active()){
    status=await reconnect(sub,api,open,status,publicKey);
   }
   if(!open())return;
   if(status?.enabled&&Notification.permission==='granted'){
    state.textContent=L('Uključeno na ovom uređaju. Objave prate postavku „Nove objave doma”.','Enabled here. Posts follow your “New residence announcements” setting.');
    button(L('Pošalji probnu poruku','Send test notification'),async()=>{
     await api('test',{endpoint:sub.endpoint});
     state.textContent=L('Probna poruka čeka slanje. Provjeri obavijesti uređaja.','Test queued. Check your device notifications.');
    },true);
   }else if(!publicKey){
    state.textContent=L('Poslužitelj još priprema obavijesti.','The notification service is not ready yet.');
    button(L('Provjeri ponovno','Check again'),()=>read());
   }else if(Notification.permission==='denied')denied();
   else{
    state.textContent=L('Isključeno na ovom uređaju. Zvonce ostaje dostupno.','Off on this device. The inbox remains available.');
    button(L('Uključi na ovom uređaju','Enable on this device'),()=>enable(publicKey),true);
   }
   if(sub)button(status?.mine?L('Isključi na uređaju','Turn off here'):L('Odspoji uređaj','Disconnect this device'),async()=>{
    if(!status?.mine&&!confirm(L('Odspojiti prethodnu pretplatu ovog preglednika?','Remove the previous subscription on this browser?')))return;
    if(status?.mine)await api('off',{endpoint:sub.endpoint});
    await sub.unsubscribe();await read();
   });
  }
  box.addEventListener('toggle',()=>{if(box.open&&open()&&!loaded){loaded=true;read().catch(failure);}});
 }
 async function logout(rpc){
  try{sessionStorage.removeItem(resumeFlag);}catch{}
  if(!supported())return;
  try{
   const info=await current();if(!info)return;
   const {sub,reg}=info;
   if(sub){
    const r=await rpc('igk_push_device',{p_action:'status',p_device:{endpoint:sub.endpoint}});
    if(r?.data?.mine){await Promise.allSettled([sub.unsubscribe(),rpc('igk_push_device',{p_action:'off',p_device:{endpoint:sub.endpoint}})]);}
   }
   for(const n of await reg.getNotifications())n.close();
  }catch{}
 }
 window.DormsyAlerts=Object.freeze({mount,observe,clear,logout,resume});
})();
