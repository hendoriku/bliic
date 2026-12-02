import test from "node:test";
import assert from "node:assert/strict";
import { addEntry,addReading,closeEntry,decodeLedger,dayNumber,emptyLedger,expenseSummary,finalEconomics,forecast,packageStatus,validateEntry,MAX_PACKAGES,type Entry } from "./model.ts";
const today="2026-12-02";
const entry:Entry={id:"a",name:"Paket A",operator:"XL",price:60000,purchasedOn:"2026-11-20",activatedOn:"2026-11-21",expiresOn:"2026-12-21",initialGb:40,readings:[],closedOn:null,finalGb:null};
const ledger=addEntry(emptyLedger(),entry,today)!;
test("strict calendar and exclusive expiry",()=>{assert.equal(dayNumber("2026-02-30"),null);assert.equal(dayNumber("2024-02-29")!==null,true);assert.equal(packageStatus(entry,"2026-12-21"),"expired");});
test("manual purchase ledger validates date, price and quota",()=>{for(const p of [{price:-1},{price:1.5},{purchasedOn:"2026-12-03"},{expiresOn:entry.activatedOn},{initialGb:0},{name:" "},{activatedOn:"2026-12-03"}])assert.equal(validateEntry({...entry,...p},today),null);});
test("zero price is allowed and unknown quota stays unknown",()=>{assert.equal(validateEntry({...entry,price:0,initialGb:null},today)?.initialGb,null);});
test("expenses use purchase month, not activation month; zero budget retained",()=>{assert.deepEqual(expenseSummary(ledger,"2026-11",0),{total:60000,count:1,remaining:-60000});assert.equal(expenseSummary(ledger,"2026-12",null).total,0);});
test("ledger rejects duplicate IDs, corrupted record and excess records as a whole",()=>{assert.equal(addEntry(ledger,entry,today),null);for(const o of [{version:2,entries:[]},{version:1,entries:[entry,entry]},{version:1,entries:[entry,{...entry,id:"b",price:"100"}]},{version:1,entries:Array.from({length:MAX_PACKAGES+1},(_,i)=>({...entry,id:String(i)}))}])assert.equal(decodeLedger(JSON.stringify(o),today),null);assert.deepEqual(decodeLedger(JSON.stringify(ledger),today),ledger);});
test("observations must be chronological, monotonic, not future or expired",()=>{const l=addReading(ledger,"a",{day:"2026-11-25",remainingGb:30},today)!;for(const r of [{day:"2026-11-25",remainingGb:29},{day:"2026-11-26",remainingGb:31},{day:"2026-12-03",remainingGb:20},{day:"2026-11-20",remainingGb:20}])assert.equal(addReading(l,"a",r,today),null);});
test("forecast uses dated readings and never substitutes catalogue quota",()=>{const l=addReading(addReading(ledger,"a",{day:"2026-11-26",remainingGb:30},today)!,"a",{day:"2026-11-30",remainingGb:22},today)!;const p=forecast(l.entries[0],today)!;assert.equal(p.rate,2);assert.equal(p.projectedDays,9);assert.equal(p.validityDays,19);assert.equal(p.limitedBy,"quota");assert.equal(forecast(entry,today),null);assert.equal(forecast(l.entries[0],"2026-12-08"),null);});
test("flat usage does not fabricate depletion prediction",()=>{const e={...entry,readings:[{day:"2026-11-29",remainingGb:20},{day:"2026-11-30",remainingGb:20}]};assert.equal(forecast(e,today),null);});
test("closing without confirmed final reading has no actual cost or waste",()=>{const l=closeEntry(ledger,"a",today,null,today)!;assert.equal(finalEconomics(l.entries[0]),null);assert.equal(addReading(l,"a",{day:today,remainingGb:1},today),null);});
test("confirmed closing economics distinguish early stop and expiry",()=>{const l=closeEntry(ledger,"a",today,10,today)!;assert.deepEqual(finalEconomics(l.entries[0]),{usedGb:30,remainingGb:10,costPerUsedGb:2000,unusedAtExpiryGb:null});const expired=closeEntry(ledger,"a",entry.expiresOn,10,entry.expiresOn)!;assert.equal(finalEconomics(expired.entries[0])?.unusedAtExpiryGb,10);});
test("zero consumed quota cannot produce unit cost",()=>{const l=closeEntry(ledger,"a",today,40,today)!;assert.equal(finalEconomics(l.entries[0])?.costPerUsedGb,null);});
test("closing cannot increase quota or backdate before latest observation",()=>{const l=addReading(ledger,"a",{day:"2026-11-30",remainingGb:10},today)!;assert.equal(closeEntry(l,"a","2026-11-29",5,today),null);assert.equal(closeEntry(l,"a",today,11,today),null);});

import {historicalEconomics} from "./model.ts";
import {exportLedger,importLedger,storageChanged} from "./backup.ts";
test("weighted historical economics includes only confirmed records and distinguishes coverage",()=>{
  const e1={...entry,closedOn:today,finalGb:10};
  const e2={...entry,id:"b",price:20000,initialGb:10,closedOn:today,finalGb:0};
  const e3={...entry,id:"c",price:100000,closedOn:today,finalGb:null};
  const h=historicalEconomics({version:1,entries:[e1,e2,e3]},"2026-11");
  assert.equal(h.count,3);assert.equal(h.known,2);assert.equal(h.weightedCost,2000);assert.equal(h.utilization,0.8);assert.equal(h.expiryKnown,0);
});
test("history unknown and zero consumption never invent weighted costs",()=>{
  assert.equal(historicalEconomics(ledger,"2026-11").weightedCost,null);
  const closed={...entry,closedOn:today,finalGb:40};
  assert.equal(historicalEconomics({version:1,entries:[closed]},"2026-11").weightedCost,null);
});
test("backup roundtrip strict schema, malformed or oversized input rejected",()=>{
  assert.deepEqual(importLedger(exportLedger(ledger),today),ledger);
  for(const raw of ["","null","{}",JSON.stringify({version:2,entries:[]})," ".repeat(512001),JSON.stringify({version:1,entries:[entry,entry]})])assert.equal(importLedger(raw,today),null);
});
test("storage conflict detection includes deletion and replacement",()=>{
  assert.equal(storageChanged("old","new"),true);assert.equal(storageChanged("old",null),true);assert.equal(storageChanged(null,"new"),true);assert.equal(storageChanged("old","old"),false);assert.equal(storageChanged(undefined,null),false);
});

import {savePersonalProfile,removePersonalProfile,profilesOf,scopedLedger,householdBudget,DEFAULT_PROFILE} from "./model.ts";
test("v1 legacy entries remain personal on explicit profile creation",()=>{
 const v2=savePersonalProfile(ledger,{id:"home",name:"Modem",monthlyBudget:50000})!;
 assert.equal(v2.version,2);assert.deepEqual(scopedLedger(v2,DEFAULT_PROFILE).entries,ledger.entries);
 assert.deepEqual(scopedLedger(v2,"home").entries,[]);
 assert.deepEqual(decodeLedger(JSON.stringify(v2),today),v2);
 assert.equal(householdBudget(v2,100000),150000);assert.equal(householdBudget(v2,null),null);
});
test("profile scopes isolate expenses, edits and reading updates preserve metadata",()=>{
 const v2=savePersonalProfile(ledger,{id:"home",name:"Modem",monthlyBudget:0})!;
 const next=addEntry(v2,{...entry,id:"h",profileId:"home",price:20000},today)!;
 assert.equal(expenseSummary(scopedLedger(next,"home"),"2026-11",0).remaining,-20000);
 assert.equal(expenseSummary(scopedLedger(next,DEFAULT_PROFILE),"2026-11",null).total,60000);
 assert.equal(expenseSummary(scopedLedger(next,"all"),"2026-11",null).total,80000);
 const read=addReading(next,"h",{day:today,remainingGb:10},today)!;
 assert.equal(profilesOf(read)[1].name,"Modem");assert.equal(read.entries[0].profileId,"home");
 assert.equal(removePersonalProfile(next,"home"),null);assert.equal(removePersonalProfile(v2,"home")?.version,2);
});
test("v2 rejects orphan entries, reserved IDs, duplicate profiles and unsupported schema",()=>{
 const p={id:"home",name:"Home",monthlyBudget:null};
 for(const o of [{version:2,entries:[{...entry,profileId:"missing"}],profiles:[p]},{version:2,entries:[],profiles:[p,p]},{version:2,entries:[],profiles:[{...p,id:"personal"}]},{version:1,entries:[{...entry,profileId:"home"}]},{version:3,entries:[]}])assert.equal(decodeLedger(JSON.stringify(o),today),null);
 assert.equal(addEntry(ledger,{...entry,id:"b",profileId:"home"},today),null);
 assert.equal(savePersonalProfile(ledger,{...p,monthlyBudget:-1}),null);
});
test("profile limit, edit and backup retain independent budgets",()=>{
 let l=ledger;
 for(let i=0;i<7;i++)l=savePersonalProfile(l,{id:"p"+i,name:"P"+i,monthlyBudget:10000})!;
 assert.equal(profilesOf(l).length,8);assert.equal(savePersonalProfile(l,{id:"extra",name:"X",monthlyBudget:null}),null);
 l=savePersonalProfile(l,{id:"p0",name:"Edited",monthlyBudget:0})!;
 assert.equal(profilesOf(l)[1].name,"Edited");assert.deepEqual(importLedger(exportLedger(l),today),l);
});

import {recoverableRaw} from "./backup.ts";
test("raw recovery preserves unknown schema without trusting or rewriting bytes",()=>{
 const raw=' {"version":99,"entries":[]} ';
 assert.equal(recoverableRaw(raw),raw);assert.equal(importLedger(raw,today),null);
 assert.equal(recoverableRaw(null),null);assert.equal(recoverableRaw(""),null);assert.equal(recoverableRaw("x".repeat(512001)),null);
});
