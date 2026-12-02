import {useMemo,useState} from "react";
import {rupiah,gb} from "../format.ts";
import type {Ledger} from "./model.ts";
import {personalInsights} from "./insights.ts";
export function PersonalInsights({ledger,month,today,budget}:{ledger:Ledger;month:string;today:string;budget:number|null}){
  const [open,setOpen]=useState(false);
  return <details className="cost-planner personal-insights" onToggle={e=>setOpen(e.currentTarget.open)}><summary>Insight pengeluaran &amp; kuota</summary>{open&&<InsightBody ledger={ledger} month={month} today={today} budget={budget}/>}</details>;
}
function InsightBody({ledger,month,today,budget}:{ledger:Ledger;month:string;today:string;budget:number|null}){
  const x=useMemo(()=>personalInsights(ledger,month,today,budget),[ledger,month,today,budget]);
  const max=Math.max(1,...x.series.map(m=>m.total));
  return <div className="planner-body">
    <h3>Pengeluaran tercatat · hingga 6 bulan</h3>
    <p className="planner-muted">Mengikuti profil dan bulan pembelian terpilih. Bulan tanpa catatan tidak berarti tidak ada pengeluaran; bulan berjalan belum lengkap.</p>
    <div className="insight-bars">{x.series.map(m=><div className="insight-row" key={m.month} data-insight-month={m.month} data-insight-total={m.count?m.total:undefined}>
      <span>{m.month}{m.partial?" *":""}</span><div className="insight-track" aria-hidden><span style={{width:(m.count?m.total/max*100:0)+"%"}}/></div><strong>{m.count?rupiah(m.total):"Belum ada catatan"}</strong>
    </div>)}</div>
    {x.series.some(m=>m.partial)&&<p className="planner-muted">* Bulan berjalan; tidak dibandingkan dengan satu bulan penuh sebelumnya.</p>}
    {x.change&&<p data-insight-change={x.change.amount}>Perubahan pengeluaran tercatat dari bulan sebelumnya: {x.change.amount>0?"+":x.change.amount<0?"−":""}{rupiah(Math.abs(x.change.amount))} ({x.change.percent.toFixed(1)}%). Kelengkapan catatan tidak dapat dipastikan.</p>}
    {x.budgetGap!==null&&<p data-insight-budget={x.budgetGap}>Pengeluaran tercatat melampaui acuan anggaran sebesar {rupiah(x.budgetGap)}. Periksa pembelian berikutnya sebelum menambah paket.</p>}
    <h3>Kuota tersisa saat kedaluwarsa</h3>
    <p data-insight-expiry-known={x.expiryKnown}>{x.expiryKnown}/{x.expiryTotal} paket yang ditutup saat kedaluwarsa mempunyai kuota awal dan akhir terkonfirmasi.</p>
    {x.expiryKnown>0?<p>{gb(x.unused)} tersisa terkonfirmasi ({(x.unusedShare!*100).toFixed(1)}% dari kuota awal kelompok tersebut).</p>:<p className="planner-muted">Belum cukup bukti untuk menghitung kuota tersisa saat kedaluwarsa.</p>}
    {x.highUnused>=2&&<p data-insight-unused={x.highUnused}>{x.highUnused} paket memiliki sisa minimal 20% saat kedaluwarsa. Pertimbangkan kuota lebih kecil atau masa aktif lebih panjang; ambang ini hanya aturan bantu, bukan jaminan penghematan.</p>}
    <h3>Perlu perhatian sekarang</h3>
    <p className="planner-muted">Paket aktif pada profil terpilih, tidak dibatasi bulan pembelian. Batas perhatian 3 hari. Ini bukan notifikasi latar belakang.</p>
    {x.attention.length===0?<p>Tidak ada batas dekat yang terdeteksi dari catatan.</p>:<div className="insight-attention">{x.attention.slice(0,8).map(a=><p key={a.id} data-insight-attention={a.kind}><strong>{a.name}</strong> · {a.kind==="expiry"?"Tanggal tidak aktif tercatat":"Perkiraan kuota habis"} dalam {a.days} hari.</p>)}{x.attention.length>8&&<p>+{x.attention.length-8} paket lain</p>}</div>}
  </div>;
}
