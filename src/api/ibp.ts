import { durationDays } from "../domain/unlimited.ts";
import { ApiError, errorFromResponse, type ApiClient } from "./client.ts";

export const IBP_PATH = "/catalogue/ibp";

export interface IbpItem {
  code: string;
  name: string;
  catalogue: string;
  operator: string;
  price: number;
  priceType: string;
  currency: string;
  available: boolean;
  volumeGb: number | null;
  validityDays: number | null;
  ratePerGbDay: number | null;
  isSmartPick: boolean;
  isWorthIt: boolean;
  badges: string[];
  buyUrl: string | null;
  /** Masa aktif dalam hari (dari API, atau dibaca dari nama paket, mis. "3 Jam" = 0,125). null bila tidak terbaca. */
  days: number | null;
  /** Biaya per GB per hari (dari API, atau dihitung sendiri). Dihitung sekali saat data masuk. */
  unit: number | null;
  /** Teks pencarian huruf kecil (nama + kode). Dihitung sekali saat data masuk, bukan tiap ketikan. */
  search: string;
}

export interface IbpResult {
  items: IbpItem[];
  /** Semua kunci selain `data` pada respons (meta, links, dsb.) untuk keperluan debug. */
  extra: Record<string, unknown>;
}

const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const num = (v: unknown): number | null => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return null;
};

const positive = (v: unknown): number | null => {
  const n = num(v);
  return n !== null && n > 0 ? n : null;
};

/** Checkout is limited to the known Babelii guest-order endpoint and matching product. */
export function safeBuyUrl(value: unknown, code: string): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.origin !== "https://babelii.diofis.net" || url.username || url.password ||
        url.pathname !== "/guest/order" || url.searchParams.getAll("product_code").length !== 1 ||
        url.searchParams.get("product_code") !== code) return null;
    return url.href;
  } catch {
    return null;
  }
}

function badgeLabel(b: unknown): string {
  if (typeof b === "string") return b;
  if (b && typeof b === "object") {
    const o = b as Record<string, unknown>;
    return str(o.label) || str(o.name) || str(o.code) || JSON.stringify(b);
  }
  return String(b);
}

/** Mengubah satu item mentah menjadi IbpItem; mengembalikan null jika item tidak layak ditampilkan. */
export function normalizeItem(raw: unknown): IbpItem | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const code = str(o.code).trim();
  const price = positive(o.price);
  if (!code || price === null || (o.currency !== undefined && o.currency !== "IDR")) return null;
  const name = str(o.name, code).replace(/\s+/g, " ").trim();
  const volumeGb = positive(o.volume_gb);
  const validityDays = positive(o.validity_days);
  const ratePerGbDay = positive(o.rate_per_gb_day);
  return {
    code,
    name,
    catalogue: str(o.catalogue, "lainnya"),
    operator: str(o.operator, "-"),
    price,
    priceType: str(o.price_type, "fixed"),
    currency: str(o.currency, "IDR"),
    available: o.available !== false,
    volumeGb,
    validityDays,
    ratePerGbDay,
    isSmartPick: o.is_smart_pick === true,
    isWorthIt: o.is_worth_it === true,
    badges: Array.isArray(o.badges) ? o.badges.map(badgeLabel) : [],
    buyUrl: safeBuyUrl(o.buy_url, code),
    days: durationDays({ validityDays, name }),
    unit: ratePerGbDay !== null ? ratePerGbDay : volumeGb && validityDays ? price / volumeGb / validityDays : null,
    search: `${name} ${code}`.toLowerCase(),
  };
}

export function parseIbp(json: unknown): IbpResult {
  const root = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  const list = Array.isArray(json) ? json : Array.isArray(root.data) ? root.data : null;
  if (list === null) throw new ApiError("Format katalog tidak valid", undefined, undefined, "parse");
  const { data: _data, ...extra } = root;
  const items = list.map(normalizeItem).filter((i): i is IbpItem => i !== null);
  if (list.length > 0 && items.length === 0) throw new ApiError("Tidak ada item katalog yang valid", undefined, undefined, "parse");
  const unique = new Map<string, IbpItem>();
  for (const item of items) if (!unique.has(item.code)) unique.set(item.code, item);
  return { items: [...unique.values()], extra };
}

const MAX_PAGES = 200; // pengaman agar tidak berputar tanpa akhir

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const asInt = (v: unknown): number | null => {
  const n = num(v);
  return n !== null && Number.isInteger(n) ? n : null;
};

/** Tautan halaman berikutnya (gaya Laravel: links.next / next_page_url), bila ada. */
function nextUrl(root: Record<string, unknown>): string | null {
  const candidates = [obj(root.links).next, root.next_page_url, obj(root.meta).next_page_url, root.next];
  const found = candidates.find((c) => typeof c === "string" && c !== "");
  return typeof found === "string" ? found : null;
}

/** Nomor halaman terakhir (meta.last_page / last_page), bila API memakainya. */
function lastPage(root: Record<string, unknown>): number | null {
  const meta = obj(root.meta);
  return asInt(meta.last_page) ?? asInt(root.last_page) ?? asInt(obj(root.pagination).last_page);
}

function currentPage(root: Record<string, unknown>): number {
  return asInt(obj(root.meta).current_page) ?? asInt(root.current_page) ?? asInt(obj(root.pagination).current_page) ?? 1;
}

/**
 * Mengambil seluruh halaman: mengikuti tautan "next" bila ada, atau menelusuri
 * ?page=2..last_page. Hasil digabung menjadi satu respons ({ ...halaman1, data: semua }).
 */
export async function fetchAllPages(client: ApiClient, path = IBP_PATH, initial?: unknown): Promise<unknown> {
  const first = initial === undefined ? await client.getJson(path) : initial;
  const root = obj(first);
  if (!Array.isArray(root.data)) return first; // bukan bentuk berhalaman
  const all: unknown[] = [...root.data];

  let pages = 1;
  let next = nextUrl(root);
  if (!next && (lastPage(root) ?? 1) <= currentPage(root)) return first;
  if (next) {
    const visited = new Set<string>();
    while (next && pages < MAX_PAGES) {
      if (visited.has(next)) throw new ApiError("Pagination katalog berulang", undefined, undefined, "parse");
      visited.add(next);
      const page = obj(await client.getJson(next));
      if (!Array.isArray(page.data) || page.data.length === 0) throw new ApiError("Halaman katalog tidak lengkap", undefined, undefined, "parse");
      all.push(...page.data);
      pages++;
      next = nextUrl(page);
    }
    if (next) throw new ApiError("Batas pagination katalog terlampaui", undefined, undefined, "parse");
  } else {
    const last = lastPage(root);
    if (last !== null && last - currentPage(root) + 1 > MAX_PAGES) throw new ApiError("Batas pagination katalog terlampaui", undefined, undefined, "parse");
    for (let n = currentPage(root) + 1; last !== null && n <= last && pages < MAX_PAGES; n++) {
      const page = obj(await client.getJson(path, { page: n }));
      if (!Array.isArray(page.data) || page.data.length === 0) throw new ApiError("Halaman katalog tidak lengkap", undefined, undefined, "parse");
      all.push(...page.data);
      pages++;
    }
  }

  // Hilangkan duplikat bila ada tumpang tindih antarhalaman.
  const seen = new Set<string>();
  const data = all.filter((r) => {
    const code = str(obj(r).code);
    if (!code) return true;
    if (seen.has(code)) return false;
    seen.add(code);
    return true;
  });
  return { ...root, data, _pages: pages };
}

/**
 * Validate a complete network snapshot before replacing the last known catalogue.
 * parseIbp remains usable for deliberately sampled fixtures.
 * Open-price items are valid API records but cannot be compared in this fixed-price client.
 */
export function parseNetworkIbp(json: unknown): IbpResult {
  const root = obj(json);
  const list = Array.isArray(json) ? json : root.data;
  if (!Array.isArray(list)) throw new ApiError("Format katalog tidak valid", undefined, undefined, "parse");
  const total = obj(root.meta).total;
  if (total !== undefined && (typeof total !== "number" || !Number.isSafeInteger(total) || total < 0 || total !== list.length)) {
    throw new ApiError("Jumlah katalog tidak sesuai meta.total", undefined, undefined, "parse");
  }
  const seen = new Set<string>();
  const items: IbpItem[] = [];
  for (const raw of list) {
    const row = obj(raw);
    const code = str(row.code).trim();
    if (!code || seen.has(code) || typeof row.available !== "boolean" || row.currency !== "IDR") {
      throw new ApiError("Identitas, stok, atau mata uang katalog tidak valid", undefined, undefined, "parse");
    }
    seen.add(code);
    if (row.price_type === "open" && row.price === null) continue;
    const item = normalizeItem(raw);
    if (row.price_type !== "fixed" || !item) {
      throw new ApiError("Harga katalog tidak valid", undefined, undefined, "parse");
    }
    items.push(item);
  }
  const { data: _data, ...extra } = root;
  return { items, extra: Array.isArray(json) ? {} : extra };
}

/** Ambil semua halaman dari jaringan. */
export async function fetchIbp(client: ApiClient): Promise<IbpResult> {
  return parseNetworkIbp(await fetchAllPages(client));
}

export type ConditionalResult =
  | { status: "not-modified" }
  | { status: "ok"; items: IbpItem[]; etag: string | null };

/**
 * Penyegaran hemat: kirim ETag yang tersimpan (If-None-Match). Jika data tidak berubah server menjawab 304
 * tanpa isi, jadi tidak ada unduhan, parsing, maupun render ulang. ETag hanya disimpan untuk respons satu halaman
 * (bila API berhalaman, seluruh halaman diambil dan ETag dibuang karena hanya mewakili halaman pertama).
 */
export async function fetchIbpConditional(client: ApiClient, etag: string | null): Promise<ConditionalResult> {
  const first = await client.getRaw(IBP_PATH, undefined, etag ? { "If-None-Match": etag } : undefined);
  if (first.status === 304) {
    if (!etag) throw new ApiError("304 tanpa ETag tersimpan", 304, undefined, "parse");
    return { status: "not-modified" };
  }
  if (first.status < 200 || first.status >= 300) throw errorFromResponse(IBP_PATH, first);
  if (first.json === null) throw new ApiError(`Respons ${IBP_PATH} bukan JSON`, first.status, first.text.slice(0, 500), "parse");
  const root = obj(first.json);
  const paged = nextUrl(root) !== null || (lastPage(root) ?? 1) > currentPage(root);
  if (paged) return { status: "ok", items: parseNetworkIbp(await fetchAllPages(client, IBP_PATH, first.json)).items, etag: null };
  return { status: "ok", items: parseNetworkIbp(first.json).items, etag: first.headers["etag"] ?? null };
}
