/* V1.39.1 - Shared, read-only view of the existing manual card ledger. */
(()=>{'use strict';
const list=document.getElementById('list-panel'),site=window.DORM_RESIDENCES,I=window.DORM_I18N,S=window.DORM_SETTINGS,R=window.DORM_RECORDS;
if(!list||document.body.dataset.role!=='student'||!site||!I||!S||!R)return;
const dryer=document.body.dataset.module==='dryers',module=dryer?'dryers':'laundry';
// Never infer card/payment rules for another residence.
if(!site.allows('saldo')||!site.allows(module))return;
const L=(hr,en)=>I.language()==='en'?en:hr;
const el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=text;return a;};
function roomNumber(prefs){
 const p=String(prefs.pavilion||'').trim(),r=String(prefs.room||'').trim();
 const full=r.match(/^(\d{1,3})\s*-\s*(\d{1,3})$/);
 if(full)return full[1].padStart(3,'0')+'-'+full[2].padStart(3,'0');
 if(/^\d{1,3}$/.test(p)&&/^\d{1,3}$/.test(r))return p.padStart(3,'0')+'-'+r.padStart(3,'0');
 return null;
}
const panel=el('section','dmw-panel');panel.dataset.module=module;panel.setAttribute('aria-labelledby','dmw-heading');panel.hidden=true;
const visual=el('div','dmw-visual');const card=el('div','dmw-card');
// Decorative vector is embedded so there is no remote image or real NFC identifier.
const machine=el('span','dmw-art');machine.innerHTML=dryer?'<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="22" height="26" rx="3"/><path d="M5 10h22M9 6.5h2m4 0h1"/><circle cx="16" cy="19" r="7"/><path d="M12 17c3-4 5 4 8 0m-8 4c3-4 5 4 8 0"/></svg>':'<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="22" height="26" rx="3"/><path d="M5 10h22M9 6.5h2m4 0h1"/><circle cx="16" cy="19" r="7"/><path d="M9.6 20q3-3 6.4 0t6.4 0"/></svg>';
const top=el('div','dmw-card-top'),brand=el('div','dmw-brand'),sub=el('span','dmw-card-sub');brand.append(el('strong','','Dom App'),sub);top.append(machine,brand);
const roomLabel=el('span','dmw-room-label'),room=el('strong','dmw-room-number'),roomBox=el('div','dmw-room');roomBox.append(roomLabel,room);card.append(top,roomBox);visual.append(card);
const details=el('div','dmw-details'),heading=el('h2','dmw-heading');heading.id='dmw-heading';const balance=el('strong','dmw-balance'),note=el('p','dmw-note'),link=el('a','dmw-link'),profile=el('a','dmw-profile');balance.setAttribute('aria-live','polite');link.href='saldo.html';profile.href='profil.html';details.append(heading,balance,note,link,profile);panel.append(visual,details);list.before(panel);
function render(){
 panel.hidden=list.hidden;
 const n=roomNumber(S.read());roomLabel.textContent=L('Broj sobe','Room number');room.textContent=n||'xxx-xxx';
 sub.textContent=dryer?L('Kartica za sušilice','Dryer card'):L('Kartica za praonicu','Laundry card');heading.textContent=L('Saldo kartice','Card balance');
 let state=null,failed=false;try{state=R.ledger();}catch{failed=true;}
 const amount=state?.balance;
 balance.textContent=amount!=null?new Intl.NumberFormat(I.locale(),{style:'currency',currency:'EUR'}).format(amount/100):'—';
 note.textContent=failed?L('Saldo nije dostupan.','Balance unavailable.'):amount==null?L('Saldo još nije unesen.','No balance recorded yet.'):L('Ručno evidentirani saldo · bez automatske naplate.','Manually recorded balance · no automatic charges.');
 link.textContent=amount==null?L('Unesi saldo','Set balance'):L('Uredi saldo','Edit balance');
 profile.textContent=L('Unesi broj sobe u profilu','Set room number in profile');profile.hidden=!!n;
}
new MutationObserver(render).observe(list,{attributes:true,attributeFilter:['hidden']});
for(const event of ['dorm-language-change','dorm-settings-change','dorm-ledger-change','storage','focus','pageshow'])window.addEventListener(event,render);
render();
})();
