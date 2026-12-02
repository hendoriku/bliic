// Emergency retirement worker. NOT part of a normal build.
// Only publish at the existing sw.js URL as part of an explicitly approved rollback.
const scope=new URL(self.registration.scope);
const prefix="bliic-shell:"+scope.pathname+":";
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
  try{
    for(const name of await caches.keys())if(name.startsWith(prefix))await caches.delete(name);
  }finally{
    // No fetch handler, no client claim, no IndexedDB/localStorage deletion.
    await self.registration.unregister();
  }
})()));
