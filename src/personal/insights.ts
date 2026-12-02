import {dayNumber,expenseSummary,finalEconomics,forecast,packageStatus,type Ledger} from "./model.ts";
const monthIndex=(month:string)=>{
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return null;
  return Number(month.slice(0,4))*12+Number(month.slice(5))-1;
};
const monthName=(index:number)=>String(Math.floor(index/12)).padStart(4,"0")+"-"+String(index%12+1).padStart(2,"0");
export function expenseSeries(ledger:Ledger,month:string,today:string){
  const end=monthIndex(month),current=monthIndex(today.slice(0,7));
  if(end===null||current===null||end>current||dayNumber(today)===null)return [];
  return Array.from({length:Math.min(6,end+1)},(_,i)=>monthName(end-Math.min(6,end+1)+1+i)).map(m=>{
    const s=expenseSummary(ledger,m,null);
    return {month:m,total:s.total,count:s.count,partial:m===today.slice(0,7)};
  });
}
export function personalInsights(ledger:Ledger,month:string,today:string,budget:number|null){
  const series=expenseSeries(ledger,month,today);
  const selected=series.at(-1),previous=series.at(-2);
  // No comparison of incomplete current month with full previous month. Missing records are not zero spending.
  const change=selected&&previous&&!selected.partial&&selected.count>0&&previous.count>0&&previous.total>0?
    {amount:selected.total-previous.total,percent:100*(selected.total-previous.total)/previous.total}:null;
  const budgetGap=selected&&budget!==null&&Number.isFinite(budget)&&budget>=0&&selected.total>budget?selected.total-budget:null;
  const cohort=ledger.entries.filter(e=>e.purchasedOn.startsWith(month+"-"));
  const expired=cohort.filter(e=>e.closedOn!==null&&e.closedOn===e.expiresOn);
  let expiryKnown=0,unused=0,initial=0,highUnused=0;
  for(const e of expired){
    const x=finalEconomics(e);
    if(!x||x.unusedAtExpiryGb===null||e.initialGb===null)continue;
    expiryKnown++;unused+=x.unusedAtExpiryGb;initial+=e.initialGb;
    if(x.unusedAtExpiryGb/e.initialGb>=0.2)highUnused++;
  }
  const attention=ledger.entries.flatMap<{id:string;name:string;days:number;kind:"estimated-quota"|"expiry"}>(e=>{
    if(packageStatus(e,today)!=="active")return [];
    const validity=dayNumber(e.expiresOn)!-dayNumber(today)!;
    const prediction=forecast(e,today);
    const quota=prediction&&prediction.projectedDays<=3&&prediction.projectedDays<validity?prediction.projectedDays:null;
    if(quota!==null)return [{id:e.id,name:e.name,days:Math.ceil(quota),kind:"estimated-quota" as const}];
    if(validity<=3)return [{id:e.id,name:e.name,days:validity,kind:"expiry" as const}];
    return [];
  }).sort((a,b)=>a.days-b.days||a.id.localeCompare(b.id));
  return {series,change,budgetGap,expiryKnown,expiryTotal:expired.length,unused,unusedShare:initial>0?unused/initial:null,highUnused,attention};
}
