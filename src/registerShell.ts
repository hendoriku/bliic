import { Capacitor } from "@capacitor/core";
export function registerShell():void{
  if(!import.meta.env.PROD||Capacitor.isNativePlatform()||!window.isSecureContext||!("serviceWorker" in navigator))return;
  const base=new URL(import.meta.env.BASE_URL,location.href);
  if(base.origin!==location.origin)return;
  void navigator.serviceWorker.register(new URL("sw.js",base).href,{scope:base.href,updateViaCache:"none"}).catch(()=>{/* Online operation remains available. */});
}
