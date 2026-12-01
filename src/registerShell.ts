import { Capacitor } from "@capacitor/core";
let pending=false;
const listeners=new Set<()=>void>();
function setPending(value:boolean){
  if(pending===value)return;
  pending=value;
  for(const listener of listeners)listener();
}
export const hasPendingShellUpdate=()=>pending;
export function subscribeShellUpdate(listener:()=>void){
  listeners.add(listener);
  return ()=>{listeners.delete(listener);};
}
export function registerShell():void{
  if(!import.meta.env.PROD||Capacitor.isNativePlatform()||!window.isSecureContext||!("serviceWorker" in navigator))return;
  const base=new URL(import.meta.env.BASE_URL,location.href);
  if(base.origin!==location.origin)return;
  void navigator.serviceWorker.register(new URL("sw.js",base).href,{scope:base.href,updateViaCache:"none"}).then(reg=>{
    const report=()=>setPending(!!navigator.serviceWorker.controller&&!!reg.waiting);
    const track=()=>{
      const worker=reg.installing;
      if(!worker)return;
      worker.addEventListener("statechange",()=>{
        if(worker.state==="installed"&&navigator.serviceWorker.controller)setPending(true);
        else if(worker.state==="redundant"||worker.state==="activated")report();
      });
    };
    reg.addEventListener("updatefound",track);
    navigator.serviceWorker.addEventListener("controllerchange",report);
    track();report();
  }).catch(()=>{/* Online operation remains available. */});
}
