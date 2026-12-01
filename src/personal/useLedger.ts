import { useState } from "react";
import { decodeLedger,emptyLedger,LEDGER_KEY,localDay,MAX_BYTES,type Ledger } from "./model.ts";
type State={ledger:Ledger;status:"ready"|"corrupt"|"session"};
export function useLedger(){
  const [state,setState]=useState<State>(()=>{
    try{const ledger=decodeLedger(localStorage.getItem(LEDGER_KEY),localDay());return ledger?{ledger,status:"ready"}:{ledger:emptyLedger(),status:"corrupt"};}
    catch{return {ledger:emptyLedger(),status:"session"};}
  });
  const save=(ledger:Ledger)=>{
    if(state.status==="corrupt")return false;
    const raw=JSON.stringify(ledger);
    if(raw.length>MAX_BYTES||!decodeLedger(raw,localDay()))return false;
    try{localStorage.setItem(LEDGER_KEY,raw);setState({ledger,status:"ready"});}
    catch{setState({ledger,status:"session"});}
    return true;
  };
  const clear=()=>{
    const ledger=emptyLedger();
    try{localStorage.removeItem(LEDGER_KEY);setState({ledger,status:"ready"});}
    catch{setState({ledger,status:"session"});}
  };
  return {...state,save,clear};
}
