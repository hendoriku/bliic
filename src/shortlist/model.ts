import type { IbpItem } from "../api/ibp.ts";

export const MAX_COMPARE = 3;
export const MAX_WATCH = 20;
export const WATCH_KEY = "bliic:watchlist:v1";
export interface Observation {
  at: number;
  price: number;
  available: boolean;
}
export interface Watch {
  code: string;
  name: string;
  operator: string;
  first: Observation;
  last: Observation | null;
  checkedAt: number;
}
const finitePrice = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
const validTime = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= 8.64e15;
const validText = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;
const validObservation = (v: unknown): v is Observation => {
  if (!v || typeof v !== "object") return false;
  const o = v as Partial<Observation>;
  return validTime(o.at) && finitePrice(o.price) && typeof o.available === "boolean";
};
function validWatch(v: unknown): v is Watch {
  if (!v || typeof v !== "object") return false;
  const o = v as Partial<Watch>;
  return validText(o.code, 256) && validText(o.name, 512) && validText(o.operator, 128) &&
    validObservation(o.first) && validTime(o.checkedAt) && o.checkedAt >= o.first.at &&
    (o.last === null || (validObservation(o.last) && o.last.at >= o.first.at && o.last.at <= o.checkedAt));
}
export function decodeWatchlist(raw: string | null): Watch[] {
  if (!raw || raw.length > 64000) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    const seen = new Set<string>();
    return data.filter((w): w is Watch => {
      if (!validWatch(w) || seen.has(w.code)) return false;
      seen.add(w.code);
      return true;
    }).slice(0, MAX_WATCH);
  } catch { return []; }
}
function observation(item: IbpItem, at: number): Observation | null {
  return validTime(at) && item.priceType === "fixed" && item.currency === "IDR" &&
    finitePrice(item.price) && typeof item.available === "boolean"
    ? { at, price: item.price, available: item.available } : null;
}
export function addWatch(list: Watch[], item: IbpItem, at: number): Watch[] {
  if (list.length >= MAX_WATCH || list.some(w => w.code === item.code)) return list;
  const first = observation(item, at);
  if (!first || !validText(item.code, 256)) return list;
  const entry: Watch = { code: item.code, name: (item.name || item.code).slice(0, 512),
    operator: (item.operator || "-").slice(0, 128), first, last: first, checkedAt: at };
  return [...list, entry];
}
/** Only accept a newer confirmed complete snapshot; missing is distinct from out of stock. */
export function observeWatchlist(list: Watch[], items: readonly IbpItem[], at: number): Watch[] {
  if (!list.length || !validTime(at) || list.every(w => at <= w.checkedAt)) return list;
  const index = new Map(items.map(i => [i.code, i]));
  let changed = false;
  const next = list.map(w => {
    if (at <= w.checkedAt) return w;
    const item = index.get(w.code);
    const last = item ? observation(item, at) : null;
    changed = true;
    return { ...w, last, checkedAt: at };
  });
  return changed ? next : list;
}
export function toggleComparison(codes: string[], code: string): string[] {
  if (codes.includes(code)) return codes.filter(c => c !== code);
  return codes.length < MAX_COMPARE ? [...codes, code] : codes;
}
export function comparisonMetrics(item: IbpItem) {
  const price = item.priceType === "fixed" && item.currency === "IDR" && finitePrice(item.price) ? item.price : null;
  const volume = finitePrice(item.volumeGb) ? item.volumeGb : null;
  const validity = finitePrice(item.validityDays) ? item.validityDays : null;
  const safe = (n: number) => Number.isFinite(n) ? n : null;
  return { price, volume, validity,
    perGb: price !== null && volume !== null ? safe(price / volume) : null,
    perDay: price !== null && validity !== null ? safe(price / validity) : null,
    perGbDay: price !== null && volume !== null && validity !== null ? safe(price / volume / validity) : null };
}
