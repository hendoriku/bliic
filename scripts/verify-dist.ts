// Verify local production output without contacting the catalogue API.
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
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

const worker=readFileSync(asset("sw.js"),"utf8");
const shellMatch=/^const SHELL_FILES = (\[[^\n]+\]);/m.exec(worker);
assert.ok(shellMatch,"Missing generated app shell");
const shell=JSON.parse(shellMatch[1]) as string[];
assert.ok(shell.includes("index.html")&&shell.includes("manifest.webmanifest"));
const integrityMatch=/^const SHELL_INTEGRITY = (\{[^\n]+\});/m.exec(worker);
assert.ok(integrityMatch,"Missing shell integrity map");
const integrity=JSON.parse(integrityMatch[1]) as Record<string,string>;
assert.equal(Object.keys(integrity).length,shell.length);
for(const file of shell){assert.ok(!/^https?:|^\//i.test(file));const path=asset(file);assert.equal(integrity[file],"sha256-"+createHash("sha256").update(readFileSync(path)).digest("base64"),"Integrity mismatch: "+file);}
for(const link of links.filter(s=>/\.js(?:\?|$)|\.css(?:\?|$)/.test(s)))assert.ok(shell.includes(link.replace(/^\.\//,"").replace(/^\//,"")),"Entry missing from shell: "+link);
const fontAssets = assets.filter(a => /(?:^|[\\/])sora-latin(?:-ext)?-[^/]+\.woff2$/.test(a.file));
assert.equal(fontAssets.length, 2, "Missing bundled Sora font subset");
for (const {file} of fontAssets) {
  assert.ok(shell.includes(file.replaceAll("\\", "/")), "Font missing from offline shell: " + file);
  assert.equal(readFileSync(resolve(root, file)).subarray(0, 4).toString(), "wOF2");
}
assert.match(readFileSync(asset("licenses/Sora-OFL.txt"), "utf8"), /SIL OPEN FONT LICENSE/);
const compressed=(ext:string)=>assets.filter(a=>a.file.startsWith("assets"+sep)&&a.file.endsWith(ext)).reduce((sum,a)=>sum+gzipSync(readFileSync(resolve(root,a.file))).length,0);
const jsGzip=compressed(".js"),cssGzip=compressed(".css");
assert.ok(jsGzip<=135*1024,"JS gzip budget exceeded: "+jsGzip);
assert.ok(cssGzip<=8*1024,"CSS gzip budget exceeded: "+cssGzip);
console.log(JSON.stringify({shellFiles:shell.length,jsGzip,cssGzip,budgetJs:135*1024,budgetCss:8*1024}));
