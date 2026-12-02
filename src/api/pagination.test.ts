import test from "node:test";
import assert from "node:assert/strict";
import { ApiClient } from "./client.ts";
import { fetchAllPages, fetchIbpConditional, parseIbp, parseNetworkIbp, normalizeItem, safeBuyUrl } from "./ibp.ts";

const BASE = "https://api.test/public-api/v1";
const item = (n: number) => ({ code: `P${n}`, name: `Paket ${n}`, price: 1000 + n, price_type: "fixed", currency: "IDR", available: true });

const clientFor = (handler: (url: URL) => unknown) => {
  const calls: string[] = [];
  const client = new ApiClient({
    baseUrl: BASE,
    retries: 0,
    fetchImpl: async (input) => {
      const url = new URL(String(input));
      calls.push(url.pathname + url.search);
      return new Response(JSON.stringify(handler(url)), { status: 200, headers: { "content-type": "application/json" } });
    },
  });
  return { client, calls };
};

test("mengikuti links.next sampai habis", async () => {
  const { client, calls } = clientFor((u) => {
    const page = Number(u.searchParams.get("page") ?? 1);
    return {
      data: [item(page * 2), item(page * 2 + 1)],
      links: { next: page < 3 ? `${BASE}/catalogue/ibp?page=${page + 1}` : null },
    };
  });
  const r = parseIbp(await fetchAllPages(client));
  assert.equal(r.items.length, 6);
  assert.equal(calls.length, 3);
});

test("menelusuri ?page=n memakai meta.last_page", async () => {
  const { client, calls } = clientFor((u) => {
    const page = Number(u.searchParams.get("page") ?? 1);
    return { data: [item(page)], meta: { current_page: page, last_page: 4, total: 4 } };
  });
  const r = parseIbp(await fetchAllPages(client));
  assert.deepEqual(r.items.map((i) => i.code), ["P1", "P2", "P3", "P4"]);
  assert.equal(calls.length, 4);
});

test("tanpa pagination: satu request saja", async () => {
  const { client, calls } = clientFor(() => ({ data: [item(1), item(2)] }));
  assert.equal(parseIbp(await fetchAllPages(client)).items.length, 2);
  assert.equal(calls.length, 1);
});

test("duplikat antarhalaman dibuang", async () => {
  const { client } = clientFor((u) => {
    const page = Number(u.searchParams.get("page") ?? 1);
    return { data: [item(1), item(page)], meta: { current_page: page, last_page: 2 } };
  });
  assert.equal(parseIbp(await fetchAllPages(client)).items.length, 2);
});

test("tautan next ke host lain ditolak", async () => {
  const { client } = clientFor(() => ({ data: [item(1)], links: { next: "https://evil.example/x?page=2" } }));
  await assert.rejects(fetchAllPages(client), /di luar origin/);
});

// ---- penyegaran bersyarat (ETag) ----
const clientWith = (respond: (headers: Headers) => Response) => {
  const seen: Headers[] = [];
  const client = new ApiClient({
    baseUrl: BASE,
    retries: 0,
    fetchImpl: async (_input, init) => {
      const h = new Headers(init?.headers as HeadersInit);
      seen.push(h);
      return respond(h);
    },
  });
  return { client, seen };
};
const jsonRes = (body: unknown, etag?: string) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json", ...(etag ? { etag } : {}) } });

test("bersyarat: mengirim If-None-Match dan 304 berarti tidak berubah (tanpa isi)", async () => {
  const { client, seen } = clientWith((h) => (h.get("if-none-match") === '"v1"' ? new Response(null, { status: 304 }) : jsonRes({ data: [] })));
  assert.deepEqual(await fetchIbpConditional(client, '"v1"'), { status: "not-modified" });
  assert.equal(seen[0].get("if-none-match"), '"v1"');
});

test("bersyarat: tanpa ETag tersimpan -> unduh penuh dan kembalikan ETag baru", async () => {
  const { client, seen } = clientWith(() => jsonRes({ data: [item(1), item(2)] }, '"v2"'));
  const r = await fetchIbpConditional(client, null);
  assert.equal(r.status, "ok");
  if (r.status === "ok") {
    assert.equal(r.items.length, 2);
    assert.equal(r.etag, '"v2"');
  }
  assert.equal(seen[0].get("if-none-match"), null);
});

test("bersyarat: respons berhalaman mengambil semua halaman dan membuang ETag", async () => {
  const { client } = clientWith((h) => jsonRes({ data: [item(1)], meta: { current_page: 1, last_page: 2 } }, '"p1"'));
  // halaman ke-2 dilayani handler yang sama (data tumpang tindih dibuang), cukup memastikan jalur berhalaman dipakai
  const r = await fetchIbpConditional(client, null);
  assert.equal(r.status, "ok");
  if (r.status === "ok") assert.equal(r.etag, null);
});

test("bersyarat: HTTP 500 melempar error", async () => {
  const { client } = clientWith(() => new Response("x", { status: 500 }));
  await assert.rejects(fetchIbpConditional(client, null), /HTTP 500/);
});

test("respons rusak bukan katalog kosong; katalog kosong eksplisit tetap sah", () => {
  assert.throws(() => parseIbp({ error: "maintenance" }), /Format katalog/);
  assert.throws(() => parseIbp({ data: [{ code: "A", price: -1 }] }), /Tidak ada item/);
  assert.deepEqual(parseIbp({ data: [] }).items, []);
  assert.equal(parseIbp({ data: [item(1), item(1)] }).items.length, 1);
});

test("normalisasi menolak harga tidak positif dan mata uang yang tidak didukung", () => {
  for (const price of [0, -100, "NaN", Infinity]) assert.equal(normalizeItem({ code: "A", price }), null);
  assert.equal(normalizeItem({ code: "A", price: 1000, currency: "USD" }), null);
  const valid = normalizeItem({ code: "A", price: 1000, volume_gb: -1, validity_days: 0, rate_per_gb_day: -5 })!;
  assert.deepEqual([valid.volumeGb, valid.validityDays, valid.unit], [null, null, null]);
});

test("tautan pembelian hanya endpoint HTTPS Babelii dengan kode yang cocok", () => {
  const good = "https://babelii.diofis.net/guest/order?product_code=A";
  assert.equal(safeBuyUrl(good, "A"), good);
  for (const url of ["javascript:alert(1)", "http://babelii.diofis.net/guest/order?product_code=A",
    "https://babelii.diofis.net.evil.example/guest/order?product_code=A",
    "https://babelii.diofis.net/guest/order?product_code=B", good + "&product_code=B",
    "https://user@babelii.diofis.net/guest/order?product_code=A",
    "https://babelii.diofis.net/other?product_code=A"]) assert.equal(safeBuyUrl(url, "A"), null);
});

test("pagination rusak atau berulang tidak dianggap katalog lengkap", async () => {
  const loop = clientFor(() => ({ data: [item(1)], links: { next: BASE + "/catalogue/ibp?page=2" } }));
  await assert.rejects(fetchAllPages(loop.client), /berulang/);
  const broken = clientFor(u => u.searchParams.has("page") ? { error: "maintenance" } : { data: [item(1)], meta: { last_page: 2 } });
  await assert.rejects(fetchAllPages(broken.client), /tidak lengkap/);
});

test("conditional pagination tidak mengunduh halaman pertama dua kali", async () => {
  const { client, calls } = clientFor(u => {
    const page = Number(u.searchParams.get("page") ?? 1);
    return { data: [item(page)], meta: { current_page: page, last_page: 2 } };
  });
  const result = await fetchIbpConditional(client, null);
  assert.equal(result.status, "ok");
  if (result.status === "ok") assert.equal(result.items.length, 2);
  assert.equal(calls.length, 2);
});

test("304 tanpa ETag ditolak", async () => {
  const { client } = clientWith(() => new Response(null, { status: 304 }));
  await assert.rejects(fetchIbpConditional(client, null), /304 tanpa ETag/);
});

test("snapshot jaringan memvalidasi meta.total sebelum mengganti katalog", async () => {
  const { client } = clientFor(() => ({ data: [item(1)], meta: { total: 2 } }));
  await assert.rejects(fetchIbpConditional(client, null), /meta.total/);
  assert.equal(parseNetworkIbp({ data: [], meta: { total: 0 } }).items.length, 0);
});

test("stok harus boolean pada respons jaringan dan kode tidak boleh ganda", () => {
  for (const available of [undefined, null, "false", 0]) {
    assert.throws(() => parseNetworkIbp({ data: [{ ...item(1), available }] }), /stok/);
  }
  assert.throws(() => parseNetworkIbp({ data: [item(1), item(1)] }), /Identitas/);
  assert.equal(parseNetworkIbp({ data: [{ ...item(1), available: false }] }).items[0].available, false);
});

test("harga terbuka sah tetapi tidak dibandingkan sebagai harga tetap", () => {
  const open = { ...item(1), price: null, price_type: "open" };
  assert.deepEqual(parseNetworkIbp({ data: [open, item(2)], meta: { total: 2 } }).items.map(i => i.code), ["P2"]);
  assert.equal(parseNetworkIbp({ data: [open], meta: { total: 1 } }).items.length, 0);
  assert.throws(() => parseNetworkIbp({ data: [{ ...item(1), price: -1 }] }), /Harga katalog/);
});

test("snapshot non-paginated tidak menyembunyikan kode ganda sebelum validasi", async () => {
  const { client } = clientFor(() => ({ data: [item(1), item(1)] }));
  const data = await fetchAllPages(client);
  assert.throws(() => parseNetworkIbp(data), /Identitas/);
});

test("extreme derived price metric never poisons otherwise valid cached fields",()=>{
 const overflow=normalizeItem({code:"A",price:1e300,volume_gb:1e-300,validity_days:1})!;
 const underflow=normalizeItem({code:"B",price:1e-300,volume_gb:1e300,validity_days:1})!;
 assert.equal(overflow.unit,null);assert.equal(underflow.unit,null);
 assert.equal(normalizeItem({code:"C",price:1000,volume_gb:10,validity_days:5})?.unit,20);
 assert.equal(normalizeItem({code:"D",price:1000,volume_gb:10,validity_days:5,rate_per_gb_day:21})?.unit,21);
});
