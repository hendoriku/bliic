import type { IbpItem } from "../api/ibp.ts";
import { compareCode } from "../domain/comparable.ts";
import { planCosts,simulatePlan,validPlanInput,type CostPlan,type PlanInput } from "../planner/engine.ts";
// Three minimized objectives: total cost, purchase count, nominal unused GB.
// Unused includes remainder at horizon, not confirmed waste.
export function dominates(a:CostPlan,b:CostPlan):boolean{
  return a.totalCost<=b.totalCost&&a.purchases<=b.purchases&&a.unusedGb<=b.unusedGb&&
    (a.totalCost<b.totalCost||a.purchases<b.purchases||a.unusedGb<b.unusedGb);
}
export function frontier(items:readonly IbpItem[],input:PlanInput){
  if(!validPlanInput(input))return {valid:false,eligible:0,plans:[],frontier:[]};
  const plans=planCosts(items,input,Math.max(1,items.length));
  return {valid:true,eligible:plans.length,plans,frontier:sortedFrontier(plans)};
}
/** Plans are already sorted by cost, purchase count, unused quota and stable code.
 * Exact O(n log n) dominance scan: a prefix minimum over compressed purchase counts.
 * Equal objective vectors are processed together, so identical tradeoffs survive.
 */
function sortedFrontier(plans:readonly CostPlan[]):CostPlan[]{
  const counts=[...new Set(plans.map(p=>p.purchases))].sort((a,b)=>a-b);
  const ranks=new Map(counts.map((count,i)=>[count,i+1]));
  const tree=Array<number>(counts.length+1).fill(Infinity);
  const best:CostPlan[]=[];
  for(let start=0;start<plans.length;){
    const p=plans[start];
    let end=start+1;
    while(end<plans.length&&plans[end].totalCost===p.totalCost&&plans[end].purchases===p.purchases&&plans[end].unusedGb===p.unusedGb)end++;
    const rank=ranks.get(p.purchases)!;
    let minimum=Infinity;
    for(let i=rank;i>0;i-=i&-i)minimum=Math.min(minimum,tree[i]);
    if(minimum>p.unusedGb){
      for(let i=start;i<end;i++)best.push(plans[i]);
      for(let i=rank;i<tree.length;i+=i&-i)tree[i]=Math.min(tree[i],p.unusedGb);
    }
    start=end;
  }
  return best;
}
export const SAMPLE_USAGE=[0.1,0.25,0.5,1,2,3,5,10,20,50,100] as const;
export type Sample={dailyGb:number;a:CostPlan|null;b:CostPlan|null;winner:"a"|"b"|"tie"|"unknown";difference:number|null};
export function compareUsage(a:IbpItem,b:IbpItem,input:PlanInput):Sample[]{
  if(a.code===b.code||!validPlanInput(input))return [];
  const samples=[...new Set([...SAMPLE_USAGE,input.dailyGb])].sort((x,y)=>x-y);
  return samples.map(dailyGb=>{
    // Budget is intentionally not passed: show both costs and let UI compare the budget.
    const p=simulatePlan(a,{dailyGb,horizonDays:input.horizonDays,operator:input.operator});
    const q=simulatePlan(b,{dailyGb,horizonDays:input.horizonDays,operator:input.operator});
    const difference=p&&q?p.totalCost-q.totalCost:null;
    return {dailyGb,a:p,b:q,difference,winner:difference===null?"unknown":difference<0?"a":difference>0?"b":"tie"};
  });
}
export function observedSwitches(rows:readonly Sample[]){
  const result:{from:number;to:number;fromWinner:"a"|"b";toWinner:"a"|"b"}[]=[];
  let previous:Sample|null=null;
  for(const r of rows){
    if(r.winner==="unknown"){previous=null;continue;}
    if(r.winner==="tie")continue;
    if(previous&&(previous.winner==="a"||previous.winner==="b")&&previous.winner!==r.winner)
      result.push({from:previous.dailyGb,to:r.dailyGb,fromWinner:previous.winner,toWinner:r.winner});
    previous=r;
  }
  return result;
}
export function comparisonChoices(result:ReturnType<typeof frontier>):CostPlan[]{
  const unique=new Map<string,CostPlan>();
  for(const p of [...result.plans.slice(0,20),...result.frontier.slice(0,8)])unique.set(p.item.code,p);
  return [...unique.values()].sort((a,b)=>a.totalCost-b.totalCost||compareCode(a.item,b.item));
}
