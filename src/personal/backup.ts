import {decodeLedger,MAX_BYTES,type Ledger} from "./model.ts";
export function exportLedger(ledger:Ledger):string {return JSON.stringify(ledger);}
export function importLedger(raw:string,today:string):Ledger|null{
  if(!raw.trim()||raw.length>MAX_BYTES)return null;
  return decodeLedger(raw,today);
}
export function storageChanged(expected:string|null|undefined,actual:string|null):boolean{
  return expected!==undefined&&expected!==actual;
}
