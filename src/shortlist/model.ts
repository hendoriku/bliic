import type { IbpItem } from "../api/ibp.ts";

export const MAX_COMPARE = 3;
export const MAX_WATCH = 20;
export const WATCH_KEY = "bliic:watchlist:v1";
export interface Observation {
  at: number;
  price: number;
  available: boolean;
}
export const MAX_HISTORY=24;
export type HistoryPoint={at:number;status:"priced";price:number;available:boolean}|{at:number;status:"missing"|"unpriced"|"identity"|"unknown"};
export interface Watch {
  history?:HistoryPoint[];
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
function validHistory(v:unknown,first:number,last:number):v is HistoryPoint[]{
  if(!Array.isArray(v)||v.length===0||v.length>MAX_HISTORY)return false;
  let previous=-1;
  for(const p of v){
    if(!p||typeof p!=="object"||!validTime(p.at)||p.at<first||p.at>last||p.at<=previous)return false;
    if(p.status==="priced"){if(!finitePrice(p.price)||typeof p.available!=="boolean")return false;}
    else if(!["missing","unpriced","identity","unknown"].includes(p.status))return false;
    previous=p.at;
  }
  return true;
}
function priced(o:Observation):HistoryPoint{return {...o,status:"priced"};}
export function historyOf(w:Watch):HistoryPoint[]{
  if(w.history)return w.history;
  const result:HistoryPoint[]=[priced(w.first)];
  if(w.last&&w.last.at>w.first.at)result.push(priced(w.last));
  if(!w.last&&w.checkedAt>w.first.at)result.push({at:w.checkedAt,status:"unknown"});
  return result;
}
export function historyStats(w:Watch){
  const points=historyOf(w);
  const prices=[w.first.price,...points.flatMap(p=>p.status==="priced"?[p.price]:[]),...(w.last?[w.last.price]:[])];
  return {min:Math.min(...prices),max:Math.max(...prices),points,latest:points.at(-1)!.status};
}
function samePoint(a:HistoryPoint,b:HistoryPoint):boolean{
  return a.status===b.status&&(a.status!=="priced"||(b.status==="priced"&&a.price===b.price&&a.available===b.available));
}
function validWatch(v: unknown): v is Watch {
  if (!v || typeof v !== "object") return false;
  const o = v as Partial<Watch>;
  return validText(o.code, 256) && validText(o.name, 512) && validText(o.operator, 128) &&
    validObservation(o.first) && validTime(o.checkedAt) && o.checkedAt >= o.first.at &&
    (o.last === null || (validObservation(o.last) && o.last.at >= o.first.at && o.last.at <= o.checkedAt)) &&
    (o.history===undefined||validHistory(o.history,o.first.at,o.checkedAt));
}
export function parseStoredWatchlist(raw:string|null):Watch[]|null{
  if(raw===null)return [];
  if(!raw||raw.length>128000)return null;
  try{
    const data:unknown=JSON.parse(raw);
    if(!Array.isArray(data)||data.length>MAX_WATCH)return null;
    const seen=new Set<string>();
    for(const w of data){
      if(!validWatch(w)||seen.has(w.code))return null;
      seen.add(w.code);
    }
    return data as Watch[];
  }catch{return null;}
}
export function decodeWatchlist(raw: string | null): Watch[] {
  if (!raw || raw.length > 128000) return [];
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
export function watchable(item:IbpItem):boolean{return item.priceType==='fixed'&&item.currency==='IDR'&&finitePrice(item.price)&&validText(item.code,256);}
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
    operator: (item.operator || "-").slice(0, 128), first, last: first, checkedAt: at, history:[priced(first)] };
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
    const identityMatches=item&&(item.name||item.code).slice(0,512)===w.name&&(item.operator||"-").slice(0,128)===w.operator;
    const last = identityMatches&&item ? observation(item, at) : null;
    const point:HistoryPoint=last?priced(last):{at,status:!item?"missing":!identityMatches?"identity":"unpriced"};
    const previous=historyOf(w);
    const history=samePoint(previous.at(-1)!,point)?previous:[...previous,point].slice(-MAX_HISTORY);
    changed = true;
    return { ...w, last, checkedAt: at, history };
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
