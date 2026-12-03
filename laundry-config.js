/* Independent policies; pending machines can display/cancel LEGACY local records only.
   30-minute slot length in pending mode is the V1.34 storage format, NOT a residence rule. */
(()=>{'use strict';const site=window.DORM_SITE,P=window.DORM_RESIDENCES;
function make(module,storageName){const rules=P.activity(module).rules,storageKey=site.key(storageName),canBook=P.allows(module);let machines=rules.machines?.slice()||[];
if(!canBook){try{const old=JSON.parse(localStorage.getItem(storageKey)||'{}');machines=[...new Set([...(old.records||[]),...(old.outages||[])].map(r=>r.machine).filter(n=>Number.isInteger(n)&&n>0))].sort((a,b)=>a-b);}catch{}}
return {machines,startHour:rules.startHour??0,endHour:rules.endHour??24,slotMinutes:rules.slotMinutes??30,bookingDays:rules.bookingDays??0,maxSlotsPerMachinePerDay:rules.maxSlotsPerMachinePerDay??0,timeZone:'Europe/Zagreb',storageKey,canBook,priceCents:site.trsat&&!canBook?P.base.activities[module].rules.priceCents:rules.priceCents,priceUnit:site.trsat&&!canBook?'cycle':rules.priceUnit||"cycle"};}
window.LAUNDRY_CONFIG=make('laundry','dom-app-laundry-v2');window.DRYER_CONFIG=make('dryers','dom-app-dryers-v1');
})();
