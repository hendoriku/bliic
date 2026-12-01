import type { IbpItem } from "../api/ibp.ts";

/** Financial comparisons require structured positive quota and validity, not a guess from a product title. */
export function comparableQuota(i: IbpItem, minDays = 0): boolean {
  return i.available && i.priceType === "fixed" && i.currency === "IDR" &&
    Number.isFinite(i.price) && i.price > 0 &&
    i.volumeGb !== null && Number.isFinite(i.volumeGb) && i.volumeGb > 0 &&
    i.validityDays !== null && Number.isFinite(i.validityDays) && i.validityDays > 0 &&
    i.validityDays >= minDays && Number.isFinite(i.price / i.volumeGb / i.validityDays);
}

/** Stable tie breaker, independent of API order. */
export const compareCode = (a: IbpItem, b: IbpItem): number => a.code < b.code ? -1 : a.code > b.code ? 1 : 0;
