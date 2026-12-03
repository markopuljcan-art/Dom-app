/* Shared demo settings; no authentication or personal data required. */
(()=>{'use strict';
const KEY=window.DORM_SITE.key('dom-app-preferences-v1'), defaults={theme:'light',confirmed:true,cancelled:true,start:true,end:true,announcement:true,waitlist:true,membership:true,startMinutes:15,endMinutes:10,alias:'',pavilion:'',room:''};
function read(){let v={};try{v=JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch{}const s={...defaults};for(const k of ['confirmed','cancelled','start','end','announcement','waitlist','membership'])if(typeof v[k]==='boolean')s[k]=v[k];if(['light','dark','auto'].includes(v.theme))s.theme=v.theme;if([5,10,15,30].includes(v.startMinutes))s.startMinutes=v.startMinutes;if([5,10,15].includes(v.endMinutes))s.endMinutes=v.endMinutes;for(const k of ['alias','pavilion','room'])if(typeof v[k]==='string')s[k]=v[k].slice(0,40);return s;}
const media=matchMedia('(prefers-color-scheme: dark)');function apply(){const s=read(),dark=s.theme==='dark'||(s.theme==='auto'&&media.matches);document.documentElement.dataset.theme=dark?'dark':'light';document.documentElement.style.colorScheme=dark?'dark':'light';}
function change(patch){localStorage.setItem(KEY,JSON.stringify({...read(),...patch}));apply();window.dispatchEvent(new Event('dorm-settings-change'));}
window.DORM_SETTINGS={key:KEY,read,change,allows:type=>read()[type]!==false};apply();media.addEventListener('change',apply);window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null){apply();window.dispatchEvent(new Event('dorm-settings-change'));}});
})();
