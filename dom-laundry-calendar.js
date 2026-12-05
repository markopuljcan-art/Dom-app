/* V2.2.6: local iCalendar export of actual authenticated laundry reservations.
   No remote calendar access, tracking, credentials or automatic bookings. */
(()=>{'use strict';
 const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
 const start=x=>Date.parse(x.starts_at),length=1800000;
 function valid(x){return x?.activity_code==='laundry'&&x.cancelled_at==null&&uuid(x.id)&&Number.isInteger(x.machine_number)&&x.machine_number>=1&&x.machine_number<=5&&/^\d{4}-\d{2}-\d{2}$/.test(x.booking_date)&&Number.isInteger(x.slot_minute)&&x.slot_minute>=0&&x.slot_minute<=1410&&x.slot_minute%30===0&&Number.isFinite(start(x));}
 function runs(rows){
  if(!Array.isArray(rows)||rows.some(x=>!valid(x)))throw Error('INVALID_LAUNDRY_RESERVATIONS');
  const groups=new Map(),seen=new Set();
  for(const x of rows){if(seen.has(x.id))throw Error('DUPLICATE_RESERVATION');seen.add(x.id);const k=x.booking_date+'|'+x.machine_number;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x);}
  const result=[];
  for(const group of groups.values()){
   let current=null;
   for(const x of group.slice().sort((a,b)=>start(a)-start(b))){const t=start(x);if(current&&t<current.endAt)throw Error('OVERLAPPING_RESERVATIONS');if(current&&t===current.endAt){current.slots.push(x);current.endAt=t+length;}else{current={machine:x.machine_number,date:x.booking_date,startAt:t,endAt:t+length,slots:[x]};result.push(current);}}
  }
  return result.sort((a,b)=>a.startAt-b.startAt||a.machine-b.machine);
 }
 const utc=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 function createEvent(rows,english=false,now=Date.now()){
  const group=runs(rows);if(group.length!==1)throw Error('SELECT_ONE_CONTIGUOUS_BOOKING');const r=group[0];if(r.endAt<=now)throw Error('BOOKING_ENDED');
  const title=english?`Laundry - Machine ${r.machine}`:`Praonica - Perilica ${r.machine}`;
  const text=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Dom App//Laundry bookings//HR','CALSCALE:GREGORIAN','BEGIN:VEVENT',`UID:${r.slots[0].id}@dom-app.local`,`DTSTAMP:${utc(now)}`,`DTSTART:${utc(r.startAt)}`,`DTEND:${utc(r.endAt)}`,`SUMMARY:${title}`,`LOCATION:${english?'IGK student residence':'Studentski dom IGK'}`,'STATUS:CONFIRMED','END:VEVENT','END:VCALENDAR',''].join('\r\n');
  return {text,filename:`dom-app-perilica-${r.machine}-${r.date}-${utc(r.startAt).slice(9,13)}Z.ics`};
 }
 function download(rows,english=false){
  const event=createEvent(rows,english),url=URL.createObjectURL(new Blob([event.text],{type:'text/calendar;charset=utf-8'})),a=document.createElement('a');
  a.href=url;a.download=event.filename;a.hidden=true;document.body.append(a);
  try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
 }
 window.DomLaundryCalendar=Object.freeze({runs,createEvent,download});
})();
