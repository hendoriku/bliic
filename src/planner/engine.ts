// Pure fixed-quota repeat-purchase simulation. No network/storage or operator coverage claims.
import type { IbpItem } from "../api/ibp.ts";
import { comparableQuota, compareCode } from "../domain/comparable.ts";

export interface PlanInput {
  dailyGb: number;
  horizonDays: number;
  operator?: string;
  budget?: number; // total budget for the whole horizon, not per purchase
}
export interface CostPlan {
  item: IbpItem;
  purchases: number;
  totalCost: number;
  usableDaysPerPurchase: number;
  limitingFactor: "quota" | "validity" | "both";
  unusedGb: number;
}
export const validPlanInput = (p: PlanInput): boolean =>
  Number.isFinite(p.dailyGb) && p.dailyGb >= 0.1 && p.dailyGb <= 100 &&
  Number.isSafeInteger(p.horizonDays) && p.horizonDays >= 1 && p.horizonDays <= 365 &&
  (p.budget === undefined || (Number.isSafeInteger(p.budget) && p.budget >= 0));

/** Rebuy the same package when either quota or validity runs out; no carry-over.
 * Continuous, constant consumption; no assumption of actual renewal permission or coverage.
 */
export function simulatePlan(item: IbpItem, input: PlanInput): CostPlan | null {
  if (!validPlanInput(input) || !comparableQuota(item, 1) ||
      (input.operator && input.operator !== item.operator)) return null;
  const quotaDays = item.volumeGb! / input.dailyGb;
  const validity = item.validityDays!;
  const usableDaysPerPurchase = Math.min(quotaDays, validity);
  if (!Number.isFinite(usableDaysPerPurchase) || usableDaysPerPurchase <= 0) return null;
  const rawPurchases = input.horizonDays / usableDaysPerPurchase;
  // Remove only floating-point noise immediately above an integer.
  const nearest = Math.round(rawPurchases);
  const purchases = Math.max(1, Math.abs(rawPurchases - nearest) <= Number.EPSILON * Math.max(1, rawPurchases) * 4
    ? nearest : Math.ceil(rawPurchases));
  const totalCost = purchases * item.price;
  const unusedGb = Math.max(0, purchases * item.volumeGb! - input.dailyGb * input.horizonDays);
  if (!Number.isSafeInteger(purchases) || !Number.isFinite(totalCost) || totalCost > Number.MAX_SAFE_INTEGER ||
      !Number.isFinite(unusedGb) || (input.budget !== undefined && totalCost > input.budget)) return null;
  return { item, purchases, totalCost, usableDaysPerPurchase, unusedGb,
    limitingFactor: Math.abs(quotaDays - validity) <= Number.EPSILON * Math.max(quotaDays, validity) * 4
      ? "both" : quotaDays < validity ? "quota" : "validity" };
}

export function planCosts(items: readonly IbpItem[], input: PlanInput, limit = 3): CostPlan[] {
  if (!validPlanInput(input) || !Number.isSafeInteger(limit) || limit <= 0) return [];
  const seen = new Set<string>();
  const plans: CostPlan[] = [];
  for (const item of items) {
    if (seen.has(item.code)) continue;
    seen.add(item.code);
    const p = simulatePlan(item, input);
    if (p) plans.push(p);
  }
  return plans.sort((a, b) => a.totalCost - b.totalCost || a.purchases - b.purchases ||
    a.unusedGb - b.unusedGb || compareCode(a.item, b.item)).slice(0, limit);
}
