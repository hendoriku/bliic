import { validPlanInput, planCosts, type PlanInput } from "../planner/engine.ts";
import type { IbpItem } from "../api/ibp.ts";
export const PROFILE_KEY="bliic:usage-profile:v1";
export const PERIODS=[7,30,90] as const;
export type UsageProfile={dailyGb:number;horizonDays:typeof PERIODS[number];budget:number|null;operator:string};
export function validateProfile(value:unknown):UsageProfile|null {
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const p=value as Record<string,unknown>;
  if(typeof p.dailyGb!=="number"||typeof p.horizonDays!=="number"||
      !PERIODS.some(n=>n===p.horizonDays)||typeof p.operator!=="string"||p.operator.length>128||
      (p.budget!==null&&typeof p.budget!=="number"))return null;
  const result:UsageProfile={dailyGb:p.dailyGb,horizonDays:p.horizonDays as UsageProfile["horizonDays"],operator:p.operator,budget:p.budget as number|null};
  return validPlanInput(toPlanInput(result))?result:null;
}
export function decodeProfile(raw:string|null):UsageProfile|null {
  if(!raw||raw.length>2048)return null;
  try{return validateProfile(JSON.parse(raw));}catch{return null;}
}
export function toPlanInput(p:UsageProfile):PlanInput {
  return {dailyGb:p.dailyGb,horizonDays:p.horizonDays,budget:p.budget??undefined,operator:p.operator||undefined};
}
export function profileDecision(items:readonly IbpItem[],profile:UsageProfile) {
  const p=validateProfile(profile);
  if(!p)return null;
  const input=toPlanInput(p);
  const best=planCosts(items,input,1)[0]??null;
  const minimum=best??(p.budget!==null?planCosts(items,{...input,budget:undefined},1)[0]??null:null);
  return {demandGb:p.dailyGb*p.horizonDays,best,minimum,budgetGap:minimum&&p.budget!==null?Math.max(0,minimum.totalCost-p.budget):null,remaining:best&&p.budget!==null?p.budget-best.totalCost:null};
}
