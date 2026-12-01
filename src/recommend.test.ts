import test from "node:test";
import assert from "node:assert/strict";
import { normalizeItem } from "./api/ibp.ts";
import { recommend, analyzeRecommendations, compareRecommendation, metric } from "./recommend.ts";

const mk = (o: Record<string, unknown>) =>
  normalizeItem({ code: "X", name: "x", price: 1000, available: true, ...o })!;

test("normalizeItem menolak item tanpa code/price", () => {
  assert.equal(normalizeItem({ name: "a" }), null);
  assert.equal(normalizeItem({ code: "A", price: "abc" }), null);
});

test("recommend memfilter budget/kuota dan mengurutkan per GB/hari", () => {
  const items = [
    mk({ code: "A", price: 10000, volume_gb: 10, validity_days: 30 }),
    mk({ code: "B", price: 9000, volume_gb: 20, validity_days: 30 }),
    mk({ code: "C", price: 99000, volume_gb: 99, validity_days: 30 }),
    mk({ code: "D", price: 5000, volume_gb: 20, validity_days: 30, available: false }),
  ];
  const r = recommend(items, { budget: 20000, minGb: 5 });
  assert.deepEqual(r.map((x) => x.item.code), ["B", "A"]);
});

test("minGb mengecualikan paket tanpa data kuota", () => {
  assert.equal(recommend([mk({ code: "A" })], { minGb: 1 }).length, 0);
});

test("rekomendasi biaya mengabaikan paket tanpa kuota/durasi terstruktur dan harga tidak tetap", () => {
  const valid = mk({ code: "A", volume_gb: 10, validity_days: 7 });
  const unknown = mk({ code: "U", name: "10 GB 7 Hari", volume_gb: 10 });
  const variable = mk({ code: "V", price_type: "variable", volume_gb: 10, validity_days: 7 });
  assert.deepEqual(recommend([unknown, variable, valid, mk({code: "X"})], {}).map(r => r.item.code), ["A"]);
  assert.equal(recommend([valid], { budget: NaN }).length, 0);
  assert.equal(recommend([valid], {}, -1).length, 0);
});

test("urutan seri stabil meskipun urutan API berubah", () => {
  const a = mk({ code: "A", volume_gb: 10, validity_days: 7 });
  const b = mk({ code: "B", volume_gb: 10, validity_days: 7 });
  assert.deepEqual(recommend([b, a], {}).map(r => r.item.code), ["A", "B"]);
});

test("all exclusive exclusions reconcile with catalogue and matching count", () => {
  const base = {price:10000,volume_gb:10,validity_days:7,catalogue:"data-package",operator:"XL"};
  const items = [mk({...base,code:"A"}),mk({...base,code:"B",available:false,price:99999}),mk({...base,code:"C",volume_gb:null}),mk({...base,code:"D",catalogue:"data-voucher"}),mk({...base,code:"E",operator:"Tri"}),mk({...base,code:"F",price:20000,volume_gb:1}),mk({...base,code:"G",volume_gb:1}),mk({...base,code:"H",validity_days:1})];
  const a=analyzeRecommendations(items,{budget:10000,minGb:10,minDays:7,operator:"XL",catalogue:"data-package"});
  assert.equal(a.matched,1);
  assert.equal(Object.values(a.excluded).reduce((s,n)=>s+n,0)+a.matched,items.length);
  assert.ok(Object.values(a.excluded).every(n=>n===1));
});
test("ranking uses recomputed precision, ignores misleading rounded server rates", () => {
  const a=mk({code:"A",price:10000,volume_gb:10,validity_days:30,rate_per_gb_day:1});
  const b=mk({code:"B",price:11000,volume_gb:30,validity_days:30,rate_per_gb_day:99999});
  assert.equal(recommend([a,b],{})[0].item.code,"B");
  assert.equal(metric(a,"gb-day"),10000/10/30);
});
test("ranking objectives preserve same hard constraints", () => {
  const items=[mk({code:"A",price:10000,volume_gb:10,validity_days:10}),mk({code:"B",price:20000,volume_gb:50,validity_days:20}),mk({code:"C",price:18000,volume_gb:20,validity_days:90}),mk({code:"D",price:1000,volume_gb:100,validity_days:90,available:false})];
  assert.equal(analyzeRecommendations(items,{},"price").results[0].item.code,"A");
  assert.equal(analyzeRecommendations(items,{},"gb").results[0].item.code,"B");
  assert.equal(analyzeRecommendations(items,{},"day").results[0].item.code,"C");
  assert.equal(analyzeRecommendations(items,{},"gb-day").results[0].item.code,"C");
  assert.equal(analyzeRecommendations(items,{budget:10000},"gb").results[0].item.code,"A");
});
test("no-match analysis does not relax budget or other constraints", () => {
  const i=mk({code:"A",price:10000,volume_gb:10,validity_days:7});
  const r=analyzeRecommendations([i],{budget:9999});
  assert.equal(r.matched,0); assert.equal(r.excluded.budget,1); assert.equal(r.cheapest,null);
  assert.equal(analyzeRecommendations([i],{budget:NaN}).valid,false);
});
test("cheapest candidate independent of limit and ranking objective; ties deterministic", () => {
  const a=mk({code:"A",price:10000,volume_gb:10,validity_days:7});
  const b=mk({code:"B",price:20000,volume_gb:100,validity_days:30});
  const c={...b,code:"C"};
  const r=analyzeRecommendations([c,b,a],{},"gb",1);
  assert.equal(r.results[0].item.code,"B"); assert.equal(r.cheapest?.code,"A"); assert.equal(r.matched,3);
  assert.equal(analyzeRecommendations([b,c],{},"gb",2).results[1].reason,analyzeRecommendations([b,c],{},"gb",2).results[0].reason);
});
test("tradeoffs use selected baseline, not invented market savings", () => {
  const a=mk({code:"A",price:20000,volume_gb:40,validity_days:7});
  const b=mk({code:"B",price:10000,volume_gb:10,validity_days:30});
  assert.deepEqual(compareRecommendation(a,b,"gb"),{priceDelta:10000,quotaDelta:30,validityDelta:-23,metricDelta:-500,metricReductionPct:50});
  assert.equal(compareRecommendation(a,b,"price")?.metricReductionPct,-100);
  assert.equal(compareRecommendation(a,a,"gb")?.metricReductionPct,0);
  assert.equal(compareRecommendation(a,{...b,volumeGb:null},"gb"),null);
});
test("nonfinite derived metrics are excluded and never ranked",()=>{
  const i=mk({code:"X",price:1e308,volume_gb:1e-308,validity_days:1});
  assert.equal(analyzeRecommendations([i],{}).excluded.incomplete,1);
});
