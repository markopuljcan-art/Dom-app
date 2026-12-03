/* V1.13 - active reservation countdown. Works with existing local data. */
(() => {
'use strict';
const tools=window.DORM_TOOLS,I=window.DORM_I18N;
function init(host,cfg,module){
const dry=module==='dryers';
if(!host||!cfg||!tools||!I)return;
const labels={
 title:['Aktivno pranje','Active laundry'],active:['Rezervacija u tijeku','Booking in progress'],remaining:['Preostalo vrijeme rezervacije','Time left in your booking'],ends:['Završava u','Ends at'],open:['Moje rezervacije','My bookings'],demo:['Odbrojavanje prema rezervaciji, ne prema stvarnom ciklusu perilice.','Countdown is based on the booking, not the actual wash cycle.'],machine:['Perilica','Machine']
};
const dryLabels={title:['Aktivno sušenje','Active drying'],machine:['Sušilica','Dryer'],demo:['Odbrojavanje prema rezervaciji, ne prema stvarnom ciklusu sušilice.','Countdown is based on the booking, not the actual dryer cycle.']};
const label=k=>(dry&&dryLabels[k]?dryLabels[k]:labels[k])[I.language()==='en'?1:0];
const icon=dry?"<svg viewBox=\"0 0 64 64\" aria-hidden=\"true\"><rect x=\"12\" y=\"7\" width=\"40\" height=\"50\" rx=\"6\" fill=\"#edffff\" stroke=\"#146486\" stroke-width=\"3\"/><path d=\"M12 20h40\" stroke=\"#146486\" stroke-width=\"3\"/><circle cx=\"20\" cy=\"14\" r=\"2.5\" fill=\"#f0c167\"/><circle cx=\"43\" cy=\"14\" r=\"2.5\" fill=\"#33b4c1\"/><circle cx=\"32\" cy=\"38\" r=\"14\" fill=\"#38b5c3\" stroke=\"#146486\" stroke-width=\"3\"/><path d=\"M25 29q-5 5 0 10t0 9m7-19q-5 5 0 10t0 9m7-19q-5 5 0 10t0 9\" stroke=\"#f4ffff\" stroke-width=\"2.4\" fill=\"none\" stroke-linecap=\"round\"/></svg>":'<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="12" y="7" width="40" height="50" rx="6" fill="#effaff" stroke="#1a619e" stroke-width="3"/><path d="M12 20h40" stroke="#1a619e" stroke-width="3"/><circle cx="20" cy="14" r="2" fill="#188cca"/><circle cx="43" cy="14" r="3" fill="#7ed2eb" stroke="#1a619e" stroke-width="1.5"/><circle cx="32" cy="38" r="14" fill="#258ac9" stroke="#164d86" stroke-width="3"/><path d="M20 39q6-8 12 0t12 0v7q-12 10-24 0Z" fill="#a8ecf5"/><path d="M22 30a12 12 0 0 1 12-4" fill="none" stroke="#fff" stroke-linecap="round" stroke-width="2"/></svg>';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const time=ms=>new Intl.DateTimeFormat(I.locale(),{timeZone:cfg.timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(ms);
const date=ms=>new Intl.DateTimeFormat(I.locale(),{timeZone:cfg.timeZone,day:'numeric',month:'numeric',year:'numeric'}).format(ms);
const fmt=n=>String(n).padStart(2,'0');
const countdown=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return `${fmt(Math.floor(s/3600))}:${fmt(Math.floor(s/60)%60)}:${fmt(s%60)}`;};
let lastRaw,blocks=[],signature='',cards=[];
// Merge adjacent half-hour slots on the same machine, including across midnight.
// A cancelled slot breaks the block. The timer never starts a real machine.
function reload(){
 let raw;try{raw=localStorage.getItem(cfg.storageKey)||'';}catch{raw='';}
 if(raw===lastRaw)return;lastRaw=raw;
 try{
 const data=JSON.parse(raw||'{"records":[]}');
 const slots=data.records.filter(r=>r.kind==='booking'&&r.owner==='demo-student'&&!r.cancelled&&cfg.machines.includes(r.machine)&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&Number.isInteger(r.minute)&&r.minute>=0&&r.minute<1440&&r.minute%cfg.slotMinutes===0).map(r=>({machine:r.machine,start:tools.wallEpoch(r.date,r.minute),end:tools.wallEpoch(r.date,r.minute+cfg.slotMinutes)})).filter(b=>Number.isFinite(b.start)&&Number.isFinite(b.end)&&b.end>b.start).sort((a,b)=>a.machine-b.machine||a.start-b.start);
 blocks=[];for(const slot of slots){const prev=blocks.at(-1);if(prev&&prev.machine===slot.machine&&slot.start<=prev.end){prev.end=Math.max(prev.end,slot.end);}else blocks.push({...slot});}
 }catch{blocks=[];}
}
function render(active){
 host.replaceChildren();cards=[];host.hidden=!active.length;if(!active.length)return;
 const heading=el('h2','dorm-live-title',label('title'));heading.id='dorm-live-title-'+module;host.setAttribute('aria-labelledby',heading.id);host.append(heading);
 const grid=el('div','dorm-live-grid');host.append(grid);
 for(const b of active){
 const card=el('article','dorm-live-card'),top=el('div','dorm-live-top'),art=el('span','dorm-live-art');card.dataset.module=module;art.innerHTML=icon;
 const text=el('div','dorm-live-copy');text.append(el('strong','dorm-live-machine',`${label('machine')} ${b.machine}`),el('span','dorm-live-range',`${date(b.start)} · ${time(b.start)} – ${time(b.end)}${date(b.end)!==date(b.start)?` (${date(b.end)})`:''}`));
 const state=el('span','dorm-live-state');state.append(el('span','dorm-live-dot'),document.createTextNode(label('active')));top.append(art,text,state);card.append(top);
 const details=el('div','dorm-live-details'),copy=el('div','dorm-live-time-copy');copy.append(el('span','dorm-live-caption',label('remaining')));const timer=el('span','dorm-live-countdown');timer.setAttribute('role','timer');timer.setAttribute('aria-live','off');copy.append(timer);
 const end=el('div','dorm-live-end');end.append(el('span','dorm-live-caption',label('ends')),el('strong','',time(b.end)));details.append(copy,end);card.append(details);
 const progress=el('div','dorm-live-progress');progress.setAttribute('role','progressbar');progress.setAttribute('aria-label',label('active'));progress.setAttribute('aria-valuemin','0');progress.setAttribute('aria-valuemax','100');const fill=el('span','dorm-live-fill');progress.append(fill);card.append(progress);
 const footer=el('div','dorm-live-footer'),hint=el('small','',label('demo'));let link;
 if(document.getElementById('list-tab')){link=el('button','dorm-action',label('open'));link.type='button';link.addEventListener('click',()=>{document.getElementById('list-tab').click();document.getElementById('list-panel').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});});}
 else{link=el('a','dorm-action',label('open'));link.href=(dry?'susilice.html':'praonica.html')+'#rezervacije';}
 footer.append(hint,link);card.append(footer);grid.append(card);cards.push({b,timer,progress,fill});
 }
}
function tick(){
 reload();const now=Date.now();const active=blocks.filter(b=>b.start<=now&&now<b.end).sort((a,b)=>a.end-b.end||a.machine-b.machine);
 const next=JSON.stringify([I.language(),active]);if(next!==signature){signature=next;render(active);}
 for(const {b,timer,progress,fill} of cards){const pct=Math.min(100,Math.max(0,(now-b.start)/(b.end-b.start)*100));timer.textContent=countdown(b.end-now);fill.style.width=`${pct}%`;progress.setAttribute('aria-valuenow',String(Math.floor(pct)));}
}
tick();setInterval(()=>{if(!document.hidden)tick();},1000);
window.addEventListener('storage',e=>{if(e.key===cfg.storageKey||e.key===null)tick();});
window.addEventListener('focus',tick);window.addEventListener('pageshow',tick);window.addEventListener('dorm-language-change',tick);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick();});
}
init(document.getElementById('dorm-active-laundry'),window.LAUNDRY_CONFIG,'laundry');
init(document.getElementById('dorm-active-dryers'),window.DRYER_CONFIG,'dryers');
})();
