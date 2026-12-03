/* V1.38.2 - student workout timer based on reception check-in and booked end.
   No storage writes, background notification or automatic checkout. */
(()=>{'use strict';
const host=document.getElementById('dorm-active-gym'),G=window.DORM_GYM,I=window.DORM_I18N;
if(!host||!G||!I||document.body.dataset.role!=='student')return;
const L=(hr,en)=>I.language()==='en'?en:hr;
const el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=text;return a;};
const duration=ms=>{const s=Math.max(0,Math.floor(ms/1000));return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');};
const time=ms=>new Intl.DateTimeFormat(I.locale(),{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Europe/Zagreb'}).format(ms);
const home=host.dataset.location==='home';
let signature=null,refs=null;
function make(b,end){
 host.replaceChildren();host.hidden=!b;refs=null;if(!b)return;
 const heading=el('h2','gt-heading',L('Aktivni trening','Active workout'));heading.id='gt-title';host.setAttribute('aria-labelledby',heading.id);
 const card=el('article','gt-card'),top=el('div','gt-top'),art=el('span','gt-art');art.setAttribute('aria-hidden','true');art.innerHTML='<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 12h12M3 9v6m3-8v10m12-10v10m3-8v6"/></svg>';
 const title=el('div','gt-copy');title.append(el('strong','',L('Teretana','Gym')),el('small','',L('Ulazak: ','Check-in: ')+time(b.startedAt)+' · '+L('Završetak: ','Ends: ')+time(end)));
 const status=el('span','gt-state');status.setAttribute('role','status');top.append(art,title,status);card.append(top);
 const times=el('div','gt-times'),a=el('div','gt-metric'),z=el('div','gt-metric');const remainingLabel=el('span','gt-label'),remaining=el('strong','gt-count'),elapsed=el('strong','gt-elapsed');for(const timer of [remaining,elapsed]){timer.setAttribute('role','timer');timer.setAttribute('aria-live','off');}a.append(remainingLabel,remaining);z.append(el('span','gt-label',L('Proteklo vrijeme','Elapsed time')),elapsed);times.append(a,z);card.append(times);
 const progress=el('div','gt-progress'),fill=el('span','gt-fill');progress.setAttribute('role','progressbar');progress.setAttribute('aria-label',L('Napredak treninga','Workout progress'));progress.setAttribute('aria-valuemin','0');progress.setAttribute('aria-valuemax','100');progress.append(fill);card.append(progress);
 const note=el('p','gt-note');card.append(note);
 if(home){const link=el('a','gt-link',L('Otvori teretanu','Open gym'));link.href='teretana.html';card.append(link);}
 host.append(heading,card);refs={card,status,remainingLabel,remaining,elapsed,progress,fill,note};
}
function refresh(){
 let b=null,end=null;try{if(G.enabled()){const s=G.snapshot();if(s.ok){b=s.active.find(x=>x.owner===G.me&&Number.isFinite(x.startedAt))||null;if(b){end=G.end(b);if(!Number.isFinite(end))b=null;}}}}catch{b=null;}
 const next=JSON.stringify([I.language(),b?.id,b?.startedAt,b?.duration,end]);if(next!==signature){signature=next;make(b,end);}if(!b||!refs)return;
 const now=Date.now(),diff=end-now,late=diff<0,finished=diff<=0;
 const pct=Math.min(100,Math.max(0,(now-b.startedAt)/Math.max(1,end-b.startedAt)*100));
 const {card,status,remainingLabel,remaining,elapsed,progress,fill,note}=refs;card.dataset.late=String(finished);
 const set=(n,t)=>{if(n.textContent!==t)n.textContent=t;};
 set(status,late?L('Prekoračenje','Overtime'):finished?L('Vrijeme je isteklo','Time is up'):L('U tijeku','In progress'));
 set(remainingLabel,late?L('Prekoračeno vrijeme','Overtime'):L('Preostalo vrijeme','Time remaining'));
 set(remaining,(late?'+':'')+duration(Math.abs(diff)+(late?0:999)));set(elapsed,duration(now-b.startedAt));
 fill.style.width=pct+'%';progress.setAttribute('aria-valuenow',String(Math.floor(pct)));
 set(note,finished?L('Trening je istekao. Javi se recepciji radi evidentiranja izlaska i povrata iskaznice.','Workout time is up. Please check out at reception and collect your card.'):L('Vrijeme se računa od stvarnog ulaska. Trening završava u rezervirano vrijeme; izlazak evidentira recepcija.','Elapsed time starts at check-in. The booked end time applies; reception records checkout.'));
}
refresh();setInterval(()=>{if(!document.hidden)refresh();},1000);
for(const event of ['focus','pageshow','dorm-language-change','dorm-gym-change'])window.addEventListener(event,refresh);
window.addEventListener('storage',e=>{if(e.key===G.key||e.key===null)refresh();});document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
})();
