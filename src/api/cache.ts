// Cache data katalog di IndexedDB (stale-while-revalidate).
//
// Dibanding localStorage lama:
//  - asinkron: membaca ~500 KB tidak memblokir render pertama (localStorage membaca & mem-parse JSON di main thread);
//  - menyimpan item yang SUDAH dinormalisasi (structured clone), jadi tidak ada JSON.parse + normalisasi ulang;
//  - menyimpan ETag respons, sehingga penyegaran cukup permintaan bersyarat (304, tanpa isi) bila data tidak berubah.
// Semua akses dibungkus try/catch: IndexedDB bisa tidak tersedia (mode privat, dll) dan aplikasi tetap jalan tanpa cache.
import { createStore, del, get, set } from "idb-keyval";
import { safeBuyUrl, type IbpItem } from "./ibp.ts";

/** Naikkan bila bentuk IbpItem berubah supaya cache lama dibuang. */
export const SCHEMA_VERSION = 7;
export const CACHE_KEY = `ibp:v${SCHEMA_VERSION}`;
/** Server menyatakan data berlaku maksimal 60 detik (cache-control: max-age=60), jadi lebih sering dari ini tidak ada gunanya. */
export const CACHE_TTL_MS = 60 * 1000;
/** Selama halaman terbuka, data diperiksa ulang tiap interval ini (permintaan bersyarat, murah bila tidak berubah). */
export const POLL_MS = 60 * 1000;
/** Katalog berubah cepat (produk hilang, harga berganti), jadi cache yang lebih tua dari ini dibuang, bukan ditampilkan. */
export const CACHE_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;
/** Di atas usia ini data yang gagal disegarkan diberi peringatan jelas. */
export const STALE_WARN_MS = 5 * 60 * 1000;

export interface Cached {
  at: number; // epoch ms terakhir data dipastikan mutakhir
  etag: string | null;
  items: IbpItem[];
}

/** Penyimpanan kunci-nilai minimal; mudah digantikan di test. */
export interface KV {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  del?(key: string): Promise<void>;
}

let store: ReturnType<typeof createStore> | undefined;
function defaultKV(): KV | null {
  try {
    if (typeof indexedDB === "undefined") return null;
    store ??= createStore("bliic", "cache");
    const s = store;
    return { get: (k) => get(k, s), set: (k, v) => set(k, v, s), del: (k) => del(k, s) };
  } catch {
    return null;
  }
}

/** Hapus cache localStorage versi lama (~900 KB) yang tidak dipakai lagi. */
function purgeLegacy(): void {
  try {
    for (const k of ["bliic:ibp:v1", "bliic:ibp:v2"]) localStorage.removeItem(k);
  } catch {
    /* abaikan */
  }
}

/** Hapus cache dari versi skema sebelumnya (bentuk data lama dan bisa memuat produk yang sudah tidak dijual). */
async function purgeOldSchemas(kv: KV | null): Promise<void> {
  try {
    for (let v = 1; v < SCHEMA_VERSION; v++) await kv?.del?.(`ibp:v${v}`);
  } catch {
    /* abaikan */
  }
}

/** Disk cache is not an authority: reject the entire malformed snapshot, never silently drop rows. */
export function validCachedItems(value: unknown): value is IbpItem[] {
  if (!Array.isArray(value)) return false;
  const codes=new Set<string>();
  const positiveOrNull=(v:unknown)=>v===null||(typeof v==="number"&&Number.isFinite(v)&&v>0);
  for(const raw of value){
    if(!raw||typeof raw!=="object")return false;
    const i=raw as Partial<IbpItem>;
    if(typeof i.code!=="string"||!i.code.trim()||codes.has(i.code)||
       typeof i.name!=="string"||typeof i.operator!=="string"||typeof i.catalogue!=="string"||
       typeof i.search!=="string"||typeof i.price!=="number"||!Number.isFinite(i.price)||i.price<=0||
       i.priceType!=="fixed"||i.currency!=="IDR"||typeof i.available!=="boolean"||
       typeof i.isSmartPick!=="boolean"||typeof i.isWorthIt!=="boolean"||
       !Array.isArray(i.badges)||!i.badges.every(b=>typeof b==="string")||
       ![i.volumeGb,i.validityDays,i.ratePerGbDay,i.days,i.unit].every(positiveOrNull)||
       !(i.buyUrl===null||(typeof i.buyUrl==="string"&&safeBuyUrl(i.buyUrl,i.code)===i.buyUrl)))return false;
    codes.add(i.code);
  }
  return true;
}
export async function readCache(kv: KV | null = defaultKV(), now = Date.now()): Promise<Cached | null> {
  purgeLegacy();
  void purgeOldSchemas(kv);
  try {
    const v = (await kv?.get(CACHE_KEY)) as Partial<Cached> | undefined;
    if (!v || typeof v.at !== "number" || !Number.isFinite(v.at) || v.at > now || !validCachedItems(v.items)) return null;
    if (!isUsableAge(v.at, now)) return null; // terlalu tua: lebih baik muat ulang daripada menampilkan data yang mungkin sudah tidak berlaku
    return { at: v.at, etag: typeof v.etag === "string" ? v.etag : null, items: v.items };
  } catch {
    return null;
  }
}

export async function writeCache(c: Cached, kv: KV | null = defaultKV()): Promise<void> {
  try {
    await kv?.set(CACHE_KEY, c);
  } catch {
    /* kuota penuh atau storage diblokir: abaikan */
  }
}

export const isUsableAge = (at: number, now = Date.now()): boolean =>
  Number.isFinite(at) && at >= 0 && at <= now && now - at <= CACHE_MAX_AGE_MS;

export const isFresh = (c: Pick<Cached, "at">, now = Date.now()): boolean =>
  isUsableAge(c.at, now) && now - c.at < CACHE_TTL_MS;

/** Backoff for ordinary failures, never earlier than Retry-After. Clamp to browser timer range. */
export const pollDelay = (failures: number, notBefore = 0, now = Date.now()): number =>
  Math.min(2_147_483_647, Math.max(Math.min(POLL_MS * 2 ** Math.min(failures, 3), POLL_MS * 5), notBefore - now));

/** Data remain useful for planning, not checkout, when disconnected or stale. */
export function checkoutBlockReason(online:boolean,at:number,now:number):string|null {
  if(!online)return "Offline";
  if(!isUsableAge(at,now)||now-at>STALE_WARN_MS)return "Segarkan harga";
  return null;
}
