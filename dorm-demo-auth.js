/* V1.42 - local navigation simulation only. Public test accounts, no real authentication. */
(()=>{'use strict';
 const KEY='dom-app-demo-login-v142', PASS='DomDemo42!';
 const roles={student:'mainpage.html',reception:'recepcija.html',admin:'admin.html'};
 const accounts=Object.freeze(['igk','trsat'].flatMap(site=>Object.keys(roles).map(role=>Object.freeze({id:`${role}.${site}`,site,role}))));
 const script=document.currentScript,site=script.dataset.site,role=script.dataset.role;
 const home=a=>new URL((site==='trsat'?'../':'')+(a.site==='trsat'?'trsat/':'')+roles[a.role],location.href).href;
 const loginURL=()=>new URL((site==='trsat'?'../':'')+'index.html',location.href).href;
 function current(){try{return accounts.find(a=>a.id===sessionStorage.getItem(KEY))||null;}catch{return null;}}
 function signOut(){try{sessionStorage.removeItem(KEY);}catch{}}
 function signIn(id,password){const a=accounts.find(a=>a.id===id);if(!a||password!==PASS)return null;try{sessionStorage.setItem(KEY,a.id);return a;}catch{return null;}}
 function check(){if(!role||role==='login')return true;const a=current();if(a&&a.site===site&&a.role===role)return true;document.documentElement.style.visibility='hidden';location.replace(a?home(a):loginURL());return false;}
 window.DORM_DEMO_AUTH=Object.freeze({accounts,current,signIn,signOut,home,loginURL,check});
 if(role==='login'){signOut();window.addEventListener('pageshow',e=>{if(e.persisted)signOut();});}
 else {check();window.addEventListener('pageshow',check);}
})();
