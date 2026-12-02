import test from "node:test";
import assert from "node:assert/strict";
import {normalizeItem} from "../api/ibp.ts";
import {catalogueSummary,publicQuery,publicSample,requestExample,type Query} from "./model.ts";
const q:Query={catalogue:"ibp",brand:"",available:false,sort:""};
test("public playground only builds approved fixed origin and GET catalogue routes",()=>{
 assert.equal(publicQuery(q),"https://babelii.diofis.net/public-api/v1/catalogue/ibp");
 for(const catalogue of ["../../api/h2h/v1","https://evil.test","products"])assert.equal(publicQuery({...q,catalogue} as Query),null);
 assert.equal(publicQuery({...q,sort:"arbitrary"} as unknown as Query),null);
});
test("query values encoded as data, not route or shell input",()=>{
 const raw="XL' & /?x=1";
 const u=new URL(publicQuery({...q,brand:raw,available:true,sort:"rate_asc"})!);
 assert.equal(u.searchParams.get("brand"),raw);assert.equal(u.searchParams.get("available"),"1");
 assert.equal(u.searchParams.get("sort"),"rate_asc");assert.equal(u.searchParams.size,3);
 assert.equal(u.pathname,"/public-api/v1/catalogue/ibp");
 assert.equal(publicQuery({...q,brand:"x".repeat(129)}),null);
});
test("four examples use same safe URL and no auth",()=>{
 for(const l of ["curl","javascript","python","php"] as const){
  const s=requestExample({...q,brand:"XL' & abc"},l)!;
  assert.ok(s.includes(publicQuery({...q,brand:"XL' & abc"})!));
  assert.ok(!s.includes("Authorization")&&!s.includes("api/h2h"));
 }
});
test("empty snapshot no fabricated price or coverage",()=>{
 const s=catalogueSummary([]);assert.equal(s.count,0);assert.equal(s.min,null);assert.equal(s.max,null);assert.deepEqual(s.operators,[]);
});
test("snapshot coverage counts nullable attributes and unavailable products separately",()=>{
 const a=normalizeItem({code:"A",name:"A",price:10000,operator:"XL",volume_gb:10,validity_days:5})!;
 const b=normalizeItem({code:"B",name:"B unlimited",price:20000,operator:"XL",validity_days:7,available:false})!;
 const c=normalizeItem({code:"C",price:5000,operator:"Tri",volume_gb:2})!;
 const s=catalogueSummary([a,b,c]);
 assert.deepEqual([s.count,s.unique,s.available,s.volume,s.validity,s.both,s.min,s.max],[3,3,2,2,2,1,5000,20000]);
 assert.deepEqual(s.operators,[{name:"XL",count:2,available:1},{name:"Tri",count:1,available:1}]);
});
test("sample projects only explicit public fields",()=>{
 const i=normalizeItem({code:"A",price:10000})!;
 const sample=publicSample({...i,private_cost:5} as typeof i);
 assert.deepEqual(Object.keys(sample),["code","name","catalogue","operator","price","price_type","currency","available","volume_gb","validity_days"]);
});
