import type { IbpItem } from "../api/ibp.ts";
import { comparableQuota } from "../domain/comparable.ts";
import { simulatePlan, type PlanInput } from "../planner/engine.ts";

export interface ScenarioInput {
  dailyGb: number;
  horizonDays: number;
  usablePercent: number; // hypothetical user assumption, never inferred or persisted
}
export interface ScenarioCost {
  purchases: number;
  totalCost: number;
  usableDaysPerPurchase: number;
}
export interface QuotaScenarioResult {
  listedGb: number;
  assumedUsableGb: number;
  nominal: ScenarioCost;
  scenario: ScenarioCost;
  extraCost: number;
  extraPurchases: number;
}
const cost = (p: ScenarioCost): ScenarioCost => ({
  purchases: p.purchases, totalCost: p.totalCost, usableDaysPerPurchase: p.usableDaysPerPurchase,
});

/** The selected package is unchanged; a temporary hypothetical volume is passed to the existing planner.
 * Does not apply observed volume or unknown restrictions; does not affect rankings or checkout. */
export function simulateQuotaScenario(item: IbpItem, input: ScenarioInput): QuotaScenarioResult | null {
  if (!comparableQuota(item, 1) || !Number.isFinite(input.usablePercent) ||
      input.usablePercent <= 0 || input.usablePercent > 100) return null;
  const listedGb = item.volumeGb!;
  const assumedUsableGb = listedGb * (input.usablePercent / 100);
  if (!Number.isFinite(assumedUsableGb) || assumedUsableGb <= 0) return null;
  const plan: PlanInput = { dailyGb: input.dailyGb, horizonDays: input.horizonDays };
  const nominal = simulatePlan(item, plan);
  const scenario = simulatePlan({ ...item, volumeGb: assumedUsableGb }, plan);
  if (!nominal || !scenario || scenario.totalCost < nominal.totalCost || scenario.purchases < nominal.purchases) return null;
  return { listedGb, assumedUsableGb, nominal: cost(nominal), scenario: cost(scenario),
    extraCost: scenario.totalCost - nominal.totalCost, extraPurchases: scenario.purchases - nominal.purchases };
}
