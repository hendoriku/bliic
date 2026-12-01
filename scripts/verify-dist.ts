// Verify local production output without contacting the catalogue API.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, relative, isAbsolute, sep } from "node:path";
import { TABS } from "../src/tabs.ts";

const root = resolve("dist");
const html = readFileSync(resolve(root, "index.html"), "utf8");
function asset(url: string, base = "https://local.invalid/"): string {
  const parsed = new URL(url, base);
  assert.equal(parsed.origin, "https://local.invalid", "External asset reference is not a local artifact: " + url);
  const path = resolve(root, "." + decodeURIComponent(parsed.pathname));
  const rel = relative(root, path);
  assert.ok(rel && !isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep), "Unsafe path: " + url);
  assert.ok(statSync(path).isFile() && statSync(path).size > 0, "Empty or missing artifact: " + url);
  return path;
}
const links = [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"/gi)].map(m => m[1]);
for (const link of links.filter(s => !/^https?:\/\//i.test(s))) asset(link);
assert.ok(links.some(s => /\.js(?:\?|$)/.test(s)), "Missing JS entry");
assert.ok(links.some(s => /\.css(?:\?|$)/.test(s)), "Missing CSS entry");
const manifest = JSON.parse(readFileSync(asset("manifest.webmanifest"), "utf8"));
assert.equal(manifest.start_url, "./");
assert.equal(manifest.scope, "./");
assert.deepEqual(manifest.shortcuts.map((s: {url: string}) => s.url), TABS.map(t => "./#" + t));
for (const icon of [...manifest.icons, ...manifest.shortcuts.flatMap((s: {icons: unknown[]}) => s.icons)]) asset(icon.src);
const assets = readdirSync(root, {recursive: true, withFileTypes: true}).filter(e => e.isFile()).map(e => {
  const p = resolve(e.parentPath, e.name);
  return { file: relative(root, p), bytes: statSync(p).size };
});
const total = assets.reduce((n, a) => n + a.bytes, 0);
console.log(JSON.stringify({ files: assets.length, totalBytes: total, bundles: assets.filter(a => /\.(js|css)$/.test(a.file)) }, null, 2));
