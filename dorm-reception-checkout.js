/* V1.34: shared search-only demo student selection and compact checkout form. */
(()=>{'use strict';
const I=window.DORM_I18N,R=window.DORM_RECORDS;if(!I||!R)return;
const L=(hr,en)=>window.DORM_SITE.copy(I.language()==='en'?en:hr,I.language());
const el=(tag,cls,txt)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(txt!==undefined)a.textContent=txt;return a;};
const btn=(txt,fn,cls='dc-btn')=>{const b=el('button',cls,txt);b.type='button';b.addEventListener('click',fn);return b;};
const normalize=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const validId=v=>/^[A-Za-z0-9_-]{1,32}$/.test(v);
const card=id=>id==='demo-student'?'DEMO-001':id;
function people(){try{return R.snapshot().people.filter(p=>validId(card(p.id))).map(p=>({...p,card:card(p.id)}));}catch{return [];}}
function personLabel(id){const c=card(id),p=people().find(x=>x.card.toUpperCase()===String(c).toUpperCase());return p?.name?`${p.name} · ${c}`:c;}
function pickStudent(input){
 const wrap=el('div','rc-student-picker'),lab=el('label','dc-field',L('1. Pronađi studenta','1. Find a student')),search=el('input');
 search.type='search';search.placeholder=L('Ime i prezime ili broj domske iskaznice','Full name or residence card number');search.autocomplete='off';search.setAttribute('aria-label',search.placeholder);lab.append(search);input.type='hidden';input.required=false;input.value='';
 const results=el('div','rc-results rc-search-results'),selected=el('div','rc-selected'),hint=el('p','rc-search-note');results.hidden=selected.hidden=hint.hidden=true;results.setAttribute('aria-label',L('Rezultati pretraživanja','Search results'));hint.setAttribute('role','status');
 let hits={matches:[],total:0,exact:null};
 const info=p=>[p.card,p.pavilion?L('Paviljon ','Pavilion ')+p.pavilion:'',p.room?L('Soba ','Room ')+p.room:''].filter(Boolean).join(' · ');
 function choose(p){input.value=p.card;search.value='';lab.hidden=true;results.hidden=hint.hidden=true;results.replaceChildren();selected.hidden=false;selected.replaceChildren();const copy=el('div','rc-copy');copy.append(el('strong','',p.name||p.card),el('small','',info(p)));selected.append(copy,btn(L('Promijeni','Change'),()=>{input.value='';selected.hidden=true;selected.replaceChildren();lab.hidden=false;draw();input.dispatchEvent(new Event('change',{bubbles:true}));search.focus();}));input.dispatchEvent(new Event('change',{bubbles:true}));}
 function draw(){results.replaceChildren();const q=R.searchText(search.value);hits=R.findPeople(search.value,people(),{checkout:true});results.hidden=!hits.matches.length;hint.hidden=!q;hint.replaceChildren();if(!q)return;
  if(!hits.matches.length){hint.textContent=q.length<2?L('Upiši barem dva znaka ili cijeli broj iskaznice.','Enter at least two characters or a full card number.'):L('Student nije pronađen. Provjeri upis ili evidenciju studenata.','Student not found. Check the entry or student records.');return;}
  for(const p of hits.matches){const b=btn('',()=>choose(p),'rc-person rc-search-row');const copy=el('div','rc-copy');copy.append(el('strong','',p.name||p.card),el('small','',info(p)));b.append(copy,el('span','dorm-arrow dorm-arrow-right'));results.append(b);}
  hint.textContent=hits.total>hits.matches.length?L(`Prikazano ${hits.matches.length} od ${hits.total} rezultata. Suzi pretragu.`,`Showing ${hits.matches.length} of ${hits.total} results. Refine your search.`):L(`${hits.total} rezultata`,`${hits.total} results`);
 }
 search.addEventListener('input',draw);search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(hits.exact||hits.total===1)choose(hits.exact||hits.matches[0]);}else if(e.key==='Escape'){search.value='';draw();}});wrap.append(lab,input,selected,results,hint);draw();return {element:wrap,value:()=>input.value};
}
function pickItems(items,{name,art}){const wrap=el('div','rc-items'),lab=el('label','dc-field',L('2. Odaberi predmete','2. Select items')),search=el('input');search.type='search';search.placeholder=L('Pretraži dostupne predmete…','Search available items…');lab.append(search);const list=el('div','rc-item-list'),summary=el('div','rc-cart'),counts=new Map();let view=[];
 const get=()=>Array.from(counts,([item,quantity])=>({item,quantity})).filter(x=>x.quantity>0);
 function set(a,n){const q=Math.max(0,Math.min(a.free,n));if(q)counts.set(a.id,q);else counts.delete(a.id);draw();wrap.dispatchEvent(new Event('change',{bubbles:true}));}
 function draw(){const q=normalize(search.value);view=items.filter(a=>a.free>0&&(normalize(a.hr+' '+a.en).includes(q)));list.replaceChildren();for(const a of view){const r=el('div','rc-item-row'),copy=el('div','rc-copy'),n=counts.get(a.id)||0;copy.append(el('strong','',name(a)),el('small','',L(`${a.free} dostupno`,`${a.free} available`)));r.append(art(a),copy);if(n){const ctr=el('div','rc-qty'),minus=btn('−',()=>set(a,n-1)),plus=btn('+',()=>set(a,n+1));minus.setAttribute('aria-label',L('Smanji količinu: ','Decrease quantity: ')+name(a));plus.setAttribute('aria-label',L('Povećaj količinu: ','Increase quantity: ')+name(a));plus.disabled=n>=a.free;ctr.append(minus,el('strong','',String(n)),plus);r.append(ctr);}else{const b=btn(L('Dodaj','Add')+' +',()=>set(a,1));b.setAttribute('aria-label',L('Dodaj ','Add ')+name(a));r.append(b);}list.append(r);}if(!view.length)list.append(el('p','',L('Nema dostupnih predmeta za ovaj upit.','No available items match this search.')));summary.replaceChildren();const chosen=get();summary.hidden=!chosen.length;if(chosen.length){summary.append(el('strong','',L('Odabrano za posudbu','Selected for checkout')));for(const x of chosen){const a=items.find(a=>a.id===x.item),row=el('div','rc-cart-row');row.append(el('span','',`${x.quantity} × ${name(a)}`),btn(L('Ukloni','Remove'),()=>set(a,0)));summary.append(row);}}}
 search.addEventListener('input',draw);wrap.append(lab,list,summary);draw();return {element:wrap,selection:get};
}
function fold(title,...children){const d=el('details','rc-fold'),s=el('summary','',title);d.append(s,...children);return d;}
function bindSubmit(form,submit,student,items){const update=()=>{submit.disabled=!student.value()||(items&&!items.selection().length);};form.addEventListener('change',update);update();}
window.DORM_CHECKOUT={pickStudent,pickItems,personLabel,fold,bindSubmit};
})();
