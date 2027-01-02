/* Dormsy • IGK • screen guide. Never clicks, submits or changes the selected activity. */
(()=>{
'use strict';
const app=document.getElementById('restored-app');
const {role,site,restoredView:view}=document.body.dataset;
if(!app||site!=='igk'||!['reception','student'].includes(role))return;
const staff=role==='reception',lang=()=>window.DORM_I18N?.language()==='en',L=(h,e)=>lang()?e:h;
const el=(tag,cls,t)=>{const a=document.createElement(tag);a.className=cls;if(t)a.textContent=t;return a;};
const icon=()=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');
 s.setAttribute('viewBox','0 0 24 24');s.setAttribute('fill','none');s.setAttribute('aria-hidden','true');
 s.innerHTML='<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.4v5.5" stroke="currentColor" stroke-linecap="round" stroke-width="2.1"/><circle cx="12" cy="16.3" r="1.25" fill="currentColor"/>';return s;};
const button=(cls,t,fn)=>{const b=el('button',cls,t);b.type='button';b.onclick=fn;return b;};
const visible=a=>a&&a.isConnected&&(!a.closest('details:not([open])')||a.matches('details:not([open]) > summary,details:not([open])'))&&a.getClientRects().length&&getComputedStyle(a).visibility!=='hidden'&&a.offsetHeight>1&&a.offsetWidth>1;
const find=s=>Array.from(app.querySelectorAll(s)).find(visible);
function plan(inbox){
 const rows=[];
 const step=(s,h,e,t,u)=>{if(find(s))rows.push({s,title:L(h,e),body:L(t,u)});};
 const activities=[
 ['laundry','Praonica','Laundry','Odaberi dan, perilicu i slobodne termine. Provjeri odabir pa potvrdi rezervaciju.','Pick a date, washer and open slots. Check your selection and confirm the booking.','Otvori raspored pranja za odabrani dan. Ako perilica ne radi, provjeri pogođene termine prije potvrde kvara.','Open the daily schedule. Check affected bookings before marking a washer out of order.'],
 ['dryers','Sušilice','Dryers','Sušenje rezerviraš zasebno. Odaberi sušilicu i vrijeme kad će pranje već završiti.','Book drying separately. Choose a dryer and a start time after your wash finishes.','Provjeri današnje rezervacije sušilica i evidentiraj kvar ako uređaj nije dostupan.','Check dryer bookings and record an outage if a machine is unavailable.'],
 ['gym','Teretana','Gym','Provjeri članarinu i odaberi početak i trajanje treninga. Pri dolasku predaj domsku iskaznicu na recepciji.','Check your membership and choose a start time and duration. Hand in your residence card at reception.','Na popisu dolazaka pronađi studenta. Preuzmi domsku, potvrdi dolazak i prati kod koga je kartica teretane.','Find the student under Arrivals. Collect their residence card, check them in and track the gym card.'],
 ['playstation','Veselica','Veselica','Provjeri je li prostor slobodan i koje su igre dostupne. Za ulazak se javi recepciji s domskom iskaznicom.','Check room availability and games. Bring your residence card to reception to enter.','Provjeri je li prostor slobodan. Zabilježi tko ga koristi i potvrdi izlazak po završetku.','Check the room, record the visitor and confirm when they leave.'],
 ['sports','Sportska oprema','Sports equipment','Pronađi slobodnu opremu i preuzmi je na recepciji uz domsku iskaznicu. Ovdje možeš prijaviti i oštećenje.','Find available gear and collect it at reception with your residence card. You can also report damage here.','Odaberi opremu i studenta. Pri povratu provjeri stanje i evidentiraj eventualnu štetu.','Select the equipment and student. Check its condition and record damage on return.'],
 ['games','Društvene igre','Board games','Pogledaj koje su igre dostupne. Za posudbu ponesi domsku iskaznicu na recepciju.','See which games are available. Bring your residence card to reception to borrow one.','Zabilježi posudbu. Pri povratu provjeri jesu li svi dijelovi igre na broju.','Record the loan. Check that all pieces are present on return.']
 ];
 if(inbox){
  const at='#da-header-notices ';
  step(at+'.st-actions:nth-of-type(2) button:first-child','Filtriraj poruke','Filter messages','Prebaci između svih poruka i onih koje još nisi pročitao/la.','Switch between all messages and unread ones.');
  step(at+'.st-notice','Otvori poruku','Open a message','Naslov te vodi na povezani račun, objavu ili uslugu. Gumb „Pročitano” uklanja oznaku nove poruke.','The title links to the invoice, post or service. Mark as read clears its unread label.');
  step(at+'.st-actions:nth-of-type(2) button:nth-child(2)','Pročitaj sve','Mark all as read','Označi sve poruke kao pročitane tek kad ih pregledaš. Ostat će na popisu svih poruka.','Use after checking the messages. They remain in the full list.');
  step(at+'a[href*="#obavijesti"]','Postavke','Settings','Na profilu možeš uključiti obavijesti na mobitelu i odabrati želiš li poruke o novim objavama.','Set up phone alerts and choose whether to get announcements.');
  return rows;
 }
 if(view==='home'||view==='reception'){
  for(const [k,h,e,t,u,r,v] of activities)step(staff?'.d-tile[data-icon="'+k+'"]':'.tile[data-activity="'+k+'"]',h,e,staff?r:t,staff?v:u);
  if(staff){
   step('#fast a[href*="studenti"]','Pronađi studenta','Find a student','Upiši ime, prezime, broj domske ili objekt i sobu. U rubrici „Računi” provjeri dugovanje i zabilježi primljenu uplatu.','Search by name, residence card or building and room. Select Invoices to check the balance and record a payment.');
   step('#fast a[href*="razduzivanje"]','Povrat iskaznice','Return a residence card','Provjeri otvorena zaduženja. Povrat potvrdi tek kad predaš domsku studentu.','Check outstanding items. Confirm only after handing the card back.');
   step('.d-cols > .d-stack:nth-child(2) > .d-card:first-child .d-cardtop','Za provjeru','Needs attention','Ovdje potraži neriješene prijave i upozorenja. Odaberi stavku za detalje.','Review open reports and alerts here. Select an item to see details.');
   step('.d-cols > .d-stack:nth-child(2) > .d-card:nth-child(2) .d-cardtop','Smjenske bilješke','Shift notes','Ostavi kratku uputu sljedećoj smjeni bez osobnih podataka. Riješenu bilješku označi kao gotovu.','Leave the next shift a short note without personal details. Mark it done when resolved.');
   step('.d-organize a[href*="zatvaranja"]','Čišćenje i zatvaranja','Closures','Provjeri planirana zatvaranja prije nego što najaviš nedostupnost usluge.','Check scheduled closures before announcing an outage.');
   step('.d-organize a[href*="objave"]','Oglasna ploča','Noticeboard','Objavi vijest ili anketu. Prije objave provjeri tekst jer studenti mogu odmah dobiti obavijest.','Publish a notice or poll. Check the wording first because students can get an alert immediately.');
   step('.d-organize a[href*="menza"]','Menza','Dining','Odaberi objekt za pregled današnjeg jelovnika.','Choose a venue to check today’s menu.');
   step('a[href*="recepcija-statistika"]','Dnevni pregled','Daily overview','Odaberi datum za pregled aktivnosti u domu.','Select a date to review activity across the residence.');
  }else{
   step('[data-activity="issues"]','Prijava problema','Report a problem','Navedi mjesto i opiši problem. Promjene statusa prati u svojim prijavama i na zvoncu.','Describe the problem and its location. Track updates in your reports and in the inbox.');
   step('[data-activity="bookings"]','Moje rezervacije','My bookings','Pregledaj termine u kalendaru. Ako ne možeš doći, otkaži termin kako bi ga netko drugi mogao koristiti.','Check your calendar. Cancel a booking you cannot use so another resident can take the slot.');
   step('.menza-home-card','Menza','Dining','Odaberi menzu i pogledaj što se danas poslužuje.','Choose a dining venue to see today’s menu.');
   step('#dc-home-announcements .db-header','Oglasna ploča','Noticeboard','Otvori sve objave da pronađeš važne vijesti, odabereš temu ili glasaš u anketi.','Open all posts to find important updates, filter by topic or vote in polls.');
   step('[data-da-header-kind="profile"]','Moj profil','My profile','Na profilu provjeri saldo domske i otvori „Moji računi” za račune za smještaj i stanje uplata.','Check your card balance, then open My invoices for housing bills and payment status.');
  }
 }else if(view==='board'){
  if(staff){
   step('#fast .d-primary','Nova objava','New post','Odaberi temu, dodaj naslov i tekst. „Važno” zadržava objavu pri vrhu ploče.','Choose a topic, title and message. Important posts stay near the top.');
   step('#fast button:first-child','Nova anketa','New poll','Postavi pitanje, ponudi odgovore i odaberi trajanje glasanja.','Write a question, add possible answers and set a voting period.');
  }
  step('.nb-tabs','Vrsta objave','Post type','Odaberi sve objave, samo važne ili ankete.','Switch between all posts, important updates and polls.');
  step('.nb-tools select','Tema','Topic','Suzi popis na jednu temu, primjerice menzu ili teretanu.','Filter posts by topic, such as dining or gym.');
  step('.nb-search','Pronađi objavu','Search posts','Upiši dio naslova ili teksta objave.','Search for part of a title or message.');
  step('.nb-back','Sve objave','All posts','Vrati se s otvorene poruke na cijelu oglasnu ploču.','Go from an individual post to the full board.');
  step('.nb-list > :first-child',staff?'Upravljanje objavama':'Objave i ankete',staff?'Manage posts':'Posts and polls',staff?'Provjeri objavu prije povlačenja. Već poslane poruke ostaju na zvoncu.':'Otvori objavu za detalje. U aktivnoj anketi možeš glasati jednom.',staff?'Check before withdrawing a post. Existing messages remain in student inboxes.':'Check the details. You can vote once in each open poll.');
 }else if(!staff){
  if(view==='profile'){
   step('.id-wallet > :first-child','Domska iskaznica','Residence card','Ovdje provjeri broj objekta, sobu i saldo.','Check your building, room and card balance.');
   step('.id-info .id-fold > summary','Uplate za teretanu','Gym payments','Pregledaj evidentirane uplate i trajanje članarine.','Check recorded payments and membership dates.');
   step('#racuni > summary','Moji računi','My invoices','Otvori račun za odabrani mjesec. Tu možeš preuzeti PDF i provjeriti je li uplata evidentirana.','Choose a month to download your PDF or check the payment status.');
   step('#obavijesti > summary','Postavke obavijesti','Notification settings','Otvori postavke i odaberi „Uključi na ovom uređaju”. Nakon dopuštenja možeš poslati probnu poruku.','Open settings and select Enable on this device. Allow notifications, then send a test.');
   step('#ds-push','Poruke na uređaju','Device alerts','Na iPhoneu prvo dodaj Dormsy na početni zaslon i pokreni ga preko ikone.','On iPhone, add Dormsy to the Home Screen, then open it from its icon.');
  }else if(['laundry','dryers'].includes(view)){
   step('#dates, #date-picker','Datum','Date','Odaberi dan. Strelice mijenjaju tjedan.','Choose a day. Use the arrows to change weeks.');
   step('#machines','Uređaj','Machine','Odaberi broj uređaja i provjeri slobodne termine.','Select a machine to see available times.');
   step('#slots > :first-child, #periods, #slots','Termini','Time slots','Označi slobodno vrijeme i provjeri trajanje u sažetku.','Choose open times and check the duration in the summary.');
   step('#reserve','Potvrda','Confirm','Klikni za pregled odabira pa potvrdi rezervaciju.','Review the selection and confirm the booking.');
   step('#list-tab','Moji termini','My slots','Ovdje pregledaj svoje rezervacije i otkaži nepotrebne termine.','Review bookings and cancel unused slots here.');
  }else if(view==='gym'){
   step('#gym-membership-details','Članarina','Membership','Provjeri do kada vrijedi članarina. Uplatu možeš obaviti na recepciji.','Check membership dates. Pay at reception.');
   step('#gym-live-occupancy','Trenutna popunjenost','Current occupancy','Broje se potvrđeni ulasci. Slobodna mjesta za buduće termine provjeri u rasporedu.','This counts checked-in students. Check the schedule for future availability.');
   step('#gym-date-choices','Dan treninga','Training date','Odaberi danas, sutra ili prekosutra.','Choose today, tomorrow or the day after.');
   step('#gym-duration','Trajanje','Duration','Odaberi trajanje prema članarini ili jednokratnoj uplati.','Choose a duration covered by your membership or single payment.');
   step('#gym-booking-slots > :first-child, #gym-booking-slots','Početak treninga','Start time','Odaberi slobodan početak i provjeri vrijeme završetka.','Choose an available start and check the end time.');
   step('#gym-reserve','Rezervacija','Booking','Potvrdi trening pa pri dolasku predaj domsku na recepciji.','Confirm, then bring your residence card to reception.');
  }else if(view==='bookings'){
   step('.ov-cal-tools','Kalendar','Calendar','Strelicama promijeni mjesec.','Use the arrows to change months.');
   step('.ov-filters','Aktivnosti','Activities','Filtriraj termine prema vrsti aktivnosti.','Filter reservations by activity.');
   step('.ov-cal-grid','Pregled dana','Daily details','Odaberi dan za prikaz rezervacija ispod kalendara.','Choose a day to see bookings below the calendar.');
  }else if(view==='issues'){
   step('.st-form select','Kategorija','Category','Odaberi vrstu problema.','Choose the type of problem.');
   step('.st-form textarea','Opis','Description','Navedi što se dogodilo i točnu lokaciju.','Tell us what happened and where.');
   step('.st-form button[type=submit]','Slanje','Submit','Nakon slanja prati status prijave ispod obrasca i na zvoncu.','Track your report below the form and in your inbox.');
  }else if(view!=='menza'){
   step('.st-card h2','Dostupnost','Availability',view==='playstation'?'Za ulazak se javi recepciji s domskom.':'Provjeri dostupnost prije odlaska na recepciju.',view==='playstation'?'Present your residence card at reception.':'Check availability before going to reception.');
   step('.st-card input[type=search]','Pretraga','Search','Upiši dio naziva za bržu pretragu.','Type part of a name to narrow the results.');
   step('.st-fold summary','Posudbe','Loans','Otvori popis da provjeriš što trebaš vratiti.','Check which items you need to return.');
  }
 }else if(view==='gym'){
  step('.occupancy','Popunjenost','Occupancy','Broj pokazuje koliko je studenata ušlo. Rezervacija se broji tek nakon potvrde dolaska.','Only confirmed check-ins count towards current occupancy.');
  step('.cardline','Kartica teretane','Gym card','Prvi student preuzima karticu. Posljednji je vraća pri odlasku.','The first student takes the card. The last one returns it.');
  step('.board .panel .gp-intro','Dolasci','Arrivals','Prati sljedećih 30 minuta. Kad student dođe, preuzmi domsku i potvrdi dolazak uz njegovo ime.','Check arrivals for the next 30 minutes. Collect the card and confirm the student’s arrival.');
  step('.active-list .gp-intro','Izlazak','Check-out','Evidentiraj odlazak i posebno potvrdi fizički povrat domske.','Check the student out and confirm the physical return of their residence card.');
  step('.title .actions','Novi dolazak ili uplata','Walk-in or payment','Za dolazak bez rezervacije, uplatu ili budući termin prvo pronađi studenta.','Find the student before a walk-in, payment or future booking.');
  step('.gx-more','Smjena','Shift','Otvori dodatne radnje za primopredaju smjene i ispravke.','Open reception tools for shift changes and corrections.');
 }else{
  const c={
   students:['Studenti','Students','Traži po imenu, prezimenu, domskoj ili objektu i sobi. Prije uplate provjeri identitet studenta.','Search by name, card, building or room. Verify the student before payment.'],
   custody:['Iskaznice','Residence cards','Pronađi studenta i provjeri ima li otvorenih zaduženja.','Find the student and check outstanding obligations.'],
   issues:['Prijave','Reports','Filtriraj prijave po statusu. Promjenu evidentiraj kad se stanje promijeni.','Filter by status and record progress when it changes.'],
   laundry:['Pranje','Laundry','Provjeri dan i broj perilice prije izmjene termina ili prijave kvara.','Check the date and washer before a change or an outage.'],
   dryers:['Sušenje','Dryers','Provjeri dan i broj sušilice prije promjene dostupnosti.','Check the day and dryer before changing availability.'],
   sports:['Oprema','Equipment','Pronađi predmet i provjeri stanje prije posudbe ili povrata.','Find the item and check its condition before a loan or return.'],
   games:['Igre','Games','Pronađi igru i provjeri broj primjeraka.','Find a game and check the number of copies.'],
   playstation:['Posjeti','Visits','Evidentiraj dolazak uz domsku iskaznicu i potvrdi odlazak.','Record arrivals with a residence card and confirm departures.'],
   closures:['Raspored','Schedule','Provjeri razdoblje i uslugu prije dodavanja novog zatvaranja.','Check the period and service before adding a closure.'],
   settings:['Aktivnosti','Activities','Odaberi usluge koje se zatvaraju. Za cijelu praonicu uključi i sušilice.','Select affected services. Include dryers when closing the whole laundry.'],
   stats:['Pregled','Overview','Odaberi datum za koji želiš pregled aktivnosti.','Choose a date to view activity.']
  }[view];
  const search='#restored-module input[type=search]',date='#restored-module input[type=date]';
  if(c)step(view==='stats'?'#fast input':find(search)?search:find(date)&&['laundry','dryers'].includes(view)?date:'#restored-module .d-cardtop,#restored-module h2,#restored-module input[type=date]',...c);
  if(view==='students'){
   step('#restored-module select','Stanje profila','Profile status','Filtriraj aktivne i neaktivne studente.','Filter by active or inactive status.');
   step('#restored-module .d-row .d-primary','Računi','Invoices','Otvori račun za točan mjesec. Gotovinu ili karticu evidentiraj tek nakon primitka uplate.','Open the correct month. Record cash or card only after receiving payment.');
  }
  if(view==='settings')step('.d-card:nth-child(2) .d-cardtop','Razdoblje','Period','Provjeri razlog te vrijeme početka i završetka.','Check the reason, start and end times.');
  if(view==='closures')step('#fast .d-primary','Novo zatvaranje','New closure','Odaberi aktivnosti i trajanje zatvaranja.','Choose services and duration.');
  if(['sports','games','playstation'].includes(view))step('#fast a','Razduživanje','Card return','Nakon povrata provjeri možeš li vratiti domsku iskaznicu.','After return, check whether you can release the residence card.');
 }
 if(view==='menza')step('.dining-options,.dining-option,.da-menu-grid,#restored-module h2','Odabir menze','Dining venue','Odaberi objekt za današnji jelovnik.','Choose a venue to see today’s menu.');
 if(!staff)step('#notifications','Obavijesti','Notifications','Zvonce prikazuje poruke o računima, objavama i rezervacijama. Otvori ga za pregled i postavke obavijesti.','Open the bell for invoices, announcements, bookings and notification settings.');
 if(!['home','reception'].includes(view))step('[data-da-header-kind=home],#actions a[href="recepcija.html"],.top-actions a[href*="recepcija"]','Početna','Home','Vrati se na početnu za pregled ostalih usluga.','Return home to explore other services.');
 return rows;
}
let end=null;
function start(origin,inbox){
 const rows=plan(inbox);
 if(end||!rows.length||app.hidden)return;
 const scroller=inbox?document.getElementById('da-header-notices'):window;
 const top=inbox?scroller.scrollTop:scrollY;
 const d=el('dialog','ds-tour'),halo=el('div','ds-halo'),box=el('section','ds-tip');
 const heading=el('h2','ds-title'),desc=el('p','ds-text'),eyebrow=el('span','ds-step'),track=el('div','ds-track'),meter=el('div','');
 const head=el('div','ds-head'),foot=el('div','ds-foot'),live=el('div','ds-live'),copy=el('div','ds-copy');
 const quit=button('ds-quit','×',()=>close()),back=button('ds-back',L('Natrag','Back'),()=>move(-1)),next=button('ds-next','',()=>move(1));
 quit.setAttribute('aria-label',L('Zatvori vodič','Close guide'));quit.title=quit.getAttribute('aria-label');
 const skip=button('ds-skip',L('Preskoči','Skip'),()=>close());
 let index=0,frame=0,target=null,prior='',closing=false,lastW=0,lastH=0;
 d.setAttribute('aria-label',L('Vodič kroz Dormsy','Dormsy guide'));live.setAttribute('aria-live','polite');live.setAttribute('aria-atomic','true');
 track.append(meter);head.append(eyebrow,quit);foot.append(skip,back,next);copy.append(heading,desc);live.append(copy);box.append(head,live,track,foot);d.append(halo,box);
 document.body.append(d);
 const lock=document.documentElement,wasLocked=lock.classList.contains('ds-locked');
 function close(restore=true){
  if(closing)return;closing=true;end=null;cancelAnimationFrame(frame);
  target?.classList.remove('ds-highlight');if(!wasLocked)lock.classList.remove('ds-locked');
  d.close();d.remove();
  if(restore){scroller.scrollTo({top,behavior:'instant'});if(origin.isConnected)origin.focus({preventScroll:true});}
 }
 // One clock drives the page, spotlight and guide. Interruptions continue from the
 // last visible frame, even when Next is followed by Back before the move ends.
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
 const mix=(a,b,t)=>a+(b-a)*t;
 const ease=t=>t*t*(3-2*t);
 const px=n=>Math.round(n*100)/100+'px';
 const readTop=()=>inbox?scroller.scrollTop:window.scrollY;
 const scrollToTop=y=>scroller.scrollTo({top:y,behavior:'instant'});
 const grid=n=>n?.matches('.tile,.d-tile');
 let scene=null,flight=null,oldText=null,rowY=null,ideal=0,bodyHeight=0,corner=0;
 function move(diff){
  const n=index+diff;
  if(n<0)return;if(n>=rows.length){close();return;}
  index=n;paint(diff);
 }
 function measure(){
  box.style.maxHeight='';live.style.height='';
  bodyHeight=copy.offsetHeight;
  ideal=box.scrollHeight+2;
  corner=Math.min(28,(parseFloat(getComputedStyle(target).borderTopLeftRadius)||8)+4);
 }
 function destination(r,h,start,stayOnRow,prefer){
  const page=inbox?scroller:document.scrollingElement;
  const max=Math.max(0,page.scrollHeight-page.clientHeight);
  if(inbox){
   const bounds=scroller.getBoundingClientRect();
   const center=(r.top+r.bottom-bounds.top-bounds.bottom)/2;
   return clamp(start+center,0,max);
  }
  const cap=h-ideal-38-r.height;
  let y=r.top;
  if(stayOnRow&&scene){
   // Keep the controls within reach while moving between rows of tiles.
   const line=rowY??(scene.y+4);
   y=prefer==='bottom'?clamp(line,ideal+38,h-16-r.height):clamp(line,16,cap);
   // Ignore the few pixels of lift from the hover effect.
   if(Math.abs(y-r.top)<8)y=r.top;
  }else if(r.top<15||r.bottom>h-15||Math.max(h-r.bottom,r.top)<ideal+33||
      (prefer==='top'&&r.top>cap&&cap>16)){
   const size=Math.min(Math.max(60,h-ideal-44),r.height);
   const margin=Math.max(16,(h-size-ideal-20)/2);
   y=prefer==='bottom'?Math.max(16,h-margin-size):margin;
  }
  return clamp(start+r.top-y,0,max);
 }
 function layout(r,w,h,shift,prefer){
  const pad=4,margin=14,space=14;
  const x=clamp(r.left-pad,5,w-6),y=clamp(r.top+shift-pad,5,h-6);
  const right=clamp(r.right+pad,x+1,w-5),bottom=clamp(r.bottom+shift+pad,y+1,h-5);
  const bw=box.offsetWidth;
  let left=w<=520?(w-bw)/2:clamp((x+right-bw)/2,margin,w-bw-margin),tt,side='';
  let endY=bottom;
  const below=h-bottom>=ideal+margin+space,above=y>=ideal+margin+space;
  if(below&&!(prefer==='bottom'&&above)){side='top';tt=bottom+space;}
  else if(above){side='bottom';tt=y-space-ideal;}
  else if(x>bw+margin+space||w-right>bw+space+margin){
   left=x>bw+margin+space?x-space-bw:right+space;
   tt=clamp((y+bottom-ideal)/2,margin,h-margin-ideal);
  }else{
   if(y>h/2&&y>h-bottom){side='bottom';tt=Math.max(margin,y-ideal-space);}
   else{side='top';endY=Math.max(y+Math.min(50,r.height),Math.min(bottom,h-ideal-margin-space));tt=endY+space;}
  }
  const limit=side==='bottom'?y-space-tt:h-tt-margin;
  return {x,y,width:right-x,height:endY-y,radius:corner,left,tt,side,
    limit:Math.max(80,limit),bodyHeight,opacity:1};
 }
 function draw(s){
  const translate=(x,y)=>'translate3d('+px(x)+','+px(y)+',0)';
  halo.style.transform=translate(s.x,s.y);
  halo.style.width=px(s.width);halo.style.height=px(s.height);halo.style.borderRadius=px(s.radius);
  box.style.transform=translate(s.left,s.tt);box.style.maxHeight=px(s.limit);
  box.style.opacity=String(s.opacity);box.dataset.side=s.side;
  scene=s;
 }
 function cleanText(){
  oldText?.remove();oldText=null;
  live.style.height='';copy.style.opacity='';copy.style.transform='';
 }
 function paint(dir=1){
  const row=rows[index],n=find(row.s);
  if(!n){if((dir<0&&index===0)||index===rows.length-1)return close();return move(dir);}
  const from=scene,animate=!!from&&!reduce.matches,tiles=grid(target)&&grid(n);
  const prefer=from?.side||'';
  flight=null;prior='';
  const lastCopy=oldText&&Number(oldText.style.opacity)>Number(copy.style.opacity)?oldText:copy;
  const previous=animate?lastCopy.cloneNode(true):null;
  cleanText();
  target?.classList.remove('ds-highlight');target=n;target.classList.add('ds-highlight');
  eyebrow.textContent=L('Vodič','Guide')+'   '+(index+1)+' / '+rows.length;
  heading.textContent=row.title;desc.textContent=row.body;
  back.hidden=index===0;skip.hidden=index===rows.length-1;
  next.textContent=index===rows.length-1?L('Gotovo','Done'):L('Dalje','Next');
  meter.style.width=((index+1)/rows.length*100)+'%';
  box.scrollTop=0;measure();
  const r=n.getBoundingClientRect(),w=d.clientWidth,h=d.clientHeight,scroll=readTop();
  const goal=destination(r,h,scroll,tiles,prefer);
  if(!tiles)rowY=grid(n)?r.top+scroll-goal:null;
  if(!animate){
   scrollToTop(goal);draw(layout(n.getBoundingClientRect(),w,h,0,prefer));
  }else{
   const to=layout(r,w,h,scroll-goal,prefer);
   const distance=Math.max(Math.abs(scroll-goal),Math.hypot(to.x-from.x,to.y-from.y));
   const ms=clamp(265+distance*.21,290,470);
   oldText=previous;oldText.classList.add('ds-outgoing');oldText.setAttribute('aria-hidden','true');
   live.append(oldText);live.style.height=px(from.bodyHeight);copy.style.opacity='0';
   flight={start:performance.now(),ms,from,scroll,goal,dir,w,h,prefer,
    oldOpacity:Number(previous.style.opacity||1)};
   draw(from);
  }
  next.focus({preventScroll:true});
 }
 function travel(t){
  const a=flight,{from,dir}=a;
  const p=clamp((t-a.start)/a.ms,0,1),k=ease(p);
  const y=mix(a.scroll,a.goal,k);
  // Project the last measured bounds into the final viewport. Reading before
  // writing avoids a synchronous layout for every intermediate scroll offset.
  const current=readTop(),r=target.getBoundingClientRect();
  const to=layout(r,a.w,a.h,current-a.goal,a.prefer);
  const s={...to};
  for(const key of ['x','y','width','height','radius','left','tt','limit','bodyHeight'])
   s[key]=mix(from[key],to[key],k);
  // If the card has to change sides, dissolve across the gap instead of
  // dragging a solid panel over the very control being explained.
  if(from.side!==to.side){
   const exit=p<.42,u=ease(exit?p/.42:(p-.42)/.58);
   const anchor=exit?from:to;
   s.side=anchor.side;s.tt=anchor.tt+(anchor.side==='bottom'?-8:8)*(exit?u:1-u);
   s.left=anchor.left;s.limit=anchor.limit;s.opacity=exit?from.opacity*(1-u):u;
  }else s.opacity=mix(from.opacity,1,k);
  const fade=ease(clamp(p/.42,0,1)),enter=ease(clamp((p-.27)/.69,0,1));
  if(Math.abs(y-current)>.35||p===1)scrollToTop(y);
  draw(s);live.style.height=px(s.bodyHeight);
  oldText.style.opacity=String(a.oldOpacity*(1-fade));
  oldText.style.transform='translate3d('+px(-dir*9*fade)+',0,0)';
  copy.style.opacity=String(enter);copy.style.transform='translate3d('+px(dir*10*(1-enter))+',0,0)';
  if(p===1){cleanText();flight=null;prior='';}
 }
 function loop(t=performance.now()){
  if(closing)return;
  if(app.hidden||!origin.isConnected||!visible(target)||document.hidden)return close(false);
  const w=d.clientWidth,h=d.clientHeight;
  if(flight&&(reduce.matches||flight.w!==w||flight.h!==h)){
   cleanText();flight=null;prior='';measure();
   scrollToTop(destination(target.getBoundingClientRect(),h,readTop(),false,scene.side));
  }
  if(flight)travel(t);
  else{
   const r=target.getBoundingClientRect(),key=[w,h,r.left,r.top,r.width,r.height,copy.offsetHeight].join('/');
   if(prior!==key){
    prior=key;
    if(w!==lastW||h!==lastH||copy.offsetHeight!==bodyHeight){
     if(lastW&&(lastW!==w||lastH!==h))rowY=null;
     lastW=w;lastH=h;measure();
    }
    draw(layout(r,w,h,0,scene.side));
   }
  }
  frame=requestAnimationFrame(loop);
 }
 d.oncancel=e=>{e.preventDefault();close();};
 d.onkeydown=e=>{
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();move(e.key==='ArrowRight'?1:-1);}
 };
 end=close;d.showModal();lock.classList.add('ds-locked');paint();loop();
}
function addGuide(bar,inbox){
 if(!bar)return;
 let b=bar.querySelector('.ds-help');
 if(!b){
  const cls=inbox?'st-btn':bar.id==='actions'?'d-btn':'da-header-button da-header-icon';
  b=button(cls+' ds-help','',()=>start(b,inbox));b.append(icon());b.setAttribute('aria-haspopup','dialog');
  const before=inbox?bar.lastElementChild:bar.querySelector('#notifications,[data-da-header-kind="logout"]');
  if(before?.parentNode===bar)bar.insertBefore(b,before);else bar.append(b);
 }
 const title=inbox?L('Vodič kroz obavijesti','Inbox guide'):L('Vodič kroz stranicu','Page guide');
 if(b.title!==title){b.title=title;b.setAttribute('aria-label',title);}
}
let scheduled;
function attach(){
 scheduled=false;
 const bar=app.querySelector('#actions,.da-header-actions');
 if(bar&&(!staff||view!=='gym'||bar.classList.contains('da-header-actions')))addGuide(bar,false);
 addGuide(app.querySelector('#da-header-notices[open] > .st-actions:first-child'),true);
}
function schedule(){if(!scheduled){scheduled=true;requestAnimationFrame(attach);}}
const watcher=new MutationObserver(entries=>{
 if(entries.some(e=>e.target===app||e.target.matches?.('#actions,.da-header-actions,#da-header-notices')))schedule();
});
watcher.observe(app,{childList:true,subtree:true});schedule();
window.addEventListener('dorm-language-change',()=>{end?.();schedule();});
window.addEventListener('pagehide',()=>end?.(false));
document.addEventListener('visibilitychange',()=>{if(document.hidden)end?.(false);else schedule();});
})();
