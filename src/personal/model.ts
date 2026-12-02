// Local, manually recorded data only. No phone numbers, order IDs, inferred activations or telemetry.
export const LEDGER_KEY="bliic:personal-ledger:v1";
export const MAX_PACKAGES=100, MAX_READINGS=60, MAX_BYTES=512000;
export type Reading={day:string;remainingGb:number};
export type Entry={profileId?:string;id:string;name:string;operator:string;price:number;purchasedOn:string;activatedOn:string;expiresOn:string;initialGb:number|null;readings:Reading[];closedOn:string|null;finalGb:number|null};
export const DEFAULT_PROFILE="personal", MAX_PROFILES=8;
export type PersonalProfile={id:string;name:string;monthlyBudget:number|null};
export type Ledger={version:1;entries:Entry[]}|{version:2;entries:Entry[];profiles:PersonalProfile[]};
export const emptyLedger=():Ledger=>({version:1,entries:[]});
const DAY=86400000;
export function dayNumber(day:unknown):number|null{
  if(typeof day!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(day))return null;
  const n=Date.parse(day+"T00:00:00Z");
  return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===day?n/DAY:null;
}
export function localDay(now=new Date()):string{
  return [now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
}
export const validGb=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=100000;
const validText=(v:unknown,max:number):v is string=>typeof v==="string"&&v.trim().length>0&&v.length<=max;
const validPrice=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=1000000000;
const validId=(v:unknown):v is string=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,64}$/.test(v);
export const entryProfile=(entry:Entry)=>entry.profileId??DEFAULT_PROFILE;
export function profilesOf(ledger:Ledger,defaultBudget:number|null=null):PersonalProfile[]{
  return [{id:DEFAULT_PROFILE,name:"Pribadi",monthlyBudget:defaultBudget},...(ledger.version===2?ledger.profiles:[])];
}
function validateProfile(raw:unknown):PersonalProfile|null{
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
  const p=raw as Record<string,unknown>;
  if(!validId(p.id)||p.id===DEFAULT_PROFILE||p.id==="all"||!validText(p.name,64)||
    (p.monthlyBudget!==null&&!validPrice(p.monthlyBudget)))return null;
  return {id:p.id,name:p.name.trim(),monthlyBudget:p.monthlyBudget as number|null};
}
export function savePersonalProfile(ledger:Ledger,raw:PersonalProfile):Ledger|null{
  const p=validateProfile(raw);if(!p)return null;
  const profiles=ledger.version===2?ledger.profiles:[];
  const existing=profiles.some(x=>x.id===p.id);
  if(!existing&&profiles.length>=MAX_PROFILES-1)return null;
  return {version:2,entries:ledger.entries,profiles:existing?profiles.map(x=>x.id===p.id?p:x):[...profiles,p]};
}
export function removePersonalProfile(ledger:Ledger,id:string):Ledger|null{
  if(ledger.version!==2||!ledger.profiles.some(p=>p.id===id)||ledger.entries.some(e=>entryProfile(e)===id))return null;
  return {...ledger,profiles:ledger.profiles.filter(p=>p.id!==id)};
}
export function scopedLedger(ledger:Ledger,id:string):Ledger{
  return {...ledger,entries:id==="all"?ledger.entries:ledger.entries.filter(e=>entryProfile(e)===id)};
}
export function householdBudget(ledger:Ledger,defaultBudget:number|null):number|null{
  const profiles=profilesOf(ledger,defaultBudget);
  return profiles.every(p=>p.monthlyBudget!==null)?profiles.reduce((s,p)=>s+p.monthlyBudget!,0):null;
}
export function validateEntry(raw:unknown,today:string):Entry|null{
  if(!raw||typeof raw!=="object"||Array.isArray(raw)||dayNumber(today)===null)return null;
  const e=raw as Record<string,unknown>;
  if((e.profileId!==undefined&&!validId(e.profileId))||!validId(e.id)||!validText(e.name,120)||!validText(e.operator,64)||!validPrice(e.price)||
     typeof e.purchasedOn!=="string"||typeof e.activatedOn!=="string"||typeof e.expiresOn!=="string"||
     dayNumber(e.purchasedOn)===null||dayNumber(e.activatedOn)===null||dayNumber(e.expiresOn)===null||
     e.purchasedOn>e.activatedOn||e.activatedOn>today||e.expiresOn<=e.activatedOn||
     (e.initialGb!==null&&(!validGb(e.initialGb)||e.initialGb===0))||
     !Array.isArray(e.readings)||e.readings.length>MAX_READINGS)return null;
  const readings:Reading[]=[];
  let previousDay:string|null=null, previousGb=e.initialGb as number|null;
  for(const rawReading of e.readings){
    if(!rawReading||typeof rawReading!=="object")return null;
    const r=rawReading as Record<string,unknown>;
    if(typeof r.day!=="string"||dayNumber(r.day)===null||r.day<e.activatedOn||r.day>=e.expiresOn||r.day>today||
      (previousDay!==null&&r.day<=previousDay)||!validGb(r.remainingGb)||(previousGb!==null&&r.remainingGb>previousGb))return null;
    readings.push({day:r.day,remainingGb:r.remainingGb});
    previousDay=r.day;previousGb=r.remainingGb;
  }
  if(e.closedOn!==null&&(typeof e.closedOn!=="string"||dayNumber(e.closedOn)===null||e.closedOn<e.activatedOn||e.closedOn>e.expiresOn||e.closedOn>today||
     (previousDay!==null&&e.closedOn<previousDay)))return null;
  if(e.finalGb!==null&&(e.closedOn===null||!validGb(e.finalGb)||(previousGb!==null&&e.finalGb>previousGb)))return null;
  return {...(typeof e.profileId==="string"?{profileId:e.profileId}:{}),id:e.id,name:e.name.trim(),operator:e.operator.trim(),price:e.price,purchasedOn:e.purchasedOn,activatedOn:e.activatedOn,expiresOn:e.expiresOn,initialGb:e.initialGb as number|null,readings,closedOn:e.closedOn as string|null,finalGb:e.finalGb as number|null};
}
export function decodeLedger(raw:string|null,today:string):Ledger|null{
  if(raw===null)return emptyLedger();
  if(raw.length>MAX_BYTES)return null;
  try{
    const o=JSON.parse(raw);
    if(!o||(o.version!==1&&o.version!==2)||!Array.isArray(o.entries)||o.entries.length>MAX_PACKAGES)return null;
    const profiles:PersonalProfile[]=[],profileIds=new Set<string>([DEFAULT_PROFILE]);
    if(o.version===2){
      if(!Array.isArray(o.profiles)||o.profiles.length>=MAX_PROFILES)return null;
      for(const value of o.profiles){const p=validateProfile(value);if(!p||profileIds.has(p.id))return null;profiles.push(p);profileIds.add(p.id);}
    }else if(o.profiles!==undefined)return null;
    const entries:Entry[]=[],seen=new Set<string>();
    for(const value of o.entries){
      const e=validateEntry(value,today);
      if(!e||seen.has(e.id)||!profileIds.has(entryProfile(e))||(o.version===1&&e.profileId!==undefined))return null;
      entries.push(e);seen.add(e.id);
    }
    return o.version===2?{version:2,entries,profiles}:{version:1,entries};
  }catch{return null;}
}
export function addEntry(ledger:Ledger,entry:Entry,today:string):Ledger|null{
  if(ledger.entries.length>=MAX_PACKAGES||ledger.entries.some(e=>e.id===entry.id))return null;
  const e=validateEntry(entry,today);
  return e&&profilesOf(ledger).some(p=>p.id===entryProfile(e))&&(ledger.version===2||e.profileId===undefined)?{...ledger,entries:[e,...ledger.entries]}:null;
}
export function addReading(ledger:Ledger,id:string,reading:Reading,today:string):Ledger|null{
  const current=ledger.entries.find(e=>e.id===id);
  if(!current||current.closedOn!==null||current.readings.length>=MAX_READINGS)return null;
  const updated=validateEntry({...current,readings:[...current.readings,reading]},today);
  return updated?{...ledger,entries:ledger.entries.map(e=>e.id===id?updated:e)}:null;
}
export function closeEntry(ledger:Ledger,id:string,closedOn:string,finalGb:number|null,today:string):Ledger|null{
  const current=ledger.entries.find(e=>e.id===id);
  if(!current||current.closedOn!==null)return null;
  const updated=validateEntry({...current,closedOn,finalGb},today);
  return updated?{...ledger,entries:ledger.entries.map(e=>e.id===id?updated:e)}:null;
}
export function packageStatus(e:Entry,today:string):"active"|"expired"|"closed"{
  return e.closedOn!==null?"closed":today>=e.expiresOn?"expired":"active";
}
export function expenseSummary(ledger:Ledger,month:string,budget:number|null){
  const entries=ledger.entries.filter(e=>e.purchasedOn.startsWith(month+"-"));
  const total=entries.reduce((s,e)=>s+e.price,0);
  return {total,count:entries.length,remaining:budget===null?null:budget-total};
}
export function forecast(e:Entry,today:string){
  if(packageStatus(e,today)!=="active"||e.readings.length<2)return null;
  const last=e.readings.at(-1)!,first=e.readings[0];
  const elapsed=dayNumber(last.day)!-dayNumber(first.day)!;
  const age=dayNumber(today)!-dayNumber(last.day)!;
  const used=first.remainingGb-last.remainingGb;
  if(elapsed<=0||age<0||age>7||used<=0)return null;
  const rate=used/elapsed;
  const projectedDays=Math.max(0,last.remainingGb/rate-age);
  if(!Number.isFinite(rate)||rate<=0||!Number.isFinite(projectedDays))return null;
  const validityDays=dayNumber(e.expiresOn)!-dayNumber(today)!;
  return {rate,projectedDays,validityDays,limitedBy:projectedDays<validityDays?"quota":projectedDays>validityDays?"validity":"both",from:first.day,to:last.day};
}
/** No extrapolation into expense history: final usage economics require confirmed initial and closing quota. */
export function finalEconomics(e:Entry){
  if(e.closedOn===null||e.initialGb===null||e.finalGb===null)return null;
  const used=e.initialGb-e.finalGb;
  const rate=used>0?e.price/used:null;
  return {usedGb:used,remainingGb:e.finalGb,costPerUsedGb:rate!==null&&Number.isFinite(rate)?rate:null,unusedAtExpiryGb:e.closedOn===e.expiresOn?e.finalGb:null};
}

/** Cohort by purchase month; show coverage instead of averaging incomparable or unknown unit costs. */
export function historicalEconomics(ledger:Ledger,month:string){
  const entries=ledger.entries.filter(e=>e.purchasedOn.startsWith(month+"-"));
  let known=0,cost=0,used=0,initial=0,expiryKnown=0,unused=0;
  for(const e of entries){
    const economics=finalEconomics(e);
    if(!economics)continue;
    known++;cost+=e.price;used+=economics.usedGb;initial+=e.initialGb!;
    if(economics.unusedAtExpiryGb!==null){expiryKnown++;unused+=economics.unusedAtExpiryGb;}
  }
  const rate=used>0?cost/used:null;
  return {count:entries.length,known,cost,used,initial,expiryKnown,unused,
    weightedCost:rate!==null&&Number.isFinite(rate)?rate:null,utilization:initial>0?used/initial:null};
}
