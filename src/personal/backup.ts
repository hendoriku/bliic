import {decodeLedger,MAX_BYTES,type Ledger} from "./model.ts";
export function exportLedger(ledger:Ledger):string {return JSON.stringify(ledger);}
export function importLedger(raw:string,today:string):Ledger|null{
  if(!raw.trim()||raw.length>MAX_BYTES)return null;
  return decodeLedger(raw,today);
}
export function storageChanged(expected:string|null|undefined,actual:string|null):boolean{
  return expected!==undefined&&expected!==actual;
}

/** Bound recovery display; unknown/corrupt raw bytes must not be parsed as trusted records. */
export function recoverableRaw(raw:string|null|undefined):string|null{
  return typeof raw==="string"&&raw.length>0&&raw.length<=MAX_BYTES?raw:null;
}
