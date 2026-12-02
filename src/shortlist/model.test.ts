import test from "node:test";
import assert from "node:assert/strict";
import { normalizeItem } from "../api/ibp.ts";
import { addWatch, comparisonMetrics, decodeWatchlist, MAX_COMPARE, MAX_WATCH, observeWatchlist, toggleComparison } from "./model.ts";
const item = (code = "A", price = 10000) => normalizeItem({ code, name: code, operator: "XL", price, volume_gb: 10, validity_days: 5, available: true, price_type: "fixed", currency: "IDR" })!;
test("comparison uses structured quota and duration rather than inferred days or server rate", () => {
  assert.deepEqual(comparisonMetrics({...item(), unit: 999}), {price:10000,volume:10,validity:5,perGb:1000,perDay:2000,perGbDay:200});
  assert.equal(comparisonMetrics({...item(), validityDays:null, days:5}).perDay,null);
  assert.equal(comparisonMetrics({...item(), volumeGb:null}).perGb,null);
  assert.equal(comparisonMetrics({...item(), currency:"USD"}).price,null);
});
test("comparison caps three codes and supports deselection", () => {
  const codes = Array.from({length:MAX_COMPARE}, (_, i) => String(i));
  assert.equal(toggleComparison(codes,"X"),codes);
  assert.deepEqual(toggleComparison(codes,"0"),["1","2"]);
  assert.deepEqual(toggleComparison([],"A"),["A"]);
});
test("watch stores actual snapshot not synthetic history", () => {
  const w = addWatch([],item(),100);
  assert.deepEqual(w[0].first,{at:100,price:10000,available:true});
  assert.deepEqual(w[0].last,w[0].first);
  assert.equal(addWatch(w,item(),200),w);
});
test("watch preserves baseline and distinguishes unavailable and missing", () => {
  const w = addWatch([],item(),100);
  const next = observeWatchlist(w,[{...item("A",9000),available:false}],200);
  assert.equal(next[0].first.price,10000);
  assert.deepEqual(next[0].last,{at:200,price:9000,available:false});
  const missing = observeWatchlist(next,[],300);
  assert.equal(missing[0].last,null);
  assert.equal(missing[0].checkedAt,300);
  assert.equal(observeWatchlist(missing,[item()],200),missing);
  assert.equal(observeWatchlist(missing,[item()],300),missing);
  assert.equal(observeWatchlist(missing,[item()],400)[0].last?.price,10000);
});
test("watch ignores corrupt records and duplicate codes; caps storage", () => {
  const w = addWatch([],item(),100);
  assert.deepEqual(decodeWatchlist(JSON.stringify([null,{},...w,...w])),w);
  assert.deepEqual(decodeWatchlist("{bad"),[]);
  assert.deepEqual(decodeWatchlist(JSON.stringify([{...w[0],checkedAt:0}])),[]);
  const many = Array.from({length:MAX_WATCH+2},(_,i)=>({...w[0],code:String(i)}));
  assert.equal(decodeWatchlist(JSON.stringify(many)).length,MAX_WATCH);
  const full = decodeWatchlist(JSON.stringify(many));
  assert.equal(addWatch(full,item("X"),100),full);
});
test("invalid observation cannot become watch", () => {
  assert.deepEqual(addWatch([],item(),NaN),[]);
  assert.deepEqual(addWatch([],{...item(),price:-1},100),[]);
});

import {historyOf,historyStats,MAX_HISTORY} from "./model.ts";
test("legacy history only reconstructs known points, no synthetic intermediate data",()=>{
 const w=addWatch([],item(),100)[0];
 const {history,...old}=w;
 assert.deepEqual(historyOf({...old,last:{at:200,price:9000,available:true},checkedAt:200}).map(p=>p.at),[100,200]);
 assert.equal(historyOf({...old,last:null,checkedAt:300}).at(-1)?.status,"unknown");
});
test("unchanged observations advance checkedAt without accumulating redundant points",()=>{
 const w=observeWatchlist(addWatch([],item(),100),[item()],200)[0];
 assert.equal(w.checkedAt,200);assert.equal(w.last?.at,200);assert.equal(historyOf(w).length,1);
});
test("history distinguishes missing, unpriced, identity changes and recovery",()=>{
 let w=addWatch([],item(),100);
 w=observeWatchlist(w,[],200);w=observeWatchlist(w,[{...item(),currency:"USD"}],300);
 w=observeWatchlist(w,[{...item(),name:"Different"}],400);w=observeWatchlist(w,[item("A",8000)],500);
 assert.deepEqual(historyOf(w[0]).map(p=>p.status),["priced","missing","unpriced","identity","priced"]);
 assert.equal(historyStats(w[0]).min,8000);assert.equal(historyStats(w[0]).max,10000);
});
test("history retention bounded, baseline intact and stored data reloads",()=>{
 let w=addWatch([],item(),100);
 for(let i=1;i<=40;i++)w=observeWatchlist(w,[item("A",10000+i)],100+i);
 assert.equal(historyOf(w[0]).length,MAX_HISTORY);assert.equal(w[0].first.price,10000);
 assert.equal(historyStats(w[0]).min,10000);assert.deepEqual(decodeWatchlist(JSON.stringify(w)),w);
});
test("invalid or unordered history is rejected",()=>{
 const w=addWatch([],item(),100)[0];
 assert.deepEqual(decodeWatchlist(JSON.stringify([{...w,history:[{at:101,status:"priced",price:1,available:true}]}])),[]);
});

import {parseStoredWatchlist} from "./model.ts";
test("strict persisted watchlist rejects entire malformed payload instead of salvaging and overwriting",()=>{
 const w=addWatch([],item(),100);assert.deepEqual(parseStoredWatchlist(null),[]);assert.deepEqual(parseStoredWatchlist(JSON.stringify(w)),w);
 for(const raw of ["","{bad",JSON.stringify([null,...w]),JSON.stringify([...w,...w]),JSON.stringify(Array.from({length:MAX_WATCH+1},(_,i)=>({...w[0],code:String(i)})))])assert.equal(parseStoredWatchlist(raw),null);
});
