/* Dormsy 2.8 · Shared IGK noticeboard. The database decides which results are visible. */
(()=>{
'use strict';
const kinds={
 general:['Općenito','General'],menza:['Menza','Dining'],gym:['Teretana','Gym'],
 laundry:['Praonica','Laundry'],dryers:['Sušilice','Dryers'],playstation:['Veselica','Veselica'],
 sports:['Sportska oprema','Sports equipment'],games:['Društvene igre','Board games'],
 maintenance:['Održavanje','Maintenance'],events:['Događanja','Events']
};
const paths={
 general:'M3 10v5h5l12 4V5L8 10ZM8 10v5m-3 0 2 6h4l-2-5',
 gym:'M2 10v4m3-8v12m3-10v8m0-4h8m0-4v8m3-10v12m3-8v4',
 menza:'M4 3v5a3 3 0 0 0 6 0V3m-3 0v18m12 0V3c-3 1-4 5-4 10h4',
 laundry:'M5 2h14v20H5ZM5 8h14M8 5h1m3 0h.1M16 15a4 4 0 1 1-8 0 4 4 0 1 1 8 0Zm-8 0q2-2 4 0t4 0',
 dryers:'M5 2h14v20H5ZM5 8h14M8 5h1m3 0h.1M9 12q-1 1 0 3t0 3m3-6q-1 1 0 3t0 3m3-6q-1 1 0 3t0 3',
 maintenance:'M21 5a5 5 0 0 1-6 7L6 21a2 2 0 1 1-3-3l9-9a5 5 0 0 1 7-6l-4 4 2 2Z',
 sports:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2v20M5 5q8 7 0 14M19 5q-8 7 0 14',
 games:'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3ZM8 8h.4m7.2 0h.4M12 12h.2M8 16h.4m7 0h.4',
 playstation:'M8 6h8c3 0 5 5 6 11 0 4-4 3-7-1H9c-3 4-7 5-7 1C3 11 5 6 8 6ZM6 11h4m-2-2v4m7-1h.1m2-2h.1',
 events:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18m-12 5 2 2 4-4',
 polls:'M4 20h16M6 16v-6m6 6V4m6 12v-4',important:'M8 3h8l-1 7 4 4v1H5v-1l4-4zM12 15v6',
 search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Zm-2 6 5 5',arrow:'m9 6 6 6-6 6',
 check:'m4 12 5 5L20 6',clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
 close:'M6 6l12 12M6 18 18 6',plus:'M5 12h14M12 5v14'
};
function icon(k){
 const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
 s.setAttribute('class','nb-icon');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');
 p.setAttribute('d',paths[k]||paths.general);s.append(p);return s;
}
function elem(tag,cls,...kids){const x=document.createElement(tag);x.className=cls;x.append(...kids.filter(k=>k!=null));return x;}
const div=(cls,...kids)=>elem('div',cls,...kids);
function button(cls,label,f,symbol){
 const x=elem('button',cls,symbol?icon(symbol):null,label);x.type='button';x.onclick=f;return x;
}
const topics=L=>Object.entries(kinds).map(([v,n])=>[v,L(...n)]);
function badge(x,L){
 const k=Object.hasOwn(kinds,x.board_topic)?x.board_topic:'general';
 const b=elem('span','nb-topic',icon(k),L(...kinds[k]));b.dataset.topic=k;return b;
}
const pin=L=>elem('span','nb-pin',icon('important'),L('Važno','Important'));
const title=(x,L)=>L(x.title_hr,x.title_en||x.title_hr);
const body=(x,L)=>L(x.body_hr,x.body_en||x.body_hr);
function summary(host,rows,L,stamp){
 host.replaceChildren();
 for(const x of rows){
  const tags=div('nb-tags',badge(x,L),x.important?pin(L):null);
  if(x.poll_until)tags.append(elem('span','nb-type',icon('polls'),L('Anketa','Poll')));
  tags.append(elem('small','nb-time',stamp(x.published_at)));
  const a=elem('a','nb-quick',div('nb-teaser',tags,elem('strong','',title(x,L)),x.poll_until?null:elem('span','nb-snippet',body(x,L))),icon('arrow'));
  a.href='obavijesti-doma.html#objava-'+x.id;host.append(a);
 }
}
function results(x,opts,L){
 const sum=x.counts.reduce((a,b)=>a+b,0),box=div('nb-votes');
 opts.forEach((v,i)=>{
  const mine=x.my_choice===i+1,part=sum?Math.round(x.counts[i]*100/sum):0;
  const bar=div('nb-fill');bar.style.width=part+'%';
  const label=elem('span','nb-answer',mine?icon('check'):null,v);
  const row=div('nb-result',div('nb-result-title',label,elem('b','',x.counts[i]+' · '+part+'%')),div('nb-track',bar));
  if(mine)row.classList.add('nb-mine');
  box.append(row);
 });
 const totals=div('nb-footnote',L('Ukupno glasova','Total votes')+' · '+sum);
 if(x.my_choice)totals.append(elem('span','nb-own',icon('check'),L('Tvoj glas','Your vote')));
 box.append(totals);return box;
}
function mount({host,L,rpc,stamp,refresh,vote,manage}){
 const staff=!!manage,root=div('nb-board'),tabs=div('nb-tabs'),list=div('nb-list'),nav=div('nb-nav');
 const topic=elem('select','nb-control'),search=elem('input','nb-control');
 topic.setAttribute('aria-label',L('Tema','Topic'));
 for(const [v,t] of [['',L('Sve teme','All topics')],...topics(L)])topic.add(new Option(t,v));
 search.type='search';search.placeholder=L('Pretraži objave','Search notices');search.maxLength=100;search.setAttribute('aria-label',search.placeholder);
 let filter='all',offset=0,postId=!staff&&/^#objava-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(location.hash)?location.hash.slice(8):null;
 let serial=0,signature='',debounce,deadline,watchPolls=false,live=()=>false;
 const drafts=new Map(),buttons=new Map();
 const normal=div('nb-tools',tabs,topic,elem('label','nb-search',icon('search'),search));
 const back=button('nb-secondary',L('Sve objave','All posts'),()=>{
  history.replaceState(null,'',location.pathname+location.search); postId=null;normal.hidden=false;back.hidden=true;reset();
 },'arrow');
 back.classList.add('nb-back');normal.hidden=!!postId;back.hidden=!postId;
 root.append(normal,back,list,nav);host.append(root);
 const active=()=>root.isConnected&&live();
 const status=msg=>div('nb-empty',msg);
 function reset(delay=0){
  offset=0;clearTimeout(debounce);
  const n=++serial;
  debounce=setTimeout(()=>{if(n===serial&&root.isConnected)refresh();},delay);
 }
 for(const [v,t] of [['all',L('Sve','All')],['important',L('Važno','Important')],['polls',L('Ankete','Polls')]]){
  const b=button('nb-tab',t,()=>{
   if(filter===v)return;
   filter=v;for(const [k,a] of buttons)a.setAttribute('aria-pressed',String(k===v));reset();
  },v==='all'?null:v);
  b.setAttribute('aria-pressed',String(v===filter));tabs.append(b);buttons.set(v,b);
 }
 topic.onchange=()=>reset();search.oninput=()=>reset(310);
 function ballot(x,opts){
  const form=elem('form','nb-votes'),fieldset=elem('fieldset','nb-options');
  fieldset.setAttribute('aria-label',title(x,L));
  const send=elem('button','nb-primary',L('Glasaj','Vote'));send.type='submit';send.disabled=!drafts.has(x.id);
  opts.forEach((t,i)=>{
   const r=elem('input','');r.type='radio';r.name='option';r.value=i+1;r.checked=drafts.get(x.id)===i+1;
   r.onchange=()=>{drafts.set(x.id,i+1);send.disabled=false;};
   fieldset.append(elem('label','nb-option',r,elem('span','',t)));
  });
  form.append(fieldset,div('nb-vote-end',elem('small','',L('Jedan glas. Rezultati nakon glasanja ili završetka ankete.','One vote. Results appear after voting or when the poll ends.')),send));
  form.onsubmit=async e=>{
   e.preventDefault();const choice=drafts.get(x.id);if(!active()||!choice||send.disabled||fieldset.disabled)return;
   fieldset.disabled=true;
   try{await vote(send,x.id,choice);}finally{fieldset.disabled=false;}
  };
  return form;
 }
 function post(x){
  const head=div('nb-tags',badge(x,L),x.important?pin(L):null);
  const poll=!!x.poll_until;
  if(poll)head.append(elem('span','nb-type',icon('polls'),L('Anketa','Poll')));
  head.append(elem('time','nb-time',stamp(x.published_at)));
  const article=elem('article','nb-post'+(x.important?' nb-important':''),head,elem('h2','nb-title',title(x,L)));
  article.dataset.post=x.id;
  const msg=body(x,L);
  if(msg&&(!poll||msg!==title(x,L)))article.append(elem('p','nb-body',msg));
  if(poll){
   const opts=L(x.poll_choices,x.poll_choices_en||x.poll_choices);
   if(x.ended||x.my_choice)drafts.delete(x.id);
   article.append(div('nb-end'+(x.ended?' nb-ended':''),icon('clock'),(x.ended?L('Završeno','Closed'):L('Glasanje do','Vote by'))+' · '+stamp(x.poll_closed_at||x.poll_until)));
   if(Array.isArray(x.counts))article.append(results(x,opts,L));
   else if(!staff&&!x.ended)article.append(ballot(x,opts));
  }
  if(staff)article.append(manage(x));
  return article;
 }
 function page(n){offset=n;refresh();root.scrollIntoView({block:'start'});}
 function draw(data){
  const sig=JSON.stringify([data.items,data.more,offset,postId]);
  if(signature===sig)return;
  signature=sig;
  const focused=document.activeElement,was=focused?.closest('.nb-post');
  const focusId=was?.dataset.post,index=was?Array.from(was.querySelectorAll('button,input')).indexOf(focused):-1;
  nav.replaceChildren();list.replaceChildren(...data.items.map(post));
  if(!data.items.length){
   list.append(status(postId?L('Ova objava više nije dostupna.','This post is no longer available.'):L('Nema objava za ovaj odabir.','No posts match your selection.')));
  }
  if(offset||data.more){
   const prev=button('nb-secondary',L('Prethodna','Previous'),()=>page(offset-10)),next=button('nb-secondary',L('Sljedeća','Next'),()=>page(offset+10));
   prev.disabled=!offset;next.disabled=!data.more;
   nav.append(prev,elem('small','',L('Stranica ','Page ')+(offset/10+1)),next);
  }
  if(focusId&&index>=0)Array.from(list.children).find(a=>a.dataset.post===focusId)?.querySelectorAll('button,input')[index]?.focus({preventScroll:true});
 }
 return async(valid,changes)=>{
  live=valid;
  if(changes?.has('polls')){
   // One trailing refresh for each server window, even if two windows overlap on a slow client.
   if(watchPolls)setTimeout(()=>{if(active()&&watchPolls)refresh();},5100+Math.random()*800);
   if(changes.size===1&&signature)return;
  }
  const n=++serial;
  const args={p_filter:filter,p_search:search.value.trim(),p_topic:topic.value||null,p_offset:offset,p_id:postId};
  list.setAttribute('aria-busy','true');
  const r=await rpc('igk_board_page',args);
  if(n!==serial||!valid()||!root.isConnected)return;
  list.removeAttribute('aria-busy');
  if(r.error||!Array.isArray(r.data?.items)){
   signature='';nav.replaceChildren();list.replaceChildren(div('nb-empty',L('Objave se trenutačno ne mogu učitati.','Notices are currently unavailable.'),button('nb-secondary',L('Pokušaj ponovno','Try again'),refresh)));return;
  }
  const data=r.data;
  if(!data.items.length&&offset>0){offset-=10;setTimeout(()=>{if(active())refresh();},0);return;}
  draw(data);clearTimeout(deadline);
  const next=Math.min(...data.items.filter(x=>x.poll_until&&!x.ended).map(x=>Date.parse(x.poll_until)));
  watchPolls=Number.isFinite(next);
  if(watchPolls){
   const remaining=Math.max(0,next-Date.parse(data.server_time));
   deadline=setTimeout(()=>{if(active())refresh();},remaining+100+Math.random()*900);
  }
 };
}
function staffPage({host,bar,L,rpc,stamp,reload,action,modal,field,input,choices,check,submit,confirmOp}){
 function compose(poll){
  const m=modal(poll?L('Nova anketa','New poll'):L('Nova objava','New post'),L('Objava će biti vidljiva studentima IGK-a. Obavijesti primaju prema svojim postavkama.','Visible to IGK residents. Notifications follow individual preferences.'));
  if(!m)return;
  m.d.classList.add('nb-compose');
  m.content.addEventListener('input',()=>{if(!m.foot.querySelector('.d-primary:disabled'))m.error.textContent='';});
  const topic=choices(topics(L),'general'),duration=choices([[1,L('1 sat','1 hour')],[6,L('6 sati','6 hours')],[24,L('24 sata','24 hours')],[72,L('3 dana','3 days')],[168,L('7 dana','7 days')]],'24');
  const important=check(L('Važno · istakni na vrhu ploče','Important · pin to the top'));
  const h=input(),b=input('textarea','',1200),e=input(),f=input('textarea','',1200);
  const fields=div(poll?'nb-pair':'nb-single',field(L('Tema','Topic'),topic));
  if(poll)fields.append(field(L('Trajanje glasanja','Voting period'),duration));
  const titleLabel=poll?L('Pitanje','Question in Croatian'):L('Naslov','Title in Croatian');
  m.content.append(fields,field(titleLabel,h),field(poll?L('Opis (neobavezno)','Description in Croatian (optional)'):L('Tekst objave','Message in Croatian'),b));
  const extra=elem('details','d-extra',elem('summary','',L('Prijevod na engleski (neobavezno)','English translation (optional)')));
  const translations=div('d-stack',field(poll?'Question':'Title',e),field(poll?'Description (optional)':'Message',f));
  const options=div('nb-edit'),enOptions=div('nb-edit'),items=[];
  const add=button('nb-secondary',L('Dodaj odgovor','Add option'),()=>append(true),'plus');
  function layout(){
   options.replaceChildren();enOptions.replaceChildren();
   items.forEach((v,i)=>{
    const label=L('Odgovor ','Answer ')+(i+1),remove=button('nb-remove','',()=>{
     items.splice(i,1);layout();items[Math.min(items.length-1,i)].hr.focus();
    },'close');
    remove.setAttribute('aria-label',L('Ukloni odgovor ','Remove answer ')+(i+1));remove.hidden=items.length<=2;
    v.hr.placeholder=label;v.hr.setAttribute('aria-label',label);
    v.en.placeholder='Option '+(i+1);v.en.setAttribute('aria-label',v.en.placeholder);
    options.append(div('nb-answer-row',elem('b','',i+1),v.hr,remove));enOptions.append(v.en);
   });
   add.hidden=items.length>=6;
  }
  function append(focus){
   if(items.length>=6)return;
   const obj={hr:input('text','',80),en:input('text','',80)};items.push(obj);layout();if(focus){obj.hr.focus({preventScroll:true});obj.hr.scrollIntoView({block:'nearest'});}
  }
  if(poll){
   append();append();
   const label=elem('strong','nb-edit-label',L('Odgovori','Options'),elem('small','','2 – 6'));
   m.content.append(div('nb-editor',label,options,add));
   translations.append(enOptions);
  }
  extra.append(translations);
  const confirm=check(L('Provjerio/la sam sadržaj prije objave.','I reviewed this post before publishing.'));
  m.content.append(extra,important.node,confirm.node);
  const clean=v=>v.value.trim().replace(/\s+/g,' ');
  const valid=a=>a.every(Boolean)&&new Set(a.map(t=>t.toLocaleLowerCase('hr'))).size===a.length;
  submit(m,poll?L('Objavi anketu','Publish poll'):L('Objavi','Publish'),()=>{
   const hr=h.value.trim(),msg=b.value.trim(),en=e.value.trim(),msgEn=f.value.trim();
   const a=items.map(v=>clean(v.hr)),t=items.map(v=>clean(v.en));
   const bilingual=!!(en||msgEn||t.some(Boolean));
   if(!hr||(!poll&&!msg))return poll?L('Upiši pitanje.','Enter a question.'):L('Upiši naslov i tekst.','Enter a title and a message.');
   if(poll&&!valid(a))return L('Upiši različite odgovore u sva polja.','Fill in all options with different answers.');
   if(bilingual&&(!en||(!poll&&!msgEn)||(poll&&!valid(t)))){
    extra.open=true;return L('Dovrši engleski prijevod ili isprazni sva engleska polja.','Complete the English version or clear all English fields.');
   }
   if(!confirm.x.checked)return L('Potvrdi da je sadržaj spreman za objavu.','Confirm that the post is ready.');
   return {name:'igk_board_publish',args:{p_title_hr:hr,p_body_hr:msg||hr,p_title_en:en||null,p_body_en:msgEn||en||null,p_important:important.x.checked,
    p_topic:topic.value,p_choices:poll?a:null,p_choices_en:poll&&bilingual?t:null,p_hours:poll?Number(duration.value):null},
    done:poll?L('Anketa je objavljena.','Poll published.'):L('Objavljeno.','Published.')};
  });
  h.focus();
 }
 const newPoll=action(L('Nova anketa','New poll'),()=>compose(true));newPoll.prepend(icon('polls'));
 bar.append(newPoll,action(L('Nova objava','New post'),()=>compose(false),true,'plus'));
 function manage(x){
  const actions=div('nb-moderate');
  if(x.poll_until&&!x.ended)actions.append(action(L('Završi anketu','End poll'),()=>confirmOp(L('Završi glasanje?','Close voting?'),title(x,L)+' · '+L('Rezultati će biti vidljivi svim studentima IGK-a. Glasanje se ne može ponovo otvoriti.','All IGK residents will see the results. Voting cannot be reopened.'),L('Završi anketu','End poll'),{name:'igk_board_close',args:{p_id:x.id}})));
  actions.append(action(L('Povuci objavu','Withdraw post'),()=>confirmOp(L('Povuci objavu?','Withdraw post?'),title(x,L)+' · '+L('Objava će nestati s ploče. Već poslane obavijesti ostaju.','The post will disappear. Sent notifications remain.'),L('Povuci objavu','Withdraw post'),{name:'withdraw_announcement',args:{p_id:x.id}})));
  return actions;
 }
 return mount({host,L,rpc,stamp,manage,refresh:()=>reload('board')});
}
window.DormsyBoard=Object.freeze({mount,summary,staffPage});
})();
