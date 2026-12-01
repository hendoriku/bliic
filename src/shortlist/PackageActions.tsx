import { createContext, useContext, type Dispatch, type SetStateAction } from "react";
import type { IbpItem } from "../api/ibp.ts";
import { MAX_COMPARE, MAX_WATCH, toggleComparison } from "./model.ts";
import type { useWatchlist } from "./useWatchlist.ts";

export interface Selection {
  compare: string[];
  setCompare: Dispatch<SetStateAction<string[]>>;
  watch: ReturnType<typeof useWatchlist>;
  snapshotAt: number;
}
export const SelectionContext = createContext<Selection | null>(null);

/** Only rendered for visible cards/rows. Shared state is scoped to the running app. */
export function PackageActions({item}:{item:IbpItem}) {
  const selection=useContext(SelectionContext);
  if (!selection) return null;
  const {compare,setCompare,watch,snapshotAt}=selection;
  const selected=compare.includes(item.code);
  const saved=watch.list.some(w=>w.code===item.code);
  const watchable=item.priceType==="fixed" && item.currency==="IDR" && Number.isFinite(item.price) && item.price>0 && item.code.length>0 && item.code.length<=256;
  return <div className="package-actions">
    <button type="button" className="tbtn sm" data-direct-compare={item.code} aria-label={`Bandingkan ${item.name}`} aria-pressed={selected}
      disabled={!selected&&compare.length>=MAX_COMPARE} onClick={()=>setCompare(prev=>toggleComparison(prev,item.code))}>{selected?"Dipilih":"Bandingkan"}</button>
    <button type="button" className="tbtn sm" data-direct-watch={item.code} aria-label={`Pantau ${item.name}`} aria-pressed={saved}
      disabled={!saved&&(!watchable||watch.list.length>=MAX_WATCH)} onClick={()=>saved?watch.remove(item.code):watch.add(item,snapshotAt)}>{saved?"Dipantau":"Pantau"}</button>
  </div>;
}
