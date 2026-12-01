// Generated constants precede this template.
const scope=new URL(self.registration.scope);
const prefix="bliic-shell:"+scope.pathname+":";
const cacheName=prefix+SHELL_VERSION;
const indexUrl=new URL("index.html",scope).href;
const urls=new Set(SHELL_FILES.map(path=>new URL(path,scope).href));
self.addEventListener("install",event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    try{await cache.addAll(SHELL_FILES.map(path=>new Request(new URL(path,scope),{cache:"reload",credentials:"same-origin",redirect:"error",integrity:SHELL_INTEGRITY[path]})));}
    catch(err){await caches.delete(cacheName);throw err;}
    // No skipWaiting: old clients retain their matching version.
  })());
});
self.addEventListener("activate",event=>{
  event.waitUntil((async()=>{
    for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==cacheName)await caches.delete(name);
    await self.clients.claim();
  })());
});
self.addEventListener("fetch",event=>{
  const req=event.request;
  if(req.method!=="GET")return;
  const url=new URL(req.url);
  if(url.origin!==scope.origin)return;
  const isEntry=req.mode==="navigate"&&(url.pathname===scope.pathname||url.pathname===new URL(indexUrl).pathname);
  const key=isEntry?indexUrl:url.href;
  if(!urls.has(key))return;
  event.respondWith((async()=>{
    try{const cache=await caches.open(cacheName);const cached=await cache.match(key);if(cached)return cached;}catch{/* storage failure: fall back to network */}
    return fetch(req);
  })());
});
