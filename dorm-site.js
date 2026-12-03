/* One shared frontend, separate local demo stores per residence. IGK keeps its existing keys. */
(()=>{'use strict';
const registry=window.DORM_RESIDENCES;
const id=registry.id,trsat=id==='trsat';
function key(k){return id!=='igk'&&k!=='dom-app-language'?id+':'+k:k;}
const lang=()=>window.DORM_I18N?.language()||'hr';
function copy(text,language=lang()){
 if(!trsat||typeof text!=='string')return text;
 const en=language==='en';
 return text.replace(/\bIGK\b/g,'Trsat').replace(/\bVeselic(?:a|e|i|u|om)\b/g,x=>en?'PlayStation room':({'Veselica':'PlayStation soba','Veselice':'PlayStation sobe','Veselici':'PlayStation sobi','Veselicu':'PlayStation sobu','Veselicom':'PlayStation sobom'}[x]||'PlayStation soba'));
}
window.DORM_SITE={id,trsat,key,copy,home:registry.current.name,profile:registry.current,mode:registry.mode,allows:registry.allows};
document.documentElement.dataset.residence=id;
})();
