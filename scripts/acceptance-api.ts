// Explicit release acceptance: at most two read-only requests, no tokens or raw catalogue output.
import assert from "node:assert/strict";
import { ApiClient } from "../src/api/client.ts";
import { IBP_PATH, parseNetworkIbp } from "../src/api/ibp.ts";
const client = new ApiClient({
  baseUrl: "https://babelii.diofis.net/public-api/v1", retries: 0, timeoutMs: 15000,
  fetchImpl: (input, init) => fetch(input, { ...init, redirect: "error" }),
});
const origin = "https://bliic.diofis.net";
const first = await client.getRaw(IBP_PATH, undefined, { Origin: origin });
assert.equal(first.status, 200, "IBP initial status");
const parsed = parseNetworkIbp(first.json);
const body = first.json as { data: unknown[]; meta: { total: number } };
assert.ok(Array.isArray(body.data) && body.data.length > 0, "Empty IBP catalogue");
assert.equal(body.meta?.total, body.data.length, "Complete IBP count");
assert.ok(parsed.items.length > 0, "No fixed-price products");
const etag = first.headers.etag;
assert.ok(etag, "ETag missing");
const cors = first.headers["access-control-allow-origin"];
assert.ok(cors === "*" || cors === origin, "Web origin not allowed");
const exposed = (first.headers["access-control-expose-headers"] ?? "").toLowerCase().split(",").map(x => x.trim());
assert.ok(exposed.includes("etag") || exposed.includes("*"), "ETag not exposed to browser");
const second = await client.getRaw(IBP_PATH, undefined, { Origin: origin, "If-None-Match": etag });
assert.ok(second.status === 304 || second.status === 200, "Conditional status: " + second.status);
if (second.status === 200) parseNetworkIbp(second.json);
console.log(JSON.stringify({ total: body.data.length, fixed: parsed.items.length, available: parsed.items.filter(i => i.available).length, operators: new Set(parsed.items.map(i => i.operator)).size, initialStatus: first.status, conditionalStatus: second.status, cacheControl: first.headers["cache-control"] ?? null, cors, etagExposed: true }));
if (second.status !== 304) console.warn("Conditional returned 200; 304 remains unconfirmed.");
