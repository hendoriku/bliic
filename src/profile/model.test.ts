import test from "node:test";
import assert from "node:assert/strict";
import { normalizeItem } from "../api/ibp.ts";
import { decodeProfile,validateProfile,toPlanInput,profileDecision } from "./model.ts";
const p={dailyGb:1,horizonDays:30 as const,budget:30000,operator:"XL"};
const item=normalizeItem({code:"A",name:"A",operator:"XL",price:10000,volume_gb:10,validity_days:30,available:true})!;
test("profile roundtrip strips unrelated fields and preserves zero budget",()=>{
  assert.deepEqual(decodeProfile(JSON.stringify({...p,budget:0,token:"ignored"})),{...p,budget:0});
  assert.equal(toPlanInput({...p,budget:0}).budget,0);
});
test("profile rejects unsupported periods, malformed and coercive inputs",()=>{
  for(const x of [null,[],{...p,dailyGb:"1"},{...p,dailyGb:0},{...p,horizonDays:31},{...p,budget:-1},{...p,budget:1.5},{...p,operator:2},{...p,operator:"x".repeat(129)}])assert.equal(validateProfile(x),null);
  assert.equal(decodeProfile("{bad"),null);assert.equal(decodeProfile(" ".repeat(2049)),null);
});
test("profile without budget maps to unbounded plan",()=>{assert.equal(toPlanInput({...p,budget:null}).budget,undefined);});
test("dashboard uses real matching package and horizon",()=>{
  const r=profileDecision([item],p)!;
  assert.equal(r.demandGb,30);assert.equal(r.best?.purchases,3);assert.equal(r.minimum?.totalCost,30000);assert.equal(r.remaining,0);assert.equal(r.budgetGap,0);
});
test("dashboard discloses shortfall without relaxing operator",()=>{
  const r=profileDecision([item,{...item,code:"B",operator:"Tri",price:1}],{...p,budget:20000})!;
  assert.equal(r.best,null);assert.equal(r.minimum?.item.code,"A");assert.equal(r.budgetGap,10000);assert.equal(r.remaining,null);
});
test("unavailable or absent operator does not silently substitute",()=>{
  assert.equal(profileDecision([item],{...p,operator:"Tri"})?.minimum,null);
  assert.equal(profileDecision([{...item,available:false}],p)?.best,null);
});
test("invalid profile never calculates a decision",()=>{assert.equal(profileDecision([item],{...p,dailyGb:Infinity}),null);});
