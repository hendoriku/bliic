import test from "node:test";
import assert from "node:assert/strict";
import { normalizeItem } from "../api/ibp.ts";
import { planCosts, simulatePlan, validPlanInput } from "./engine.ts";

const item = (code: string, price = 10000, volume = 10, days = 30, operator = "XL") =>
  normalizeItem({ code, name: code, price, volume_gb: volume, validity_days: days, available: true, price_type: "fixed", currency: "IDR", operator })!;
const input = { dailyGb: 1, horizonDays: 30 };

test("quota exhaustion requires repeat purchase even before expiry", () => {
  const p = simulatePlan(item("A"), input)!;
  assert.equal(p.purchases, 3); assert.equal(p.totalCost, 30000);
  assert.equal(p.limitingFactor, "quota"); assert.equal(p.unusedGb, 0);
});
test("expiry causes unused quota; no rollover", () => {
  const p = simulatePlan(item("A", 10000, 20, 7), input)!;
  assert.equal(p.purchases, 5); assert.equal(p.totalCost, 50000);
  assert.equal(p.limitingFactor, "validity"); assert.equal(p.unusedGb, 70);
});
test("partial horizon still requires one full purchase", () => {
  const p = simulatePlan(item("A", 20000, 100, 90), input)!;
  assert.equal(p.purchases, 1); assert.equal(p.totalCost, 20000);
  assert.equal(p.unusedGb, 70);
});
test("exact quota and validity boundary do not create another purchase", () => {
  const p = simulatePlan(item("A", 10000, 3, 10), { dailyGb: 0.3, horizonDays: 30 })!;
  assert.equal(p.purchases, 3); assert.equal(p.limitingFactor, "both");
});
test("ranks by total cost not sticker price and favors fewer renewals", () => {
  const plans = planCosts([item("A"), item("B", 30000, 30), item("C", 28000, 30)], input);
  assert.deepEqual(plans.map(p => p.item.code), ["C", "B", "A"]);
});
test("operator and total budget remain hard constraints", () => {
  assert.deepEqual(planCosts([item("A"), item("B", 20000, 30, 30, "Telkomsel")],
    { ...input, operator: "XL", budget: 29999 }), []);
  assert.equal(planCosts([item("A")], { ...input, budget: 30000 }).length, 1);
});
test("invalid input, unavailable, hourly, open-price and unknown quota are excluded", () => {
  for (const p of [{ ...input, dailyGb: 0 }, { ...input, dailyGb: Infinity },
    { ...input, horizonDays: 0 }, { ...input, horizonDays: 1.5 }, { ...input, budget: -1 }]) {
    assert.equal(validPlanInput(p), false); assert.deepEqual(planCosts([item("A")], p), []);
  }
  assert.deepEqual(planCosts([{ ...item("B"), available: false }, item("C", 1000, 10, 0.5),
    { ...item("D"), priceType: "open" }, { ...item("E"), volumeGb: null }], input), []);
});
test("stable tie and duplicate identity; invalid limit", () => {
  assert.deepEqual(planCosts([item("B"), item("A"), item("A")], input).map(p => p.item.code), ["A", "B"]);
  assert.deepEqual(planCosts([item("A")], input, 0), []);
});
