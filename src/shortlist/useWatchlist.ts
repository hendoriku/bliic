import {useEffect,useRef,useState} from "react";
import type {IbpItem} from "../api/ibp.ts";
import {addWatch,parseStoredWatchlist,observeWatchlist,WATCH_KEY,type Watch} from "./model.ts";
type State={list:Watch[];raw:string|null|undefined;status:"ready"|"session"|"conflict"|"corrupt"};
function read():State{
  try{
    const raw=localStorage.getItem(WATCH_KEY),list=parseStoredWatchlist(raw);
    return list===null?{list:[],raw,status:"corrupt"}:{list,raw,status:"ready"};
  }catch{return {list:[],raw:undefined,status:"session"};}
}
export function useWatchlist(items:IbpItem[]|null,at:number|null){
  const [state,setState]=useState<State>(read);
  const latest=useRef(state);
  const update=(next:State)=>{latest.current=next;setState(next);};
  const reload=()=>update(read());
  const change=(apply:(list:Watch[])=>Watch[],reset=false)=>{
    const current=latest.current;
    if(current.status==="conflict"||(current.status==="corrupt"&&!reset))return false;
    const list=apply(current.list);
    if(!reset&&list===current.list)return true;
    const raw=list.length?JSON.stringify(list):null;
    if(parseStoredWatchlist(raw)===null)return false;
    try{
      const actual=localStorage.getItem(WATCH_KEY);
      if(current.raw===undefined||current.raw!==actual){update({...current,status:"conflict"});return false;}
      if(raw===null)localStorage.removeItem(WATCH_KEY);else localStorage.setItem(WATCH_KEY,raw);
      update({list,raw,status:"ready"});
    }catch{update({list,raw:current.raw,status:"session"});}
    return true;
  };
  useEffect(()=>{
    const listener=(e:StorageEvent)=>{
      if(e.key!==WATCH_KEY&&e.key!==null)return;
      try{if(e.storageArea!==localStorage)return;}catch{return;}
      const current=latest.current;
      if(current.raw===undefined||current.raw!==(e.key===null?null:e.newValue))update({...current,status:"conflict"});
    };
    window.addEventListener("storage",listener);
    return ()=>window.removeEventListener("storage",listener);
  },[]);
  useEffect(()=>{
    if(items!==null&&at!==null)change(list=>observeWatchlist(list,items,at));
  },[items,at,state.status]);
  return {list:state.list,persisted:state.status==="ready",status:state.status,blocked:state.status==="conflict"||state.status==="corrupt",reload,
    add:(item:IbpItem,snapshotAt:number)=>change(list=>addWatch(list,item,snapshotAt)),
    remove:(code:string)=>change(list=>list.some(w=>w.code===code)?list.filter(w=>w.code!==code):list),
    clear:()=>change(()=>[],true)};
}
