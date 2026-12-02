import {dayNumber,entryProfile,expenseSummary,forecast,historicalEconomics,packageStatus,profilesOf,scopedLedger,type Ledger,type Entry} from "./model.ts";
import {validateProfile,type UsageProfile} from "../profile/model.ts";

export function renewalCandidates(ledger:Ledger,today:string){
  return ledger.entries.filter(e=>packageStatus(e,today)==="active").map(e=>{
    const days=dayNumber(e.expiresOn)!-dayNumber(today)!;
    const estimate=forecast(e,today);
    return {entry:e,days,estimate,nextDays:estimate?Math.min(days,estimate.projectedDays):days};
  }).sort((a,b)=>a.nextDays-b.nextDays||a.entry.id.localeCompare(b.entry.id));
}
export function renewalSeed({daily,horizon,budget,operator}:{daily:string;horizon:string;budget:string;operator:string}):UsageProfile|null{
  if(!daily.trim()||!horizon.trim())return null;
  return validateProfile({dailyGb:Number(daily),horizonDays:Number(horizon),budget:budget.trim()===""?null:Number(budget),operator});
}
export function observedDaily(entry:Entry,today:string):number|null{
  const x=forecast(entry,today);
  return x&&x.rate>=0.1&&x.rate<=100?x.rate:null;
}
export function availableBudget(ledger:Ledger,month:string,budget:number|null,today:string):number|null{
  if(month!==today.slice(0,7)||budget===null||!Number.isSafeInteger(budget)||budget<0)return null;
  return Math.max(0,budget-expenseSummary(ledger,month,null).total);
}
export function householdRows(ledger:Ledger,month:string,today:string,defaultBudget:number|null){
  return profilesOf(ledger,defaultBudget).map(p=>{
    const scope=scopedLedger(ledger,p.id);
    const spending=expenseSummary(scope,month,p.monthlyBudget);
    const evidence=historicalEconomics(scope,month);
    const active=scope.entries.filter(e=>packageStatus(e,today)==="active").length;
    return {profile:p,spending,evidence,active};
  });
}
export function eligibleRenewalEntry(ledger:Ledger,profile:string,id:string,today:string):Entry|null{
  if(profile==="all")return null;
  return ledger.entries.find(e=>entryProfile(e)===profile&&e.id===id&&packageStatus(e,today)==="active")??null;
}
