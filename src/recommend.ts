import type { IbpItem } from "./api/ibp.ts";
import { comparableQuota, compareCode } from "./domain/comparable.ts";

export interface Need {
  budget?: number; // harga maksimum per pembelian (IDR)
  minGb?: number; // kuota katalog minimum
  minDays?: number; // masa aktif minimum
  catalogue?: string;
  operator?: string;
}
export const OBJECTIVES = ["gb-day", "price", "gb", "day"] as const;
export type Objective = typeof OBJECTIVES[number];
export const OBJECTIVE_LABEL: Record<Objective, string> = {
  "gb-day": "Biaya per GB per hari",
  price: "Harga per pembelian",
  gb: "Biaya per GB",
  day: "Biaya per hari",
};
export interface Recommendation {
  item: IbpItem;
  reason?: string;
}
export type Exclusion = "unavailable" | "incomplete" | "catalogue" | "operator" | "budget" | "quota" | "validity";
export const EXCLUSIONS: readonly Exclusion[] = ["unavailable","incomplete","catalogue","operator","budget","quota","validity"];
export const EXCLUSION_LABEL: Record<Exclusion,string> = {
  unavailable: "Tidak tersedia",
  incomplete: "Harga tetap, kuota atau masa aktif tidak dapat dibandingkan",
  catalogue: "Jenis katalog berbeda",
  operator: "Operator berbeda",
  budget: "Melebihi anggaran",
  quota: "Kuota kurang",
  validity: "Masa aktif kurang",
};
export const validNeed = (n: Need): boolean =>
  ![n.budget,n.minGb,n.minDays].some(v=>v!==undefined && (!Number.isFinite(v)||v<0));

/** Recompute from structured fields; producer's rounded/display rate is not ranking authority. */
export function metric(i: IbpItem, objective: Objective): number | null {
  if (!comparableQuota(i)) return null;
  const price = i.price, gb = i.volumeGb!, days = i.validityDays!;
  const n = objective === "price" ? price : objective === "gb" ? price/gb : objective === "day" ? price/days : price/gb/days;
  return Number.isFinite(n) && n>0 ? n : null;
}
export const unitCost = (i: IbpItem): number | null => metric(i,"gb-day");

/** Exclusive first-failure categories: sums reconcile; changing one filter can expose another. */
export function exclusion(i: IbpItem, n: Need): Exclusion | null {
  if (!i.available) return "unavailable";
  if (!comparableQuota(i) || metric(i,"gb-day") === null || metric(i,"gb") === null || metric(i,"day") === null) return "incomplete";
  if (n.catalogue && i.catalogue!==n.catalogue) return "catalogue";
  if (n.operator && i.operator!==n.operator) return "operator";
  if (n.budget!==undefined && i.price>n.budget) return "budget";
  if (n.minGb!==undefined && i.volumeGb!<n.minGb) return "quota";
  if (n.minDays!==undefined && i.validityDays!<n.minDays) return "validity";
  return null;
}
export function matches(i: IbpItem, n: Need): boolean {
  return validNeed(n) && exclusion(i,n)===null;
}
export interface RecommendationAnalysis {
  valid: boolean;
  total: number;
  matched: number;
  excluded: Record<Exclusion,number>;
  results: Recommendation[];
  cheapest: IbpItem | null;
  objective: Objective;
}
export function analyzeRecommendations(items: readonly IbpItem[], n: Need, objective: Objective="gb-day", limit=5): RecommendationAnalysis {
  const excluded: Record<Exclusion,number> = {unavailable:0,incomplete:0,catalogue:0,operator:0,budget:0,quota:0,validity:0};
  const valid = validNeed(n) && OBJECTIVES.includes(objective) && Number.isSafeInteger(limit) && limit>0;
  if (!valid) return {valid,total:items.length,matched:0,excluded,results:[],cheapest:null,objective};
  const eligible: {item:IbpItem; score:number}[] = [];
  let cheapest: IbpItem | null = null;
  for (const i of items) {
    const reason=exclusion(i,n);
    if (reason!==null) { excluded[reason]++; continue; }
    const score=metric(i,objective)!;
    eligible.push({item:i,score});
    if (!cheapest || i.price<cheapest.price || (i.price===cheapest.price && compareCode(i,cheapest)<0)) cheapest=i;
  }
  eligible.sort((a,b)=>a.score-b.score || a.item.price-b.item.price || compareCode(a.item,b.item));
  const best=eligible[0]?.score;
  const results=eligible.slice(0,limit).map(({item,score})=>({
    item,
    reason: score===best ? OBJECTIVE_LABEL[objective]+" terendah di antara paket yang cocok" : undefined,
  }));
  return {valid,total:items.length,matched:eligible.length,excluded,results,cheapest,objective};
}
export function recommend(items: IbpItem[],n: Need,limit=5): Recommendation[] {
  return analyzeRecommendations(items,n,"gb-day",limit).results;
}

export interface Tradeoff {
  priceDelta: number;
  quotaDelta: number;
  validityDelta: number;
  metricDelta: number;
  metricReductionPct: number;
}
/** Deltas: chosen recommendation minus explicitly selected baseline. Lower metric is better.
 * Never translate unit-rate reductions into guaranteed money savings. */
export function compareRecommendation(candidate: IbpItem, baseline: IbpItem, objective: Objective): Tradeoff | null {
  const a=metric(candidate,objective),b=metric(baseline,objective);
  if (a===null || b===null || !OBJECTIVES.includes(objective)) return null;
  const out: Tradeoff={
    priceDelta:candidate.price-baseline.price,
    quotaDelta:candidate.volumeGb!-baseline.volumeGb!,
    validityDelta:candidate.validityDays!-baseline.validityDays!,
    metricDelta:a-b,
    metricReductionPct:(1-a/b)*100,
  };
  return Object.values(out).every(Number.isFinite) ? out : null;
}
