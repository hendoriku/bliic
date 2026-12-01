import { useEffect, useState } from "react";
import type { IbpItem } from "../api/ibp.ts";
import { addWatch, decodeWatchlist, observeWatchlist, WATCH_KEY, type Watch } from "./model.ts";

export function useWatchlist(items: IbpItem[] | null, at: number | null) {
  const [list, setList] = useState<Watch[]>(() => {
    try { return decodeWatchlist(localStorage.getItem(WATCH_KEY)); } catch { return []; }
  });
  const [persisted, setPersisted] = useState(true);
  useEffect(() => {
    if (items !== null && at !== null) setList(prev => observeWatchlist(prev, items, at));
  }, [items, at]);
  useEffect(() => {
    try {
      if (list.length) localStorage.setItem(WATCH_KEY, JSON.stringify(list));
      else localStorage.removeItem(WATCH_KEY);
      setPersisted(true);
    } catch { setPersisted(false); }
  }, [list]);
  return {
    list, persisted,
    add: (item: IbpItem, snapshotAt: number) => setList(prev => addWatch(prev, item, snapshotAt)),
    remove: (code: string) => setList(prev => prev.filter(w => w.code !== code)),
    clear: () => setList([]),
  };
}
