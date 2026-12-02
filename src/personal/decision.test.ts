import test from "node:test";
import assert from "node:assert/strict";
import {availableBudget,eligibleRenewalEntry,householdRows,observedDaily,renewalCandidates,renewalSeed} from "./decision.ts";
import type {Entry,Ledger} from "./model.ts";
const today="2026-12-02";
const e=(id:string,extra:Partial<Entry>={}):Entry=>({id,name:id,operator:"XL",price:20000,purchasedOn:"2026-12-01",activatedOn:"2026-11-28",expiresOn:"2026-12-10",initialGb:10,readings:[],closedOn:null,finalGb:null,...extra});
const ledger:Ledger={version:2,profiles:[{id:"home",name:"Modem",monthlyBudget:50000}],entries:[e("a"),e("b",{profileId:"home",price:30000})]};
test("renewal candidates use active records and earliest observed boundary",()=>{
 const exp=e("exp",{expiresOn:"2026-12-04"});
 const quota=e("q",{readings:[{day:"2026-11-29",remainingGb:4},{day:"2026-12-01",remainingGb:2}]});
 const closed=e("closed",{closedOn:today});const expired=e("expired",{expiresOn:today});
 const rows=renewalCandidates({version:1,entries:[exp,quota,closed,expired]},today);
 assert.deepEqual(rows.map(r=>r.entry.id),["q","exp"]);assert.equal(rows[0].nextDays,1);
});
test("observed daily rate requires valid fresh forecast and planner limits",()=>{
 assert.equal(observedDaily(e("x"),today),null);
 const x=e("a",{readings:[{day:"2026-11-29",remainingGb:6},{day:"2026-12-01",remainingGb:2}]});
 assert.equal(observedDaily(x,today),2);assert.equal(observedDaily(x,"2026-12-10"),null);
 const flat=e("a",{readings:[{day:"2026-11-29",remainingGb:2},{day:"2026-12-01",remainingGb:2}]});assert.equal(observedDaily(flat,today),null);
});
test("renewal seed explicit valid inputs, preserves zero cap and no inferred operator",()=>{
 assert.deepEqual(renewalSeed({daily:"2",horizon:"7",budget:"0",operator:"XL"}),{dailyGb:2,horizonDays:7,budget:0,operator:"XL"});
 assert.equal(renewalSeed({daily:"2",horizon:"30",budget:"",operator:""})?.budget,null);
 for(const x of [{daily:""},{daily:"101"},{horizon:"8"},{budget:"-1"}])assert.equal(renewalSeed({daily:"2",horizon:"7",budget:"",operator:"",...x}),null);
});
test("available budget only for current month and known amount",()=>{
 assert.equal(availableBudget(ledger,"2026-12",100000,today),50000);
 assert.equal(availableBudget(ledger,"2026-12",1000,today),0);
 assert.equal(availableBudget(ledger,"2026-11",100000,today),null);
 assert.equal(availableBudget(ledger,"2026-12",null,today),null);
});
test("household rows preserve independent expenses, evidence and unknown budget",()=>{
 const rows=householdRows(ledger,"2026-12",today,null);
 assert.deepEqual(rows.map(r=>[r.spending.total,r.spending.remaining,r.active,r.evidence.known]),[[20000,null,1,0],[30000,20000,1,0]]);
});
test("source cannot cross profile or reference inactive or all-profile entry",()=>{
 assert.equal(eligibleRenewalEntry(ledger,"personal","b",today),null);
 assert.equal(eligibleRenewalEntry(ledger,"all","a",today),null);
 assert.equal(eligibleRenewalEntry(ledger,"home","b",today)?.id,"b");
 assert.equal(eligibleRenewalEntry(ledger,"home","b","2026-12-10"),null);
});
