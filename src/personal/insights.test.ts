import test from "node:test";
import assert from "node:assert/strict";
import {expenseSeries,personalInsights} from "./insights.ts";
import {scopedLedger,type Entry,type Ledger} from "./model.ts";
const today="2026-12-02";
const e=(id:string,purchasedOn:string,price:number,extra:Partial<Entry>={}):Entry=>({id,name:id,operator:"XL",price,purchasedOn,activatedOn:purchasedOn,expiresOn:"2026-12-01",initialGb:40,readings:[],closedOn:null,finalGb:null,...extra});
const l=(entries:Entry[]):Ledger=>({version:1,entries});
test("six calendar months across year boundary; no synthetic spend",()=>{
 const rows=expenseSeries(l([]),"2026-02",today);
 assert.deepEqual(rows.map(r=>r.month),["2025-09","2025-10","2025-11","2025-12","2026-01","2026-02"]);
 assert.ok(rows.every(r=>r.count===0));assert.deepEqual(expenseSeries(l([]),"2026-13",today),[]);
 assert.deepEqual(expenseSeries(l([]),"2027-01",today),[]);
});
test("recorded spend comparison only for completed months with records",()=>{
 const ledger=l([e("a","2026-10-01",20000),e("b","2026-11-01",30000),e("c","2026-12-01",40000,{expiresOn:"2027-01-01"})]);
 assert.deepEqual(personalInsights(ledger,"2026-11",today,null).change,{amount:10000,percent:50});
 assert.equal(personalInsights(ledger,"2026-12",today,null).change,null);
 assert.equal(personalInsights(l([ledger.entries[1]]),"2026-11",today,null).change,null);
 assert.equal(personalInsights(l([e("free","2026-10-01",0),ledger.entries[1]]),"2026-11",today,null).change,null);
});
test("budget gap needs known budget and retains zero budget",()=>{
 const ledger=l([e("a","2026-11-01",30000)]);
 assert.equal(personalInsights(ledger,"2026-11",today,0).budgetGap,30000);
 assert.equal(personalInsights(ledger,"2026-11",today,null).budgetGap,null);
});
test("confirmed unused quota coverage excludes early closure, unknown and open records",()=>{
 const ledger=l([e("a","2026-11-01",10000,{closedOn:"2026-12-01",finalGb:10}),e("b","2026-11-01",10000,{closedOn:"2026-12-01",finalGb:20}),e("c","2026-11-01",10000,{closedOn:"2026-12-01"}),e("d","2026-11-01",10000,{closedOn:"2026-11-30",finalGb:20}),e("e","2026-11-01",10000)]);
 const x=personalInsights(ledger,"2026-11",today,null);
 assert.equal(x.expiryKnown,2);assert.equal(x.expiryTotal,3);assert.equal(x.unused,30);assert.equal(x.unusedShare,0.375);assert.equal(x.highUnused,2);
});
test("attention follows active packages independently of purchase month",()=>{
 const ledger=l([e("expires","2026-11-01",10000,{expiresOn:"2026-12-04"}),e("quota","2026-11-01",10000,{expiresOn:"2026-12-20",readings:[{day:"2026-11-30",remainingGb:4},{day:"2026-12-01",remainingGb:2}]}),e("expired","2026-11-01",10000)]);
 assert.deepEqual(personalInsights(ledger,"2026-12",today,null).attention.map(a=>[a.id,a.kind,a.days]),[["quota","estimated-quota",0],["expires","expiry",2]]);
});
test("profile-scoped inputs do not mix household histories",()=>{
 const ledger:Ledger={version:2,profiles:[{id:"home",name:"Modem",monthlyBudget:0}],entries:[e("a","2026-11-01",30000),e("b","2026-11-01",20000,{profileId:"home"})]};
 assert.equal(personalInsights(scopedLedger(ledger,"home"),"2026-11",today,0).series.at(-1)?.total,20000);
});
