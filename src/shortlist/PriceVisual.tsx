import {formatDateTime,rupiah} from "../format.ts";
import type {Watch} from "./model.ts";
import {priceVisual} from "./visual.ts";
export function PriceVisual({watch}:{watch:Watch}){
  const v=priceVisual(watch);
  return <div className="price-visual">
    <p className="planner-muted">Titik harga teramati · {v.pricedCount} harga, {v.missingCount} penanda tanpa harga.</p>
    {v.pricedCount>=2?<svg viewBox="0 0 320 116" role="img" aria-label="Grafik titik pengamatan harga berdasarkan waktu. Rincian setiap titik tersedia pada daftar riwayat." data-price-chart="">
      {[14,50,86].map(y=><line key={y} x1="16" x2="304" y1={y} y2={y} stroke="currentColor" opacity=".16"/>)}
      <line x1="16" x2="304" y1="100" y2="100" stroke="currentColor" opacity=".25" strokeDasharray="3 4"/>
      {v.markers.map(m=>m.point.status==="priced"?<circle key={m.point.at} data-price-marker="priced" cx={m.x} cy={m.y} r="4" fill={m.point.available?"currentColor":"none"} stroke="currentColor" strokeWidth="1.5"><title>{formatDateTime(m.point.at)} · {rupiah(m.point.price)} · {m.point.available?"Tersedia":"Tidak tersedia"}</title></circle>:<g key={m.point.at} data-price-marker="gap" stroke="currentColor" opacity=".6"><path d={`M${m.x-3} 97 l6 6 m-6 0 l6 -6`}/><title>{formatDateTime(m.point.at)} · Tanpa harga teramati</title></g>)}
    </svg>:<p className="planner-muted" data-price-insufficient="">Minimal dua pengamatan harga untuk grafik perubahan.</p>}
    {v.pricedCount>=2&&<p className="planner-muted">Rentang sumbu harga {rupiah(v.min)}–{rupiah(v.max)}; waktu proporsional. Lingkaran kosong: tidak tersedia. ×: tanpa harga. Tidak ada garis interpolasi atau ramalan harga.</p>}
    {v.delta!==null&&<p data-price-percent={v.delta}>Perubahan dari harga awal: {v.delta>0?"+":""}{v.delta.toFixed(1)}%.</p>}
    {v.currentAtMin&&v.pricedCount>=2&&<p>Harga terakhir yang tersedia sama dengan minimum tersimpan. Bukan jaminan harga termurah di pasar.</p>}
  </div>;
}
