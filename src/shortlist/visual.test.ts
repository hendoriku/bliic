import test from "node:test";
import assert from "node:assert/strict";
import {normalizeItem} from "../api/ibp.ts";
import {addWatch,observeWatchlist} from "./model.ts";
import {priceVisual} from "./visual.ts";
const item=(price:number)=>normalizeItem({code:"A",name:"A",operator:"XL",price,price_type:"fixed",currency:"IDR",available:true})!;
test("single point no synthetic trend, finite flat-price coordinates",()=>{
 const v=priceVisual(addWatch([],item(10000),100)[0]);
 assert.equal(v.pricedCount,1);assert.equal(v.delta,0);assert.equal(v.markers[0].y,50);
});
test("time proportional observations distinguish gap from price",()=>{
 let w=addWatch([],item(10000),100);
 w=observeWatchlist(w,[],200);w=observeWatchlist(w,[item(8000)],500);
 const v=priceVisual(w[0]);assert.equal(v.pricedCount,2);assert.equal(v.missingCount,1);
 assert.equal(v.markers[1].y,100);assert.equal(v.markers[1].x,88);
 assert.equal(v.delta,-20);assert.equal(v.currentAtMin,true);
});
test("unavailable minimum not presented as available and baseline preserved after rotation",()=>{
 let w=addWatch([],item(10000),100);
 for(let i=1;i<=30;i++)w=observeWatchlist(w,[item(10000+i)],100+i);
 w=observeWatchlist(w,[{...item(5000),available:false}],200);
 const v=priceVisual(w[0]);assert.equal(v.markers[0].point.at,100);assert.equal(v.currentAtMin,false);assert.equal(v.min,5000);
});
