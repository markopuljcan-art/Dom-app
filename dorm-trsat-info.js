/* V1.41 - published Trsat information, independent of local policy drafts.
   No booking, payment, eligibility verification or live availability is simulated here. */
(()=>{'use strict';
const P=window.DORM_RESIDENCES,I=window.DORM_I18N;if(P?.id!=='trsat'||!I)return;
const script=document.currentScript,page=script?.dataset.trsatPage||document.documentElement.dataset.dormPage||location.pathname.split('/').pop().replace(/\.html$/,'');
const L=(hr,en)=>I.language()==='en'?en:hr;
const BROCHURE='https://scri.uniri.hr/wp-content/uploads/2026/04/Brosura-Zivot-u-Studentskom-naselju-Trsat.pdf';
const PRICE='https://scri.uniri.hr/wp-content/uploads/2026/10/Cjenik-ostalih-usluga-i-cjenik-naknada-steta-u-Studentskom-naselju-Trsat.pdf';
const LEISURE='https://scri.uniri.hr/slobodno-vrijeme/slobodno-vrijeme-studenata-u-sn-trsat/';
const el=(tag,cls,txt)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(txt!==undefined)a.textContent=txt;return a;};
const money=c=>new Intl.NumberFormat(I.locale(),{style:'currency',currency:'EUR'}).format(c/100);
const rules=k=>P.base.activities[k]?.rules||{};
const flame='<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M34 7c2 11-8 16-8 25 0 5 4 8 8 4 4-5 2-10 5-15 9 10 14 18 12 27-2 9-9 13-19 13S13 54 13 43c0-15 14-20 21-36Z" fill="#eead69" stroke="#a65d31" stroke-width="2.5" stroke-linejoin="round"/><path d="M33 36c3 7 9 11 8 17-1 5-5 8-10 8s-10-4-10-9c0-6 7-11 12-16Z" fill="#fff1cc" stroke="#a65d31" stroke-width="2"/></svg>';
const src=(href,hr,en)=>{const a=el('a','trsat-source',L(hr,en));a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a;};
function priceText(k){const r=rules(k);if(k==='gym')return L('Službeni cjenik: ','Published rates: ')+money(r.membershipCents)+L(' mjesečno (UNIRI / VELERI) · ',' monthly (UNIRI / VELERI) · ')+money(r.singleCents)+L(' za 2 sata',' for 2 hours');if(k==='laundry'||k==='dryers')return L('Službeni cjenik: ','Published rate: ')+money(r.priceCents)+(k==='laundry'?L(' po pranju',' per wash'):L(' po sušenju',' per drying'));return '';}
function panel(k,options={}){
 const p=el(options.nested?'div':'section','trsat-info '+(options.nested?'trsat-info-nested':'dc-panel'));
 const r=rules(k);let rows=[],notes=[],unknown='',sources=[],catalog=[];
 const add=(hr,en,v)=>rows.push([L(hr,en),v]);
 if(k==='laundry'||k==='dryers'){
  add('Lokacija','Location',L('Paviljon 4 · prizemlje','Pavilion 4 · ground floor'));
  add('Radno vrijeme','Opening hours','00:00 – 24:00');
  add(k==='laundry'?'Samoposlužno pranje':'Samoposlužno sušenje',k==='laundry'?'Self-service washing':'Self-service drying',money(r.priceCents));
  add('Naplata na recepciji','Payment at reception',r.paymentHours.join(' – '));
  add('Rezervacije','Bookings',L('Upisna lista na recepciji','Sign-up list at reception'));
  add('Ulazak u praonicu','Laundry access',L('Pristupna kartica','Access card'));
  if(k==='laundry')notes.push(L('Deterdžent i omekšivač uključeni su u cijenu pranja.','Detergent and fabric softener are included in the washing price.'));
  unknown=L('Još se provjeravaju broj uređaja, trajanje termina, rok rezerviranja, dnevni limit i način naplate. Rezerviraj na recepciji; aplikacija ne naplaćuje uslugu.','Machine count, slot duration, booking horizon, daily limit and billing method remain unconfirmed. Book at reception; the app does not charge for the service.');sources=[src(BROCHURE+'#page=27','Brošura · str. 27','Guide · p. 27'),src(PRICE+'#page=1','Cjenik SCRI-ja','SCRI price list')];
 }else if(k==='gym'){
  add('Lokacija','Location',L('Paviljon 1 · prizemlje','Pavilion 1 · ground floor'));
  add('Radno vrijeme','Opening hours',r.opening.join(' – '));
  add('Mjesečno korištenje – UNIRI / VELERI','Monthly access – UNIRI / VELERI',money(r.membershipCents));
  add('Jednokratno korištenje (2 sata)','Single visit (2 hours)',money(r.singleCents));
  add('Izjava o korištenju','Usage declaration',L('Potpis na recepciji prije korištenja','Sign at reception before use'));
  add('Pristup','Access',L('Ulazak s karticom','Card entry'));
  notes.push(L('Članarina za studente UNIRI-ja i VELERI-ja navedena je u cjeniku; nije ograničena na stanare Trsata. Način provjere prava korištenja i postupak za vanjske studente potvrđuje recepcija.','The price list specifies UNIRI and VELERI student membership, not restricted to Trsat residents. Reception confirms eligibility and the procedure for non-resident students.'));
  unknown=L('Kapacitet, trajanje redovnog treninga, rezerviranje, čišćenje, valjanost članarine i postupak evidentiranja ulaska i izlaska još treba potvrditi.','Capacity, regular workout duration, bookings, cleaning, membership validity and check-in/out procedure remain unconfirmed.');sources=[src(BROCHURE+'#page=31','Brošura · str. 31','Guide · p. 31'),src(PRICE+'#page=2','Cjenik SCRI-ja','SCRI price list')];
 }else if(k==='playstation'){
  add('Oprema','Equipment','PlayStation 5');add('Preuzimanje ključa','Key collection',L('Recepcija','Reception'));add('Domska iskaznica','Residence card',L('Predočiti na recepciji','Present at reception'));
  catalog=P.base.activities.playstation.catalog;unknown=L('Radno vrijeme sobe, kapacitet, trajanje, rezerviranje i zadržavanje iskaznice još nisu potvrđeni. Dostupnost igara provjeri na recepciji.','Room hours, capacity, duration, bookings and card custody remain unconfirmed. Check game availability at reception.');sources=[src(LEISURE,'Službeni popis igara','Official game catalogue'),src(BROCHURE+'#page=42','Brošura · str. 42','Guide · p. 42')];
 }else if(k==='sports'||k==='games'){
  add('Radno vrijeme posudbe','Borrowing hours',r.opening.join(' – '));add('Preuzimanje','Collection',L('Recepcija','Reception'));add('Domska iskaznica','Residence card',L('Predočiti na recepciji','Present at reception'));
  if(k==='sports'){catalog=P.base.activities.sports.inventory.map(x=>L(x.hr,x.en));}
  unknown=L('Stvarne količine, rokovi povrata, maksimalan broj predmeta i zadržavanje iskaznice nisu potvrđeni. Popis nije evidencija slobodnih primjeraka.','Stock quantities, return deadlines, item limits and card custody are unconfirmed. The catalogue does not show available stock.');sources=[src(LEISURE,'Službena ponuda SCRI-ja','Official SCRI catalogue')];
 }else if(k==='barbecue'){
  add('Lokacija','Location',L('Iza paviljona 4','Behind Pavilion 4'));add('Pravo korištenja','Eligibility',L('Korisnici smještaja SCRI-ja (IGK i Trsat)','SCRI accommodation residents (IGK and Trsat)'));add('Prijava','Request',L('Pravovremeno na recepciji Trsata','In advance at Trsat reception'));
  notes.push(L('Veselica je roštilj-zona sa stolovima i sjedalima; nije PlayStation soba.','Veselica is the barbecue area with tables and seating, not the PlayStation room.'));
  unknown=L('Radno vrijeme, kapacitet, trajanje, cijena, rok prijave, pravila za goste i eventualni postupak odobrenja još nisu potvrđeni. Online rezerviranje nije aktivno.','Opening hours, capacity, duration, pricing, notice period, guest rules and approval procedure remain unconfirmed. Online booking is disabled.');sources=[src(LEISURE,'Veselica · SCRI','Veselica · SCRI'),src(BROCHURE+'#page=40','Brošura · str. 40–42','Guide · pp. 40–42'),src('mailto:dom@scri.hr','Upit: dom@scri.hr','Contact: dom@scri.hr')];
 }else{return null;}
 p.append(el('h2','',L('Potvrđene informacije','Published information')),el('p','trsat-source-caption',L('SN Trsat · prema objavljenim informacijama SCRI-ja','Trsat residence · according to published SCRI information')));
 const grid=el('dl','trsat-facts');for(const [key,value] of rows){const a=el('div','trsat-fact');a.append(el('dt','',key),el('dd','',value));grid.append(a);}p.append(grid);
 for(const n of notes)p.append(el('p','trsat-info-note',n));
 if(catalog.length){p.append(el('h3','trsat-subheading',k==='sports'?L('Objavljena ponuda opreme','Published equipment list'):L('Objavljeni popis igara','Published game list')));const list=el('ul','trsat-catalog');for(const v of catalog)list.append(el('li','',v));p.append(list);}
 if(k==='sports'){
  p.append(el('h3','trsat-subheading',L('Sportski sadržaji','Sports facilities')));const facilities=[['Biljar','Billiards','Paviljon 2 · dnevni boravak; besplatno, oprema na recepciji.','Pavilion 2 lounge; free, equipment at reception.'],['Stolni nogomet','Table football','Paviljon 2 · prizemlje.','Pavilion 2 · ground floor.'],['Stolni tenis','Table tennis','Dva stola ispred paviljona 4; oprema na recepciji.','Two tables in front of Pavilion 4; equipment at reception.'],['Odbojka','Volleyball','Dva terena: između paviljona 1 i 2 te uz paviljon 4.','Two courts: between Pavilions 1 and 2, and by Pavilion 4.'],['Vanjske sprave','Outdoor gym','Pet sprava: tri ispred paviljona 4, dvije ispod paviljona 2. Slobodno korištenje bez prijave.','Five stations: three in front of Pavilion 4, two below Pavilion 2. Free access without check-in.']];const list=el('div','trsat-facilities');for(const [hr,en,desc,eng] of facilities){const a=el('article','trsat-facility');a.append(el('strong','',L(hr,en)),el('p','',L(desc,eng)));list.append(a);}p.append(list);
 }
 const pending=el('div','trsat-pending');pending.append(el('strong','',L('Još za potvrditi','Still to confirm')),el('p','',unknown));p.append(pending);const links=el('div','trsat-links');links.append(...sources);p.append(links);return p;
}
window.DORM_TRSAT_INFO={panel,priceText};
function barbecuePage(){const root=document.getElementById('barbecue-content');if(!root)return;document.title='Dom App | '+P.label('barbecue',I.language()==='en');const h=document.querySelector('.dc-brand h1'),sub=document.querySelector('.dc-brand p'),icon=document.querySelector('.dc-brand .dc-icon');if(h)h.textContent=P.label('barbecue',I.language()==='en');if(sub)sub.textContent=L('Prostor za roštiljanje i druženje · SN Trsat','Barbecue and social area · Trsat');if(icon)icon.innerHTML=flame;root.replaceChildren(panel('barbecue'));}
function home(){const grid=document.querySelector('.activity-grid');if(!grid)return;grid.classList.add('trsat-activity-grid');let a=document.getElementById('trsat-barbecue-tile');if(!a){a=el('a','tile trsat-barbecue-tile');a.id='trsat-barbecue-tile';a.href='rostilj.html';a.style.setProperty('--tile-color','#f4dfc5');const art=el('span','art');art.style.setProperty('--art-bg','#f4dfc5');art.innerHTML=flame;const text=el('span','tile-label'),status=el('span','ov-availability');status.dataset.state='unknown';status.append(el('span','ov-dot'),el('span',''));a.append(art,text,status);const before=[...grid.querySelectorAll('.tile')].find(t=>t.dataset.title==='Prijava problema');grid.insertBefore(a,before||null);}a.hidden=!P.visible('barbecue');a.style.display=a.hidden?'none':'';a.querySelector('.tile-label').textContent=P.label('barbecue',I.language()==='en');a.querySelector('.ov-availability span:last-child').textContent=L('Prijava na recepciji','Contact reception');
 // The old PlayStation tile keeps its existing URL, identifier and historical records.
}
const route={praonica:['laundry','#residence-pending-machine'],susilice:['dryers','#residence-pending-machine'],'recepcija-praonica':['laundry','#rc-machines'],'recepcija-susilice':['dryers','#rc-machines'],teretana:['gym','#gym-content'],'recepcija-teretana':['gym','#gym-content'],'admin-teretana':['gym','#gym-content'],veselica:['playstation','#veselica-content'],'recepcija-veselica':['playstation','#veselica-content'],'sportska-oprema':['sports','#sports-content'],'recepcija-sportska-oprema':['sports','#sports-content'],'drustvene-igre':['games','#games-content'],'recepcija-drustvene-igre':['games','#games-content']};
function draw(){if(page==='mainpage'){home();return;}if(page==='rostilj'||page==='recepcija-rostilj'){barbecuePage();return;}const target=route[page];if(!target)return;const [k,selector]=target,host=document.querySelector(selector);if(!host)return;document.getElementById('trsat-published-info')?.remove();const p=panel(k);p.id='trsat-published-info';host.before(p);if(page==='veselica'||page==='recepcija-veselica'){document.title='Dom App | '+P.label('playstation',I.language()==='en');const h=document.querySelector('.dc-brand h1');if(h)h.textContent=P.label('playstation',I.language()==='en');}}
if(document.readyState==='loading')window.addEventListener('DOMContentLoaded',draw,{once:true});else draw();window.addEventListener('dorm-language-change',draw);
})();
