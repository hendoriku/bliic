import { useEffect,useRef,useState } from "react";
import { decodeLedger,emptyLedger,LEDGER_KEY,localDay,MAX_BYTES,type Ledger } from "./model.ts";
import { storageChanged } from "./backup.ts";
type State={ledger:Ledger;status:"ready"|"corrupt"|"session"|"conflict";raw:string|null|undefined};
function read():State{
  try{const raw=localStorage.getItem(LEDGER_KEY);const ledger=decodeLedger(raw,localDay());return ledger?{ledger,status:"ready",raw}:{ledger:emptyLedger(),status:"corrupt",raw};}
  catch{return {ledger:emptyLedger(),status:"session",raw:undefined};}
}
export function useLedger(){
  const [state,setState]=useState<State>(read);
  const latest=useRef(state);
  const update=(s:State)=>{latest.current=s;setState(s);};
  const reload=()=>update(read());
  useEffect(()=>{
    const listener=(e:StorageEvent)=>{
      if(e.storageArea!==localStorage||(e.key!==LEDGER_KEY&&e.key!==null))return;
      const current=latest.current;
      if(current.raw===undefined||storageChanged(current.raw,e.key===null?null:e.newValue))update({...current,status:"conflict"});
    };
    window.addEventListener("storage",listener);
    return ()=>window.removeEventListener("storage",listener);
  },[]);
  const persist=(ledger:Ledger,raw:string|null,clear:boolean)=>{
    const current=latest.current;
    if(current.status==="conflict"||(!clear&&current.status==="corrupt"))return false;
    try{
      const actual=localStorage.getItem(LEDGER_KEY);
      if(current.raw===undefined||storageChanged(current.raw,actual)){
        update({...current,status:"conflict"});return false;
      }
      if(raw===null)localStorage.removeItem(LEDGER_KEY);else localStorage.setItem(LEDGER_KEY,raw);
      update({ledger,status:"ready",raw});
    }catch{update({ledger,status:"session",raw:current.raw});}
    return true;
  };
  const save=(ledger:Ledger)=>{
    const raw=JSON.stringify(ledger);
    if(raw.length>MAX_BYTES||!decodeLedger(raw,localDay()))return false;
    return persist(ledger,raw,false);
  };
  const clear=()=>persist(emptyLedger(),null,true);
  return {...state,save,clear,reload};
}
