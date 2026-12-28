// Production bundle smoke test using the runner's Chrome and Node 22 WebSocket.
// A deterministic catalogue replaces all external fetches; no production requests or orders.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { resolve, extname, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const dist = resolve("dist");
const profile = await mkdtemp(resolve(tmpdir(), "bliic-chrome-"));
const mime: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };
let shellOffline=false;
let workerOverride:string|null=null;
let indexOverride:string|null=null;
const server = createServer(async (req, res) => {
  if(shellOffline){req.socket.destroy();return;}
  try {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const file = resolve(dist, "." + decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname));
    const override=url.pathname==="/sw.js"?workerOverride:
      url.pathname==="/"||url.pathname==="/index.html"?indexOverride:
      url.pathname==="/__shell_probe"?"<!doctype html><title>Shell probe</title><p>Probe</p>":null;
    if(override!==null){
      res.writeHead(200,{"content-type":url.pathname==="/sw.js"?"text/javascript":"text/html","cache-control":"no-store"});
      res.end(override);return;
    }
    if (!file.startsWith(dist + sep) || !(await stat(file)).isFile()) throw Error("Not found");
    res.writeHead(200, { "content-type": mime[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise<void>((ok, bad) => { server.once("error", bad); server.listen(0, "127.0.0.1", ok); });
const address = server.address();
assert.ok(address && typeof address !== "string");
const origin = "http://127.0.0.1:" + address.port;
const chrome = spawn(process.env.CHROME_BIN || "google-chrome", [
  "--headless=new", "--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage",
  "--disable-background-networking", "--disable-component-update", "--no-sandbox", "--disable-features=BackForwardCache",
  "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
  "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
], { stdio: ["ignore", "ignore", "pipe"] });
let chromeStderr="";
chrome.stderr?.on("data",b=>{chromeStderr=(chromeStderr+String(b)).slice(-8192);});
let spawnError: Error | undefined;
chrome.on("error", e => { spawnError = e; });
let ws: WebSocket | undefined;
const pending = new Map<number, { ok: (v: any) => void; bad: (e: Error) => void }>();
let seq = 0;
const exceptions: string[] = [];
async function until<T>(label: string, get: () => Promise<T>, timeout = 12000): Promise<T> {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const value = await get();
    if (value) return value;
    await delay(100);
  }
  throw Error("Smoke timeout: " + label);
}
function send(method: string, params: object = {}): Promise<any> {
  const id = ++seq;
  return new Promise((ok, bad) => {
    const timer = setTimeout(() => { pending.delete(id); bad(Error("CDP timeout: " + method)); }, 10000);
    pending.set(id, { ok: v => { clearTimeout(timer); ok(v); }, bad: e => { clearTimeout(timer); bad(e); } });
    ws!.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression: string): Promise<any> {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}
async function reloadPage(){
  const old=await evaluate("performance.timeOrigin");
  await send("Page.reload");
  await until("new document after reload",async()=>{try{return (await evaluate("performance.timeOrigin"))!==old;}catch{return false;}});
}
async function check(label: string, expression: string) {
  await until(label, () => evaluate(expression));
  console.log("PASS " + label);
}
try {
  const port = await until("Chrome startup", async () => {
    if (spawnError) throw spawnError;
    if (chrome.exitCode !== null) throw Error("Chrome exited: " + chrome.exitCode);
    try { return (await readFile(resolve(profile, "DevToolsActivePort"), "utf8")).split("\n")[0]; }
    catch { return ""; }
  }, 30000);
  const tabs = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json() as { type: string; webSocketDebuggerUrl: string }[];
  const target = tabs.find(t => t.type === "page");
  assert.ok(target);
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise<void>((ok, bad) => { ws!.addEventListener("open", () => ok(), { once: true }); ws!.addEventListener("error", () => bad(Error("Chrome socket error")), { once: true }); });
  ws.addEventListener("message", e => {
    const m = JSON.parse(String(e.data));
    if (m.id) {
      const p = pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      if (m.error) p.bad(Error(m.error.message)); else p.ok(m.result);
    } else if (m.method === "Runtime.exceptionThrown") exceptions.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Network.setBlockedURLs", { urls: ["https://*", "http://babelii.diofis.net/*"] });
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  const fixture = Array.from({ length: 24 }, (_, i) => ({
    code: "SMOKE" + i, name: "Paket Smoke " + i, operator: i % 2 ? "XL" : "Telkomsel", catalogue: "data-package",
    price: 10000 + i * 1000, price_type: "fixed", currency: "IDR", available: true,
    volume_gb: 10 + i, validity_days: 30, buy_url: "https://babelii.diofis.net/guest/order?product_code=SMOKE" + i,
  }));
  // This executes before React on every navigation, so all API traffic is local.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: 
    "(() => { const sample = " + JSON.stringify(fixture) + "; " +
    "const blocked = new URLSearchParams(location.search).get('smoke') === 'blocked'; " +
    "const data = blocked ? Array.from({length:1500},(_,i)=>({...sample[i%sample.length],code:'LARGE'+i,name:'Large package '+i,buy_url:'https://babelii.diofis.net/guest/order?product_code=LARGE'+i})) : sample; " +
    "if(blocked) for(const key of ['indexedDB','localStorage']) Object.defineProperty(window,key,{get(){throw new DOMException('Blocked','SecurityError')}}); " +
    "const nativeFetch = window.fetch.bind(window); const mock = window.__bliicSmoke = { calls: 0, mode: new URLSearchParams(location.search).get('smoke')==='offline'?'offline':'ok', conditional: 0 }; " +
    "Object.defineProperty(navigator,'onLine',{get:()=>mock.mode!=='offline'}); " +
    "window.fetch = async (input, init) => { const url = new URL(String(input), location.href); " +
    "if (url.origin === location.origin) return nativeFetch(input, init); " +
    "if (!url.pathname.endsWith('/catalogue/ibp')) throw new Error('External fetch blocked'); " +
    "mock.calls++; const etag = new Headers(init?.headers).get('If-None-Match'); if (etag) mock.conditional++; " +
    "if (mock.mode === 'broken') return new Response(JSON.stringify({data: [], meta:{total:1}}), {status:200}); " +
    "if (etag) return new Response(null,{status:304}); " +
    "return new Response(JSON.stringify({data, meta:{total:data.length}}),{status:200,headers:{'Content-Type':'application/json','ETag':'\"smoke-v1\"'}}); }; })();"
  });
  await send("Page.navigate", { url: origin + "/#katalog" });
  const soraLoaded = `[...document.fonts].some(font => font.family.replace(/["']/g, '') === 'Sora' && font.status === 'loaded') && getComputedStyle(document.body).fontFamily.startsWith('Sora')`;
  await check("bundled Sora loads", soraLoaded);
  await check("cold load and catalogue", "document.querySelector('.count')?.textContent.includes('24 paket')");
  await check("single initial request", "window.__bliicSmoke.calls === 1");
  await evaluate("document.querySelector('#tab-mitra').click();true");
  await check("partner centre reuses catalogue without new request","document.querySelector('[data-partner-count]')?.dataset.partnerCount==='24' && window.__bliicSmoke.calls===1 && location.hash==='#mitra'");
  await check("partner contact is explicit and official","document.querySelector('[data-partner-contact]')?.href==='https://babelii.diofis.net/contact' && !document.querySelector('[data-buy-link]')");
  await evaluate("(() => {const s=document.querySelector('#partner-catalogue');s.value='electric-quota';s.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#partner-available').click();return true;})()");
  await check("public playground generates safe read-only URL","document.querySelector('[data-partner-api-open]')?.href==='https://babelii.diofis.net/public-api/v1/catalogue/electric-quota?available=1' && window.__bliicSmoke.calls===1");
  await evaluate("(() => {const s=document.querySelector('#partner-language');s.value='python';s.dispatchEvent(new Event('change',{bubbles:true}));return true;})()");
  await check("partner multilingual snippets are local","document.querySelector('[data-partner-code]')?.textContent.includes('urllib.request') && window.__bliicSmoke.calls===1");
  await evaluate("document.querySelector('#tab-katalog').click();true");
  await check("consumer catalogue preserved after partner navigation","document.querySelector('.count')?.textContent.includes('24 paket')");
  await check("safe checkout link", "!!document.querySelector('a[data-buy-link][href^=\"https://babelii.diofis.net/guest/order?product_code=SMOKE\"]')");
  await evaluate("document.querySelector('#tab-katalog').focus(); document.querySelector('#tab-katalog').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true})); true");
  await check("keyboard tab navigation", "document.activeElement?.id === 'tab-rekomendasi' && document.querySelector('#active-panel').getAttribute('aria-labelledby') === 'tab-rekomendasi' && !!document.querySelector('.form')");
  await evaluate("document.querySelector('.internet-cost-planner summary').click(); true");
  await check("cost simulation default results", "document.querySelectorAll('[data-plan-cost]').length === 3 && Number(document.querySelector('[data-plan-cost]').dataset.planCost) === 30000");
  await evaluate("(() => { const e=document.querySelector('#planner-budget'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'1'); e.dispatchEvent(new Event('input',{bubbles:true})); return true; })()");
  await check("cost simulation hard total budget", "document.querySelector('.planner-body [role=status]')?.textContent.includes('Tidak ada paket') && document.querySelectorAll('[data-plan-cost]').length === 0");
  await evaluate("(() => { const e=document.querySelector('#planner-budget'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,''); e.dispatchEvent(new Event('input',{bubbles:true})); return true; })()");
  await check("cost simulation restores and reuses catalogue", "document.querySelectorAll('[data-plan-cost]').length === 3 && window.__bliicSmoke.calls === 1");
  await evaluate("document.querySelector('[data-plan-code=SMOKE0] [data-scenario-from]').click(); true");
  await check("planner transfers package and usage to quota scenario", "document.querySelector('#quota-scenario-package')?.value==='SMOKE0' && document.querySelector('#quota-scenario-daily').value==='1' && document.querySelector('#quota-scenario-horizon').value==='30' && document.querySelector('#quota-scenario-share').value===''");
  await evaluate("document.querySelector('.recommendation-evidence summary').click(); true");
  await check("recommendation explanation count", "document.querySelector('#recommendation-count')?.textContent.includes('24 dari 24')");
  await evaluate("(() => { const e=document.querySelector('#recommend-objective'); e.value='price'; e.dispatchEvent(new Event('change',{bubbles:true})); return true; })()");
  await check("objective changes ranking", "document.querySelector('#recommend-candidate')?.value === 'SMOKE0' && document.querySelector('#recommend-objective')?.value === 'price'");
  await evaluate("(() => { const e=document.querySelector('#recommend-baseline'); e.value='SMOKE1'; e.dispatchEvent(new Event('change',{bubbles:true})); return true; })()");
  await check("explicit recommendation baseline", "document.querySelector('[data-tradeoff-price]')?.dataset.tradeoffPrice === '-1000' && window.__bliicSmoke.calls===1");
  await evaluate("(() => {const e=document.querySelector('#recommend-candidate');e.value='SMOKE1';e.dispatchEvent(new Event('change',{bubbles:true}));return true;})()");
  await check("recommendation never compares a package with itself","document.querySelector('#recommend-candidate').value==='SMOKE1' && document.querySelector('#recommend-baseline').value==='' && !document.querySelector('[data-recommend-tradeoff]')");
  await evaluate("(() => {const e=document.querySelector('#recommend-candidate');e.value='SMOKE0';e.dispatchEvent(new Event('change',{bubbles:true}));return true;})()");
  await evaluate("if(!document.querySelector('.quota-scenario').open) document.querySelector('.quota-scenario summary').click(); true");
  await check("quota scenario has no implicit assumption", "!!document.querySelector('#quota-scenario-share') && document.querySelector('#quota-scenario-share').value==='' && !document.querySelector('[data-quota-scenario]')");
  await evaluate("(() => { const e=document.querySelector('#quota-scenario-package'); e.value='SMOKE0'; e.dispatchEvent(new Event('change',{bubbles:true})); return true; })()");
  await check("scenario requires explicit share", "document.querySelector('#quota-scenario-package').value==='SMOKE0' && !document.querySelector('[data-quota-scenario]')");
  await evaluate("(() => { const e=document.querySelector('#quota-scenario-share'); e.value='50'; e.dispatchEvent(new Event('change',{bubbles:true})); return true; })()");
  await check("quota sensitivity 50 percent", "document.querySelector('[data-nominal-cost]')?.dataset.nominalCost==='30000' && document.querySelector('[data-scenario-cost]')?.dataset.scenarioCost==='60000' && document.querySelector('[data-extra-cost]')?.dataset.extraCost==='30000'");
  await evaluate("(() => { const e=document.querySelector('#quota-scenario-share'); e.value='100'; e.dispatchEvent(new Event('change',{bubbles:true})); return true; })()");
  await check("nominal scenario and ranking unchanged", "document.querySelector('[data-scenario-cost]')?.dataset.scenarioCost==='30000' && document.querySelector('[data-extra-cost]')?.dataset.extraCost==='0' && document.querySelector('#recommend-candidate').value==='SMOKE0' && window.__bliicSmoke.calls===1");
  await evaluate("(() => { const e=document.querySelector('input[placeholder=\"mis. 50000\"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'1'); e.dispatchEvent(new Event('input',{bubbles:true})); return true; })()");
  await check("no silent relaxation and reconciled exclusion", "document.querySelector('[data-exclusion=budget]')?.textContent==='24' && !document.querySelector('[data-recommend-tradeoff]')");
  await evaluate("document.querySelector('#tab-bantu').click(); true");
  await check("wizard rendering", "!!document.querySelector('[role=progressbar]')");
  await evaluate("document.querySelector('#tab-operator').click(); true");
  await check("operator rendering", "!!document.querySelector('.adv-title')");
  await evaluate("document.querySelector('#tab-katalog').click(); true");
  await check("catalogue restored", "document.querySelector('.count')?.textContent.includes('24 paket')");
  await evaluate("document.querySelector('.updated button').click(); document.querySelector('.updated button').click(); true");
  await check("conditional refresh and single flight", "window.__bliicSmoke.calls === 2 && window.__bliicSmoke.conditional === 1 && document.querySelector('.updated')?.textContent.includes('Data diperbarui')");
  await evaluate("window.__bliicSmoke.mode='broken'; document.querySelector('.updated button').click(); true");
  await check("invalid snapshot preserves displayed catalogue", "document.querySelector('.updated .warn')?.textContent.includes('Gagal menyegarkan') && document.querySelector('.count')?.textContent.includes('24 paket')");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await check("mobile viewport", "window.innerWidth === 390 && !!document.querySelector('#active-panel')");
  await reloadPage();
  await check("warm cache survives page reload", "document.querySelector('.count')?.textContent.includes('24 paket') && window.__bliicSmoke.calls === 0");
  await evaluate("window.__bliicSmoke.mode='offline'; document.querySelector('.updated button').click(); true");
  await check("offline refresh does not send a request", "window.__bliicSmoke.calls === 0 && document.querySelector('.updated .warn')?.textContent.includes('Tidak ada koneksi')");
  await check("offline checkout blocked but analysis available", "!!document.querySelector('[data-offline-status]') && !!document.querySelector('[data-checkout-blocked]') && !document.querySelector('a[data-buy-link]')");
  await evaluate("window.__bliicSmoke.mode='ok'; window.dispatchEvent(new Event('online')); true");
  await check("online recovery revalidates cache", "window.__bliicSmoke.calls === 1 && window.__bliicSmoke.conditional === 1 && !document.querySelector('.updated .warn')");
  await check("checkout returns after reconnect", "!!document.querySelector('a[data-buy-link]') && !document.querySelector('[data-offline-status]')");
  await send("Page.navigate", { url: origin + "/?smoke=blocked#katalog" });
  await check("storage blocked and 1500 catalogue entries", "document.querySelector('.count')?.textContent.includes('1500 paket') && window.__bliicSmoke.calls === 1");
  await check("large catalogue is virtualized", "document.querySelectorAll('[data-item]').length > 0 && document.querySelectorAll('[data-item]').length < 100");
  await check("accessible virtual table total", "document.querySelector('.ptable')?.getAttribute('aria-rowcount') === '1501'");
  await evaluate("const q=document.querySelector('input[type=search]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(q,'LARGE1499'); q.dispatchEvent(new Event('input',{bubbles:true})); true");
  await check("search large catalogue", "document.querySelector('.count')?.textContent.trim() === '1 paket' && !!document.querySelector('a[data-buy-link][href$=LARGE1499]')");
  await evaluate("document.querySelector('#tab-operator').click(); true");
  await check("operator accessible choice", "!!document.querySelector('[role=radiogroup] [role=radio][tabindex=\"0\"]')");
  await evaluate("const b=document.querySelector('[role=radiogroup] [role=radio][tabindex=\"0\"]'); b.focus(); b.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true})); true");
  await check("operator radio keyboard selection", "document.activeElement?.getAttribute('role') === 'radio' && document.activeElement?.getAttribute('aria-checked') === 'true'");
  await send("Page.navigate", { url: origin + "/#katalog" });
  await check("watchlist test catalogue restored", "document.querySelector('.count')?.textContent.includes('24 paket')");
  await evaluate("document.querySelector('.package-tools summary').click(); true");
  await check("package tools opens", "!!document.querySelector('#package-tools-query')");
  await evaluate("(() => { const e=document.querySelector('#package-tools-query'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'SMOKE'); e.dispatchEvent(new Event('input',{bubbles:true})); return true; })()");
  await check("bounded shortlist search", "document.querySelectorAll('[data-compare-code]').length === 8");
  await evaluate("(() => { const b=document.querySelectorAll('[data-compare-code]'); b[0].click(); return true; })()");
  await check("first comparison item", "document.querySelectorAll('[data-compared]').length === 1");
  await evaluate("document.querySelectorAll('[data-compare-code]')[1].click(); true");
  await check("second comparison item", "document.querySelectorAll('[data-compared]').length === 2");
  await evaluate("document.querySelectorAll('[data-compare-code]')[2].click(); true");
  await check("comparison limit", "document.querySelectorAll('[data-compared]').length === 3 && document.querySelectorAll('[data-compare-code]')[3].disabled");
  await evaluate("document.querySelector('[data-watch-code]').click(); true");
  await check("watchlist initial observation saved", "!!document.querySelector('[data-watched] [data-watch-delta=\"0\"]') && JSON.parse(localStorage.getItem('bliic:watchlist:v1')).length === 1");
  await reloadPage();
  await check("watchlist reload catalogue", "document.querySelector('.count')?.textContent.includes('24 paket') && window.__bliicSmoke.calls === 0");
  await evaluate("document.querySelector('.package-tools summary').click(); true");
  await check("watchlist survives reload", "document.querySelectorAll('[data-watched]').length === 1");
  await evaluate("document.querySelector('[data-watched] button[aria-label]').click(); true");
  await check("watchlist removal", "document.querySelectorAll('[data-watched]').length === 0 && localStorage.getItem('bliic:watchlist:v1') === null");
  await evaluate("(() => {const k='bliic:watchlist:v1',v='{\"unknown\":true}';localStorage.setItem(k,v);window.dispatchEvent(new StorageEvent('storage',{key:k,newValue:v,storageArea:localStorage}));return true;})()");
  await check("watchlist external change blocks edits","!!document.querySelector('[data-watch-storage-blocked]') && document.querySelector('[data-direct-watch]')?.disabled");
  await evaluate("document.querySelector('#watch-storage-reload').click();true");
  await check("corrupt watchlist is preserved before explicit reset","!!document.querySelector('#watch-reset-request') && JSON.parse(localStorage.getItem('bliic:watchlist:v1')).unknown===true");
  await evaluate("document.querySelector('#watch-reset-request').click();true");
  await check("watchlist reset requires confirmation","!!document.querySelector('#watch-reset-confirm') && localStorage.getItem('bliic:watchlist:v1')!==null");
  await evaluate("document.querySelector('#watch-reset-confirm').click();true");
  await check("explicit watchlist reset recovers","!document.querySelector('[data-watch-storage-blocked]') && localStorage.getItem('bliic:watchlist:v1')===null");
  await evaluate("document.querySelector('.package-tools summary').click(); true");
  await check("catalogue direct actions visible", "!!document.querySelector('.ptable [data-direct-compare]') && !!document.querySelector('.ptable [data-direct-watch]')");
  const chosenCode=await evaluate("document.querySelector('.ptable [data-direct-compare]').dataset.directCompare");
  await evaluate("document.querySelector('.ptable [data-direct-compare]').click(); true");
  await check("direct catalogue selection", "document.querySelector('.ptable [data-direct-compare]').getAttribute('aria-pressed')==='true'");
  await evaluate("document.querySelector('#tab-rekomendasi').click(); true");
  await check("comparison count retained across tabs", "document.querySelector('#open-package-tools')?.textContent.includes('1 dibandingkan')");
  await evaluate("document.querySelector('#open-package-tools').click(); true");
  await check("shared comparison opens selected package", "document.querySelector('.package-tools')?.open && Array.from(document.querySelectorAll('[data-compared]')).some(e=>e.dataset.compared==="+JSON.stringify(chosenCode)+")");
  await evaluate("document.querySelector('.package-tools summary').click(); true");
  await evaluate("document.querySelector('.ptable [data-direct-watch]').click(); true");
  await check("direct watch from catalogue", "JSON.parse(localStorage.getItem('bliic:watchlist:v1')).length===1 && document.querySelector('.ptable [data-direct-watch]').getAttribute('aria-pressed')==='true'");
  await evaluate("document.querySelector('.package-tools summary').click(); true");
  await check("shared watchlist visible", "document.querySelectorAll('[data-watched]').length===1");
  await evaluate("document.querySelector('.watch-history summary').click();true");
  await check("price chart does not fabricate history from one point","!!document.querySelector('[data-price-insufficient]') && !document.querySelector('[data-price-chart]')");
  await check("watch history records observed baseline only","document.querySelectorAll('[data-price-event]').length===1 && document.querySelector('[data-price-event]').dataset.priceEvent==='priced' && document.querySelector('[data-history-min]').dataset.historyMin===document.querySelector('[data-history-max]').dataset.historyMax");
  await evaluate("document.querySelector('#tab-rekomendasi').click(); true");
  await evaluate("document.querySelector('.profile-dashboard summary').click(); true");
  await check("profile explicitly opt-in", "!!document.querySelector('#save-profile') && localStorage.getItem('bliic:usage-profile:v1')===null && !document.querySelector('[data-profile-dashboard]')");
  await evaluate("(() => {const e=document.querySelector('#profile-budget');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'20000');e.dispatchEvent(new Event('input',{bubbles:true}));return true;})()");
  await evaluate("document.querySelector('#save-profile').click(); true");
  await check("profile dashboard cost and budget shortfall", "document.querySelector('[data-profile-demand]')?.dataset.profileDemand==='30' && document.querySelector('[data-profile-gap]')?.dataset.profileGap==='10000' && JSON.parse(localStorage.getItem('bliic:usage-profile:v1')).budget===20000");
  await evaluate("document.querySelector('#apply-profile').click(); true");
  await check("profile transfers exact budget and usage", "document.querySelector('#planner-budget')?.value==='20000' && document.querySelector('#planner-daily')?.value==='1' && document.querySelector('#planner-horizon')?.value==='30'");
  await reloadPage();
  await check("profile reload recommendation", "document.querySelector('.profile-dashboard summary')?.textContent.includes('tersimpan')");
  await evaluate("document.querySelector('.profile-dashboard summary').click(); true");
  await check("saved profile dashboard persists", "document.querySelector('[data-profile-gap]')?.dataset.profileGap==='10000'");
  await evaluate("document.querySelector('#clear-profile').click(); true");
  await check("profile deletion", "localStorage.getItem('bliic:usage-profile:v1')===null && !document.querySelector('[data-profile-dashboard]')");
  await check("app shell worker controls page", "!!navigator.serviceWorker.controller");
  await check("app shell cache contains only local static assets", "(async()=>{const names=(await caches.keys()).filter(n=>n.startsWith('bliic-shell:'));if(names.length!==1)return false;const keys=await (await caches.open(names[0])).keys();return keys.some(k=>k.url.endsWith('/index.html'))&&keys.every(k=>new URL(k.url).origin===location.origin&&!k.url.includes('/catalogue/')&&!k.url.includes('/guest/'));})()");
  shellOffline=true;
  await send("Page.navigate", {url:origin+"/?smoke=offline#katalog"});
  await check("offline cold reload serves app shell and cached catalogue", "location.search==='?smoke=offline' && window.__bliicSmoke?.mode==='offline' && window.__bliicSmoke.calls===0 && document.querySelector('.count')?.textContent.includes('24 paket') && document.querySelector('.updated .warn')?.textContent.includes('Tidak ada koneksi')");
  await check("bundled Sora loads offline", soraLoaded);
  await check("offline cold reload has no checkout links", "!!document.querySelector('[data-checkout-blocked]') && !document.querySelector('a[data-buy-link]')");
  // Modify only the synthetic test profile's IndexedDB; no production data or clock alteration.
  await evaluate("(async()=>{const db=await new Promise((ok,bad)=>{const r=indexedDB.open('bliic');r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)});await new Promise((ok,bad)=>{const t=db.transaction('cache','readwrite');const s=t.objectStore('cache');const r=s.get('ibp:v7');r.onsuccess=()=>s.put({...r.result,at:Date.now()-4*86400000},'ibp:v7');t.oncomplete=ok;t.onerror=()=>bad(t.error);});db.close();return true;})()");
  await reloadPage();
  await check("expired cache offline hides catalogue and checkout", "document.querySelector('.state.error')?.textContent.includes('Tidak ada koneksi') && !document.querySelector('.count') && !document.querySelector('a[data-buy-link]') && window.__bliicSmoke.calls===0");
  await check("local data remains manageable without catalogue", "!!document.querySelector('.local-data-controls')");
  await evaluate("document.querySelector('.local-data-controls summary').click(); true");
  await evaluate("Array.from(document.querySelectorAll('.local-data-controls button')).find(b=>b.textContent==='Hapus watchlist').click(); true");
  await check("offline watchlist deletion", "localStorage.getItem('bliic:watchlist:v1')===null");
  await evaluate("document.querySelector('#tab-mitra').click();true");
  await check("partner docs available with expired offline catalogue","!!document.querySelector('[data-partner-no-snapshot]') && !!document.querySelector('[data-partner-code]') && window.__bliicSmoke.calls===0");
  await evaluate("document.querySelector('#tab-saya').click(); true");
  await check("personal ledger works with expired catalogue offline","!!document.querySelector('.personal-dashboard') && !document.querySelector('.state.error') && window.__bliicSmoke.calls===0");
  await evaluate("document.querySelector('#personal-add').click(); true");
  await check("personal entry manual form","!!document.querySelector('.personal-form') && localStorage.getItem('bliic:personal-ledger:v1')===null");
  await evaluate("(() => { const f=document.querySelector('.personal-form');const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}; for(const [k,v] of Object.entries({name:'Manual test',operator:'XL',price:'60000',purchase:day(0),activation:day(-0),expiry:day(30),quota:'40'}))f.elements[k].value=v; f.requestSubmit(); return true; })()");
  await check("personal expense recorded without network","document.querySelector('[data-personal-expense]')?.dataset.personalExpense==='60000' && document.querySelector('[data-personal-active]')?.dataset.personalActive==='1' && window.__bliicSmoke.calls===0");
  await reloadPage();
  await check("personal ledger survives offline reload","location.hash==='#saya' && document.querySelector('[data-personal-expense]')?.dataset.personalExpense==='60000'");
  await evaluate("document.querySelector('[data-add-reading]').click(); true");
  await evaluate("(() => { const f=document.querySelector('.personal-entry form');f.elements.remaining.value='30';f.requestSubmit();return true;})()");
  await check("manual reading persists without invented forecast","document.querySelector('.personal-readings')?.textContent.includes('30 GB') && !document.querySelector('[data-consumption-rate]')");
  await evaluate("document.querySelector('[data-close-entry]').click(); true");
  await evaluate("(() => { const f=document.querySelector('.personal-entry form');f.elements.final.value='10';f.requestSubmit();return true;})()");
  await check("confirmed closing economic calculation","document.querySelector('[data-actual-used]')?.dataset.actualUsed==='30' && document.querySelector('[data-actual-cost]')?.dataset.actualCost==='2000' && document.querySelector('[data-personal-active]')?.dataset.personalActive==='0'");
  await evaluate("document.querySelector('.personal-history summary').click(); true");
  await check("historical cost weighted from confirmed record","document.querySelector('[data-history-known]')?.dataset.historyKnown==='1' && document.querySelector('[data-history-cost]')?.dataset.historyCost==='2000'");
  await evaluate("document.querySelector('.ledger-backup summary').click(); true");
  await evaluate("document.querySelector('#ledger-export').click(); true");
  await check("manual backup contains only ledger schema","JSON.parse(document.querySelector('#ledger-export-text').value).entries.length===1 && JSON.parse(document.querySelector('#ledger-export-text').value).version===1");
  const ledgerBackup=await evaluate("document.querySelector('#ledger-export-text').value");
  await evaluate("(() => {const e=document.querySelector('#ledger-import-text');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,'{bad');e.dispatchEvent(new Event('input',{bubbles:true}));return true;})()");
  await check("restore requires explicit confirmation","document.querySelector('#ledger-import').disabled");
  await evaluate("document.querySelector('#ledger-replace-confirm').click();document.querySelector('#ledger-import').click();true");
  await check("malformed backup does not replace ledger","document.querySelector('[data-backup-message]')?.textContent.includes('tidak valid') && document.querySelector('[data-personal-expense]')?.dataset.personalExpense==='60000'");
  await evaluate("document.querySelector('#personal-clear').click(); true");
  await check("personal deletion requires confirmation","!!document.querySelector('#personal-confirm-clear') && !!document.querySelector('[data-personal-entry]')");
  await evaluate("document.querySelector('#personal-confirm-clear').click(); true");
  await check("personal data deleted offline","localStorage.getItem('bliic:personal-ledger:v1')===null && !document.querySelector('[data-personal-entry]')");
  await evaluate("(() => {const e=document.querySelector('#ledger-import-text');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,"+JSON.stringify(ledgerBackup)+");e.dispatchEvent(new Event('input',{bubbles:true}));return true;})()");
  await evaluate("document.querySelector('#ledger-replace-confirm').click();document.querySelector('#ledger-import').click();true");
  await check("valid backup restored offline","document.querySelector('[data-personal-expense]')?.dataset.personalExpense==='60000' && JSON.parse(localStorage.getItem('bliic:personal-ledger:v1')).entries.length===1");
  await evaluate("document.querySelector('#personal-new-profile').click();true");
  await check("additional profile form mounted","!!document.querySelector('#personal-save-profile')");
  await evaluate("(() => {const f=document.querySelector('#personal-save-profile').closest('form');f.elements.label.value='Modem';f.elements.monthlyBudget.value='50000';f.requestSubmit();return true;})()");
  await check("v2 migration preserves legacy personal data","JSON.parse(localStorage.getItem('bliic:personal-ledger:v1')).version===2 && document.querySelector('[data-personal-expense]').dataset.personalExpense==='0' && document.querySelector('#personal-profile').selectedOptions[0].text==='Modem'");
  await evaluate("document.querySelector('#personal-add').click();true");
  await evaluate("(() => {const f=document.querySelector('.personal-form');const d=new Date();d.setDate(d.getDate()+30);const expiry=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');f.elements.name.value='Modem test';f.elements.operator.value='XL';f.elements.price.value='20000';f.elements.expiry.value=expiry;f.requestSubmit();return true;})()");
  await check("profile expense isolated and nonempty removal blocked","document.querySelector('[data-personal-expense]').dataset.personalExpense==='20000' && document.querySelector('#personal-remove-profile').disabled");
  await evaluate("(() => {const s=document.querySelector('#personal-profile');s.value='personal';s.dispatchEvent(new Event('change',{bubbles:true}));return true;})()");
  await check("legacy profile keeps original expenses","document.querySelector('[data-personal-expense]').dataset.personalExpense==='60000'");
  await evaluate("(() => {const s=document.querySelector('#personal-profile');s.value='all';s.dispatchEvent(new Event('change',{bubbles:true}));return true;})()");
  await evaluate("document.querySelector('.personal-insights summary').click();true");
  await check("household insight uses recorded scope offline","document.querySelectorAll('[data-insight-month]').length===6 && document.querySelector('[data-insight-total=\\\"80000\\\"]')!==null && !document.querySelector('[data-insight-change]') && window.__bliicSmoke.calls===0");
  await check("household view sums spend without assigning purchases","document.querySelector('[data-personal-expense]').dataset.personalExpense==='80000' && document.querySelector('#personal-add').disabled && document.querySelectorAll('[data-personal-entry]').length===2");
  await evaluate("(() => {const e=document.querySelector('#personal-entry-filter');e.value='closed';e.dispatchEvent(new Event('change',{bubbles:true}));return true;})()");
  await check("personal status filter preserves household spending","document.querySelectorAll('[data-personal-entry]').length===1 && document.querySelector('[data-personal-expense]').dataset.personalExpense==='80000'");
  await evaluate("(() => {const e=document.querySelector('#personal-entry-filter');e.value='all';e.dispatchEvent(new Event('change',{bubbles:true}));return true;})()");
  await evaluate("document.querySelector('.personal-decision summary').click();true");
  await check("household decision keeps independent budgets and evidence","document.querySelectorAll('[data-household-profile]').length===2 && Array.from(document.querySelectorAll('[data-household-spend]')).map(e=>Number(e.dataset.householdSpend)).reduce((a,b)=>a+b,0)===80000 && !document.querySelector('#renewal-plan')");
  await evaluate("(() => {const s=document.querySelector('#personal-profile');s.value=s.options[1].value;s.dispatchEvent(new Event('change',{bubbles:true}));return true;})()");
  await check("offline renewal source is scoped","document.querySelector('#renewal-source')?.options.length===2 && document.querySelector('#renewal-source').options[1].text.includes('Modem test') && document.querySelector('#renewal-plan').disabled && !!document.querySelector('[data-renewal-unavailable]')");
  await evaluate("document.querySelector('#renewal-use-budget').click();true");
  await check("renewal explicitly applies remaining budget","document.querySelector('#renewal-budget')?.value==='30000' && document.querySelector('#renewal-daily')?.value===''");
  await check("unknown expiry evidence does not invent waste","document.querySelector('[data-insight-expiry-known]')?.dataset.insightExpiryKnown==='0' && !document.querySelector('[data-insight-unused]')");
  await evaluate("(() => {const k='bliic:personal-ledger:v1',v=JSON.stringify({version:1,entries:[]});localStorage.setItem(k,v);window.dispatchEvent(new StorageEvent('storage',{key:k,newValue:v,storageArea:localStorage}));return true;})()");
  await check("external ledger change blocks stale editing","!!document.querySelector('[data-ledger-conflict]') && document.querySelector('#personal-add').disabled");
  await evaluate("document.querySelector('#ledger-reload').click();true");
  await check("explicit reload reconciles ledger","!document.querySelector('[data-ledger-conflict]') && document.querySelector('[data-personal-expense]')?.dataset.personalExpense==='0'");
  await evaluate("(() => {const k='bliic:personal-ledger:v1',v='{\"version\":99,\"entries\":[]}';localStorage.setItem(k,v);window.dispatchEvent(new StorageEvent('storage',{key:k,newValue:v,storageArea:localStorage}));return true;})()");
  await check("unknown ledger version triggers conflict before reload","!!document.querySelector('[data-ledger-conflict]')");
  await evaluate("document.querySelector('#ledger-reload').click();true");
  await evaluate("(() => {const d=document.querySelector('.ledger-backup');if(!d.open)d.querySelector('summary').click();return true;})()");
  await check("unknown ledger remains recoverable and protected","!!document.querySelector('#ledger-recover-raw') && document.querySelector('#ledger-import').disabled && document.querySelector('#personal-add').disabled");
  await evaluate("document.querySelector('#ledger-recover-raw').click();true");
  await check("raw recovery leaves unknown bytes untouched","document.querySelector('#ledger-export-text')?.value===localStorage.getItem('bliic:personal-ledger:v1') && JSON.parse(localStorage.getItem('bliic:personal-ledger:v1')).version===99");
  await evaluate("localStorage.removeItem('bliic:personal-ledger:v1');window.dispatchEvent(new StorageEvent('storage',{key:'bliic:personal-ledger:v1',newValue:null,storageArea:localStorage}));true");
  await evaluate("document.querySelector('#ledger-reload').click();true");
  shellOffline=false;
  await send("Page.navigate",{url:origin+"/?smoke=online#katalog"});
  await check("catalogue recovers after expired offline snapshot","location.search==='?smoke=online' && document.querySelector('.count')?.textContent.includes('24 paket') && !!document.querySelector('a[data-buy-link]')");
  await evaluate("document.querySelector('#tab-saya').click();true");
  await check("personal decision mounted after reconnect","!!document.querySelector('.personal-decision summary')");
  await evaluate("document.querySelector('.personal-decision summary').click();true");
  await check("renewal manual needs explicitly entered","!!document.querySelector('#renewal-daily') && document.querySelector('#renewal-plan').disabled");
  await evaluate("(() => {for(const [id,v] of [['renewal-daily','2'],['renewal-budget','30000'],['renewal-operator','XL']]){const e=document.getElementById(id);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));}const s=document.querySelector('#renewal-horizon');s.value='7';s.dispatchEvent(new Event('change',{bubbles:true}));return true;})()");
  await check("renewal valid explicit scenario","document.querySelector('[data-renewal-demand]')?.dataset.renewalDemand==='14' && !document.querySelector('#renewal-plan').disabled");
  await evaluate("document.querySelector('#renewal-plan').click();true");
  await check("renewal transfers exact scenario without changing saved profile","document.querySelector('#tab-rekomendasi').getAttribute('aria-selected')==='true' && document.querySelector('#planner-daily')?.value==='2' && document.querySelector('#planner-horizon')?.value==='7' && document.querySelector('#planner-budget')?.value==='30000' && document.querySelector('#planner-operator')?.value==='XL' && localStorage.getItem('bliic:usage-profile:v1')===null");
  await check("advanced economics panel mounted","!!document.querySelector('.advanced-economics summary')");
  await evaluate("document.querySelector('.advanced-economics summary').click();true");
  await check("Pareto frontier from existing catalogue","Number(document.querySelector('[data-pareto-count]')?.dataset.paretoCount)>0 && !!document.querySelector('[data-pareto-code]')");
  await evaluate("(() => {const a=document.querySelector('#economic-a');a.value=a.options[1].value;a.dispatchEvent(new Event('change',{bubbles:true}));return true;})()");
  await evaluate("(() => {const b=document.querySelector('#economic-b');b.value=b.options[1].value;b.dispatchEvent(new Event('change',{bubbles:true}));return true;})()");
  await check("sampled break-even explicit pair","document.querySelectorAll('[data-economic-sample]').length===11 && !!document.querySelector('[data-economic-switches]')");
  await evaluate("(() => {const e=document.querySelector('#economic-budget');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'1');e.dispatchEvent(new Event('input',{bubbles:true}));return true;})()");
  await check("Pareto hard budget not relaxed","document.querySelector('[data-pareto-count]')?.dataset.paretoCount==='0' && !document.querySelector('[data-economic-sample]')");
  await evaluate("document.querySelector('.advanced-economics summary').click();true");
  // 320px mobile layout: no page-wide horizontal overflow; inner comparison scrolling is permitted.
  await send("Emulation.setDeviceMetricsOverride",{width:320,height:800,deviceScaleFactor:1,mobile:true});
  for(const tab of ["katalog","rekomendasi","bantu","operator","saya","mitra"]){
    await evaluate("document.querySelector('#tab-"+tab+"').click(); true");
    await check("320px layout "+tab,"document.querySelector('#tab-"+tab+"')?.getAttribute('aria-selected')==='true' && window.innerWidth===320 && document.documentElement.scrollWidth<=321");
  }
  await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await evaluate("document.querySelector('#tab-katalog').click(); true");
  await evaluate("document.querySelector('.ptable [data-direct-watch]').click(); true");
  await check("rollback fixture watchlist saved","JSON.parse(localStorage.getItem('bliic:watchlist:v1')).length===1");
  const watchCode=await evaluate("JSON.parse(localStorage.getItem('bliic:watchlist:v1'))[0].code");
  await evaluate("document.querySelector('#tab-rekomendasi').click(); true");
  await evaluate("document.querySelector('.profile-dashboard summary').click(); true");
  await check("rollback fixture profile form","!!document.querySelector('#save-profile')");
  await evaluate("document.querySelector('#save-profile').click(); true");
  await check("rollback fixture profile saved","JSON.parse(localStorage.getItem('bliic:usage-profile:v1')).dailyGb===1");
  const savedProfile=await evaluate("localStorage.getItem('bliic:usage-profile:v1')");
  await evaluate("(async()=>{const c=await caches.open('unrelated-fixture');await c.put('/__other',new Response('preserve'));return true;})()");
  const originalWorker=await readFile(resolve(dist,"sw.js"),"utf8");
  const originalIndex=await readFile(resolve(dist,"index.html"),"utf8");
  const originalName=await evaluate("(async()=> (await caches.keys()).find(n=>n.startsWith('bliic-shell:')))()");
  assert.ok(originalName);
  const versioned=(version:string)=>originalWorker.replace(/^const SHELL_VERSION = [^\n]+;/m,"const SHELL_VERSION = "+JSON.stringify(version)+";");
  async function requestUpdate(){
    await evaluate("(async()=>{const r=await navigator.serviceWorker.getRegistration();window.__candidateState='none';const track=()=>{const w=r.installing;if(!w)return;window.__candidateState=w.state;w.addEventListener('statechange',()=>window.__candidateState=w.state);};r.addEventListener('updatefound',track,{once:true});await r.update().catch(()=>{});track();return true;})()");
  }
  // Deliberately mixed release: changed index, unchanged integrity map. Must leave old cache active.
  indexOverride=originalIndex.replace("</head>","<meta name=\"shell-fixture\" content=\"new\"></head>");
  workerOverride=versioned("fixture-invalid");
  await requestUpdate();
  await check("mixed shell update rejected by integrity","window.__candidateState==='redundant'");
  await check("failed install preserves only original shell","(async()=>{const n=(await caches.keys()).filter(x=>x.startsWith('bliic-shell:'));return n.length===1&&n[0]==="+JSON.stringify(originalName)+";})()");
  const integrity=JSON.parse(/^const SHELL_INTEGRITY = (\{[^\n]+\});/m.exec(originalWorker)![1]);
  integrity["index.html"]="sha256-"+createHash("sha256").update(indexOverride).digest("base64");
  workerOverride=versioned("fixture-valid").replace(/^const SHELL_INTEGRITY = [^\n]+;/m,"const SHELL_INTEGRITY = "+JSON.stringify(integrity)+";");
  await requestUpdate();
  await check("valid update waits for old client","(async()=>!!(await navigator.serviceWorker.getRegistration())?.waiting)()");
  await check("update notice without forced reload","!!document.querySelector('[data-shell-update]') && !!document.querySelector('.profile-dashboard') && !document.querySelector('meta[name=shell-fixture]')");
  await check("old controlled client still reads original index","(async()=>!(await (await fetch('/index.html')).text()).includes('name=\"shell-fixture\"'))()");
  // Release the old client; use a bounded probe on the same origin, not a second controlled app tab.
  for(let attempt=0;attempt<3;attempt++){
    await send("Page.navigate",{url:"about:blank"});
    await until("old client closed",async()=>{try{return await evaluate("location.href==='about:blank'")}catch{return false}});
    await delay(600);
    await send("Page.navigate",{url:origin+"/__shell_probe"});
    await until("probe loaded",async()=>{try{return await evaluate("location.pathname==='/__shell_probe'&&document.title==='Shell probe'")}catch{return false}});
    if(await evaluate("(async()=>{const n=(await caches.keys()).filter(x=>x.startsWith('bliic-shell:'));return n.length===1&&n[0].endsWith(':fixture-valid')})()"))break;
  }
  await check("new shell activates and removes old version","(async()=>{const n=(await caches.keys()).filter(x=>x.startsWith('bliic-shell:'));return n.length===1&&n[0].endsWith(':fixture-valid')})()");
  await send("Page.navigate",{url:origin+"/?smoke=upgraded#rekomendasi"});
  await check("upgraded app shell and saved profile","!!document.querySelector('meta[name=shell-fixture][content=new]') && document.querySelector('.profile-dashboard summary')?.textContent.includes('tersimpan') && !document.querySelector('[data-shell-update]')");
  await check("upgrade preserves user data","localStorage.getItem('bliic:usage-profile:v1')==="+JSON.stringify(savedProfile)+" && JSON.parse(localStorage.getItem('bliic:watchlist:v1'))[0].code==="+JSON.stringify(watchCode));
  // Simulate the documented emergency pre-worker rollback at the same worker URL.
  workerOverride=await readFile("scripts/retire-shell.js","utf8");
  indexOverride="<!doctype html><html lang=id><title>Pre-worker rollback fixture</title><p data-retired>Rollback fixture</p></html>";
  await requestUpdate();
  await check("retirement removes only Bli.ic shell caches","(async()=>{const n=await caches.keys();return !n.some(x=>x.startsWith('bliic-shell:'))&&n.includes('unrelated-fixture')})()");
  await send("Page.navigate",{url:"about:blank"});
  await until("retired client closed",async()=>{try{return await evaluate("location.href==='about:blank'")}catch{return false}});
  await send("Page.navigate",{url:origin+"/?smoke=retired"});
  await check("rollback loads pre-worker page from network","!!document.querySelector('[data-retired]') && !(navigator.serviceWorker.controller) && location.search==='?smoke=retired'");
  await check("rollback unregisters worker and retains user data","(async()=>!(await navigator.serviceWorker.getRegistration()) && localStorage.getItem('bliic:usage-profile:v1')==="+JSON.stringify(savedProfile)+" && JSON.parse(localStorage.getItem('bliic:watchlist:v1'))[0].code==="+JSON.stringify(watchCode)+")()");
  await check("rollback preserves catalogue IndexedDB and unrelated cache","(async()=>{const db=await new Promise((ok,bad)=>{const r=indexedDB.open('bliic');r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)});const v=await new Promise((ok,bad)=>{const r=db.transaction('cache').objectStore('cache').get('ibp:v7');r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)});db.close();return v?.items?.length===24 && (await (await (await caches.open('unrelated-fixture')).match('/__other')).text())==='preserve';})()");
  assert.deepEqual(exceptions, [], "Uncaught browser exceptions");
  console.log("Browser smoke PASS (isolated fixture; no production traffic)");
} catch(err) {
  if(chromeStderr)console.error("Chrome diagnostics (tail):",chromeStderr);
  throw err;
} finally {
  ws?.close();
  if (chrome.pid && chrome.exitCode === null) {
    const exited = new Promise<void>(ok => chrome.once("exit", () => ok()));
    chrome.kill("SIGTERM");
    await Promise.race([exited, delay(3000)]);
    if (chrome.exitCode === null) chrome.kill("SIGKILL");
  }
  server.closeAllConnections();
  await new Promise<void>(ok => server.close(() => ok()));
  await rm(profile, { recursive: true, force: true, maxRetries: 3 });
}
