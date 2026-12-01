import test from "node:test";
import assert from "node:assert/strict";
import { normalizeItem, parseNetworkIbp } from "../api/ibp.ts";
import { analyzeRecommendations } from "../recommend.ts";
import { parseDraftEvidence, OBSERVATION_MAX_AGE_MS } from "./draftEvidence.ts";
import { simulateQuotaScenario } from "./scenario.ts";

const now=Date.parse("2026-12-02T00:00:00Z");
const evidence={observed_volume_gb:6.5,observed_at:"2026-12-01T12:30:00Z",evidence_kind:"voucher_label_observation"};
const raw={code:"A",name:"10 GB",price:10000,volume_gb:10,validity_days:30,available:true,price_type:"fixed",currency:"IDR"};
const item=normalizeItem(raw)!;
const input={dailyGb:1,horizonDays:30,usablePercent:50};
test("draft observation absent is not equality or unrestricted quota",()=>{
  assert.deepEqual(parseDraftEvidence(undefined,now),{status:"absent"});
  assert.deepEqual(parseDraftEvidence(null,now),{status:"absent"});
});
test("draft accepts current explicit observation and preserves provenance",()=>{
  assert.deepEqual(parseDraftEvidence(evidence,now),{status:"current-observation",observedGb:6.5,observedAt:Date.parse(evidence.observed_at),kind:"voucher_label_observation"});
  assert.equal(parseDraftEvidence({...evidence,observed_at:"2026-12-01T12:30:00.1Z"},now).status,"current-observation");
});
test("draft rejects invalid dates, source, number, and coercion",()=>{
  for(const x of [{...evidence,observed_volume_gb:"6.5"},{...evidence,observed_volume_gb:0},{...evidence,observed_volume_gb:Infinity},{...evidence,evidence_kind:"unknown"},{...evidence,observed_at:"2026-02-30T12:30:00Z"},{...evidence,observed_at:"2026-12-01T12:30:00+00:00"},[],false]){
    assert.deepEqual(parseDraftEvidence(x,now),{status:"invalid"});
  }
});
test("draft distinguishes stale/future and exact freshness boundary",()=>{
  const at=(n:number)=>new Date(n).toISOString();
  assert.equal(parseDraftEvidence({...evidence,observed_at:at(now+1)},now).status,"future");
  assert.equal(parseDraftEvidence({...evidence,observed_at:at(now-OBSERVATION_MAX_AGE_MS-1)},now).status,"stale");
  assert.equal(parseDraftEvidence({...evidence,observed_at:at(now-OBSERVATION_MAX_AGE_MS)},now).status,"current-observation");
});
test("unapproved optional producer fields cannot change live normalization or recommendation",()=>{
  const normal=parseNetworkIbp({data:[raw],meta:{total:1}}).items;
  const extended=parseNetworkIbp({data:[{...raw,quota_evidence:evidence,quota_breakdown:{unrestricted_gb:0},hotspot_allowed:false,repeat_purchase:false}],meta:{total:1}}).items;
  assert.deepEqual(extended,normal);
  assert.deepEqual(analyzeRecommendations(extended,{}),analyzeRecommendations(normal,{}));
});
test("scenario 50 percent uses twice the purchases when quota is binding",()=>{
  const p=simulateQuotaScenario(item,input)!;
  assert.equal(p.listedGb,10);assert.equal(p.assumedUsableGb,5);
  assert.equal(p.nominal.purchases,3);assert.equal(p.scenario.purchases,6);
  assert.equal(p.nominal.totalCost,30000);assert.equal(p.scenario.totalCost,60000);
  assert.equal(p.extraCost,30000);assert.equal(p.extraPurchases,3);
  assert.equal(item.volumeGb,10);
});
test("full nominal scenario and expiry-bound case produce no extra purchases",()=>{
  assert.equal(simulateQuotaScenario(item,{...input,usablePercent:100})?.extraCost,0);
  const expiry=normalizeItem({...raw,volume_gb:100,validity_days:7})!;
  assert.equal(simulateQuotaScenario(expiry,input)?.extraPurchases,0);
});
test("scenario never invents missing quota, unavailable packages or invalid usage",()=>{
  for(const percent of [0,-1,101,NaN,Infinity]) assert.equal(simulateQuotaScenario(item,{...input,usablePercent:percent}),null);
  assert.equal(simulateQuotaScenario(item,{...input,dailyGb:0}),null);
  assert.equal(simulateQuotaScenario(item,{...input,horizonDays:1.5}),null);
  assert.equal(simulateQuotaScenario({...item,volumeGb:null},input),null);
  assert.equal(simulateQuotaScenario({...item,available:false},input),null);
  assert.equal(simulateQuotaScenario({...item,validityDays:0.5},input),null);
});
test("lower assumed share never lowers repeat cost over representative scenarios",()=>{
  for(const dailyGb of [0.1,0.3,1,3,10]) for(const horizonDays of [7,30,90]){
    const results=[100,75,50,25].map(usablePercent=>simulateQuotaScenario(item,{dailyGb,horizonDays,usablePercent})!);
    for(let i=1;i<results.length;i++) assert.ok(results[i].scenario.totalCost>=results[i-1].scenario.totalCost);
  }
});
