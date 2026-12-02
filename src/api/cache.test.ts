import test from "node:test";
import assert from "node:assert/strict";
import { checkoutBlockReason, STALE_WARN_MS, CACHE_KEY, CACHE_MAX_AGE_MS, CACHE_TTL_MS, SCHEMA_VERSION, isFresh, isUsableAge, pollDelay, POLL_MS, readCache, writeCache, type KV } from "./cache.ts";
import { normalizeItem } from "./ibp.ts";

const memory = (): KV & { has(k: string): boolean } => {
  const m = new Map<string, unknown>();
  return { get: async (k) => m.get(k), set: async (k, v) => void m.set(k, v), del: async (k) => void m.delete(k), has: (k) => m.has(k) };
};
const items = [normalizeItem({ code: "A", name: "Paket A", price: 1000 })!];

test("tulis lalu baca cache (item sudah ternormalisasi, ETag ikut)", async () => {
  const kv = memory();
  await writeCache({ at: 1000, etag: '"abc"', items }, kv);
  assert.deepEqual(await readCache(kv, 1000), { at: 1000, etag: '"abc"', items });
});

test("cache kosong atau bentuknya salah -> null", async () => {
  const kv = memory();
  assert.equal(await readCache(kv), null);
  await kv.set(CACHE_KEY, { at: "bukan angka", items: "bukan array" });
  assert.equal(await readCache(kv), null);
});

test("tanpa IndexedDB (null) atau storage yang melempar error tidak merusak aplikasi", async () => {
  assert.equal(await readCache(null), null);
  await assert.doesNotReject(writeCache({ at: 1, etag: null, items }, null));
  const bad: KV = { get: async () => { throw new Error("x"); }, set: async () => { throw new Error("x"); } };
  assert.equal(await readCache(bad), null);
  await assert.doesNotReject(writeCache({ at: 1, etag: null, items }, bad));
});

test("kesegaran mengikuti TTL", () => {
  assert.equal(isFresh({ at: 0 }, CACHE_TTL_MS - 1), true);
  assert.equal(isFresh({ at: 0 }, CACHE_TTL_MS), false);
});

test("cache yang lebih tua dari batas umur dibuang (tidak ditampilkan)", async () => {
  const kv = memory();
  await writeCache({ at: 1000, etag: null, items }, kv);
  assert.ok(await readCache(kv, 1000 + CACHE_MAX_AGE_MS)); // tepat di batas masih dipakai
  assert.equal(await readCache(kv, 1000 + CACHE_MAX_AGE_MS + 1), null);
});

test("cache dari skema lama dihapus agar produk yang sudah tidak dijual tidak muncul lagi", async () => {
  const kv = memory();
  for (let v = 1; v < SCHEMA_VERSION; v++) await kv.set(`ibp:v${v}`, { at: Date.now(), items });
  await readCache(kv);
  await new Promise((r) => setTimeout(r, 5));
  for (let v = 1; v < SCHEMA_VERSION; v++) assert.equal(kv.has(`ibp:v${v}`), false);
});

test("timestamp cache tidak valid atau berada di masa depan ditolak", async () => {
  const kv = memory();
  for (const at of [NaN, Infinity, 1001]) {
    await kv.set(CACHE_KEY, { at, etag: null, items });
    assert.equal(await readCache(kv, 1000), null);
  }
});

test("umur snapshot memori mengikuti batas cache yang sama", () => {
  assert.equal(isUsableAge(1000, 1000 + CACHE_MAX_AGE_MS), true);
  assert.equal(isUsableAge(1000, 1001 + CACHE_MAX_AGE_MS), false);
  assert.equal(isFresh({ at: 1001 }, 1000), false);
});

test("polling menghormati cooldown server dan backoff normal", () => {
  assert.equal(pollDelay(0, 0, 1000), POLL_MS);
  assert.equal(pollDelay(20, 0, 1000), POLL_MS * 5);
  assert.equal(pollDelay(1, 601000, 1000), 600000);
});

test("malformed cached row, duplicate identity or unsafe URL rejects complete snapshot",async()=>{
  const kv=memory();const i=items[0];
  for(const broken of [[null],[{...i,name:42}],[{...i,price:Infinity}],[{...i,available:"true"}],[{...i,unit:NaN}],[{...i,search:undefined}],[{...i,buyUrl:"https://evil.test/guest/order?product_code=A"}],[i,i]]){
    await kv.set(CACHE_KEY,{at:1000,etag:'"bad"',items:broken});
    assert.equal(await readCache(kv,1000),null);
  }
  await kv.set(CACHE_KEY,{at:1000,etag:null,items:[]});
  assert.deepEqual(await readCache(kv,1000),{at:1000,etag:null,items:[]});
});
test("negative cache timestamp rejected",()=>{assert.equal(isUsableAge(-1,1000),false);});
test("checkout blocks offline or stale snapshots, including invalid timestamps",()=>{
  assert.equal(checkoutBlockReason(false,1000,1000),"Offline");
  assert.equal(checkoutBlockReason(true,1000,1000+STALE_WARN_MS),null);
  assert.equal(checkoutBlockReason(true,1000,1001+STALE_WARN_MS),"Segarkan harga");
  assert.equal(checkoutBlockReason(true,1001,1000),"Segarkan harga");
  assert.equal(checkoutBlockReason(true,1000,1000),null);
});
