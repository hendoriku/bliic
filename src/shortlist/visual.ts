import {historyOf,historyStats,type Watch} from "./model.ts";
export function priceVisual(w:Watch){
  const points=historyOf(w);
  // Baseline is retained separately even after bounded history rotation.
  const first={...w.first,status:"priced" as const};
  const retained=points[0].at>first.at?[first,...points]:points;
  const last=retained.at(-1)!;
  const priced=retained.filter(p=>p.status==="priced");
  const max=Math.max(...priced.map(p=>p.price)),min=Math.min(...priced.map(p=>p.price));
  const start=retained[0].at,span=Math.max(1,last.at-start);
  const markers=retained.map(p=>({point:p,x:16+(p.at-start)/span*288,
    y:p.status==="priced"?max===min?50:14+(max-p.price)/(max-min)*72:100}));
  const delta=w.last?100*((w.last.price-w.first.price)/w.first.price):null;
  const stats=historyStats(w);
  return {markers,min,max,delta:delta!==null&&Number.isFinite(delta)?delta:null,
    pricedCount:priced.length,missingCount:retained.length-priced.length,
    currentAtMin:!!w.last&&w.last.available&&w.last.price===stats.min};
}
