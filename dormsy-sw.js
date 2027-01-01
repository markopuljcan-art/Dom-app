/* Dormsy • only push. No fetch handler and no caching of profiles, documents or sessions. */
'use strict';
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
const messages={
 rent:['Novi račun za smještaj čeka te na profilu.','A new housing invoice is available in your profile.'],
 board:['Nova objava na oglasnoj ploči.','There is a new post on the noticeboard.'],
 test:['Probna poruka je stigla. Obavijesti su uključene.','Test received. Notifications are on.']
};
const destinations={rent:'profil.html#racuni',board:'obavijesti-doma.html',test:'profil.html#obavijesti'};
self.addEventListener('push',event=>{
 let msg;
 try{msg=event.data.json();}catch{return;}
 if(msg?.v!==1||!Object.hasOwn(messages,msg.type)||!/^[a-f0-9]{32}$/.test(msg.tag))return;
 event.waitUntil(self.registration.showNotification('Dormsy',{
    body:messages[msg.type][msg.lang==='en'?1:0],
    icon:new URL('dormsy-192.png',self.registration.scope).href,
    tag:'dormsy-'+msg.tag, data:{type:msg.type}
 }));
});
self.addEventListener('notificationclick',event=>{
 const type=event.notification.data?.type;event.notification.close();
 if(!Object.hasOwn(destinations,type))return;
 const url=new URL(destinations[type],self.registration.scope);
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  // Reuse a signed-in student tab. Never take over a staff form.
  for(const win of windows){
   const u=new URL(win.url);
   if(u.origin!==url.origin||!u.href.startsWith(self.registration.scope))continue;
   if(!/^(?:mainpage|profil|obavijesti-doma)\.html$/.test(u.pathname.split('/').pop()))continue;
   try{await win.focus();await win.navigate(url.href);return;}catch{}
  }
  await self.clients.openWindow(url.href);
 })());
});
