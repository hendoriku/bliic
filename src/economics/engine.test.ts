import test from "node:test";
import assert from "node:assert/strict";
import {normalizeItem} from "../api/ibp.ts";
import {frontier,dominates,compareUsage,observedSwitches,comparisonChoices} from "./engine.ts";
import {simulatePlan} from "../planner/engine.ts";
const item=(code:string,price:number,volume:number,validity=30,operator="XL")=>normalizeItem({code,name:code,price,volume_gb:volume,validity_days:validity,operator,available:true})!;
const input={dailyGb:1,horizonDays:30};
const a=item("A",10000,10),b=item("B",25000,30),c=item("C",40000,30);
test("Pareto excludes dominated candidates and preserves real tradeoffs",()=>{
  const x=frontier([a,b,c],input);assert.equal(x.eligible,3);assert.deepEqual(x.frontier.map(p=>p.item.code),["B"]);
  const y=frontier([a,item("D",35000,35)],input);assert.deepEqual(y.frontier.map(p=>p.item.code),["A","D"]);
});
test("identical objective vectors do not dominate; order stable",()=>{
  const d={...a,code:"D"};assert.deepEqual(frontier([d,a],input).frontier.map(p=>p.item.code),["A","D"]);
  assert.equal(dominates(simulatePlan(a,input)!,simulatePlan(d,input)!),false);
});
test("hard budget and operator constraints are not silently relaxed",()=>{
  assert.equal(frontier([a,b],{...input,budget:1}).eligible,0);
  assert.equal(frontier([a,b],{...input,operator:"Tri"}).eligible,0);
  assert.equal(frontier([a,b],{...input,dailyGb:0}).valid,false);
});
test("invalid/unavailable and duplicate products handled by planner",()=>{
  assert.equal(frontier([a,a,{...b,available:false},{...c,volumeGb:null}],input).eligible,1);
});
test("frontier never contains dominated plan and every excluded plan has a dominator",()=>{
  const items=Array.from({length:100},(_,i)=>item(String(i),1000+i*59,1+i%27,7+i%24));
  const r=frontier(items,input);
  for(const p of r.frontier)assert.ok(!r.plans.some(q=>dominates(q,p)));
  for(const p of r.plans.filter(p=>!r.frontier.includes(p)))assert.ok(r.frontier.some(q=>dominates(q,p)));
});
test("sampled costs use same repeat-purchase model, not a continuous break-even formula",()=>{
  const rows=compareUsage(a,b,{...input,dailyGb:1.25,budget:1});
  assert.equal(rows.length,12);assert.equal(rows.find(r=>r.dailyGb===0.1)?.winner,"a");
  assert.equal(rows.find(r=>r.dailyGb===1)?.winner,"b");
  assert.equal(rows.find(r=>r.dailyGb===1)?.difference,5000);
  assert.ok(observedSwitches(rows).length>=1);
});
test("ties, unknown costs and disjoint samples do not invent a switch",()=>{
  const rows=compareUsage(a,{...a,code:"Z"},input);
  assert.ok(rows.every(r=>r.winner==="tie"));assert.deepEqual(observedSwitches(rows),[]);
  assert.deepEqual(compareUsage(a,a,input),[]);
  assert.ok(compareUsage(a,{...b,operator:"Tri"},{...input,operator:"XL"}).every(r=>r.winner==="unknown"));
});
test("comparison choices bounded and unique",()=>{
  const r=frontier(Array.from({length:80},(_,i)=>item(String(i),1000+i,10)),input);
  const choices=comparisonChoices(r);assert.ok(choices.length<=28);assert.equal(new Set(choices.map(p=>p.item.code)).size,choices.length);
});

test("optimized frontier exactly matches quadratic oracle across deterministic catalogues",()=>{
 let state=1729;
 const next=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state;};
 for(let trial=0;trial<24;trial++){
   const catalogue=Array.from({length:160},(_,i)=>item("P"+i,1000+(next()%20)*1000,1+next()%50,1+next()%30));
   catalogue.push({...catalogue[0],code:"equal-a"},{...catalogue[0],code:"equal-b"});
   const scenario={dailyGb:0.1+(next()%50)/10,horizonDays:[7,30,90][trial%3],...(trial%2?{budget:100000}:{} )};
   const result=frontier(catalogue,scenario);
   const oracle=result.plans.filter(p=>!result.plans.some(q=>dominates(q,p)));
   assert.deepEqual(result.frontier.map(p=>p.item.code),oracle.map(p=>p.item.code));
 }
});
test("large equal objective group preserves all distinct identities",()=>{
 const r=frontier(Array.from({length:4000},(_,i)=>item("P"+i,10000,30)),input);
 assert.equal(r.frontier.length,4000);
 assert.equal(r.eligible,4000);
 assert.deepEqual(r.frontier.map(p=>p.item.code),r.plans.map(p=>p.item.code));
});
