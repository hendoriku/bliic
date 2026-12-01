import { useState } from "react";
import type { IbpItem } from "../api/ibp.ts";
import { comparableQuota } from "../domain/comparable.ts";
import { gb, rupiah } from "../format.ts";
import { simulateQuotaScenario } from "./scenario.ts";

export function QuotaScenario({ items }: { items: readonly IbpItem[] }) {
  const [open,setOpen]=useState(false);
  return <details className="cost-planner quota-scenario" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>Uji sensitivitas kuota</summary>
    {open && <ScenarioForm items={items}/>}
  </details>;
}
function ScenarioForm({items}:{items:readonly IbpItem[]}) {
  const [code,setCode]=useState("");
  const [share,setShare]=useState("");
  const [daily,setDaily]=useState("1");
  const [horizon,setHorizon]=useState("30");
  const eligible=items.filter(i=>comparableQuota(i,1));
  const selected=eligible.find(i=>i.code===code);
  const result=selected&&share!==""?simulateQuotaScenario(selected,{dailyGb:Number(daily),horizonDays:Number(horizon),usablePercent:Number(share)}):null;
  return <div className="planner-body">
    <p className="planner-muted">Kuota katalog belum membuktikan kuota yang bebas digunakan untuk kebutuhan Anda. Uji dampak biaya bila hanya sebagian kuota katalog bisa dipakai. Pilih sendiri persentase; ini bukan hasil pemeriksaan voucher.</p>
    <form className="form" onSubmit={e=>e.preventDefault()}>
      <label>Paket dari rekomendasi
        <select id="quota-scenario-package" value={selected?.code??""} onChange={e=>setCode(e.target.value)}>
          <option value="">Pilih paket</option>
          {eligible.map(i=><option key={i.code} value={i.code}>{i.name} · {rupiah(i.price)}</option>)}
        </select>
      </label>
      <label>Asumsi kuota dapat dipakai
        <select id="quota-scenario-share" value={share} onChange={e=>setShare(e.target.value)}>
          <option value="">Pilih asumsi</option>
          {[100,75,50,25].map(n=><option value={n} key={n}>{n}% dari kuota katalog</option>)}
        </select>
      </label>
      <label>Pemakaian per hari (GB)
        <input type="number" min="0.1" max="100" step="0.1" inputMode="decimal" value={daily} onChange={e=>setDaily(e.target.value)}/>
      </label>
      <label>Periode
        <select value={horizon} onChange={e=>setHorizon(e.target.value)}>
          {[7,30,90].map(n=><option key={n} value={n}>{n} hari</option>)}
        </select>
      </label>
    </form>
    <p className="planner-muted" role="status">{!selected||!share?"Pilih paket dan asumsi kuota terlebih dahulu.":!result?"Skenario tidak dapat dihitung; periksa pemakaian dan pilihan paket.":"Perbandingan biaya untuk kebutuhan dan periode yang sama."}</p>
    {result&&<div className="planner-results" data-quota-scenario="">
      <article className="planner-result"><div className="planner-result-top">Asumsi dasar (100% kuota katalog)</div>
        <h3>{gb(result.listedGb)} per pembelian</h3>
        <strong className="planner-price" data-nominal-cost={result.nominal.totalCost}>{rupiah(result.nominal.totalCost)}</strong>
        <p className="planner-muted">{result.nominal.purchases}× pembelian / {horizon} hari</p>
      </article>
      <article className="planner-result"><div className="planner-result-top">Asumsi Anda ({share}%)</div>
        <h3>{gb(result.assumedUsableGb)} per pembelian</h3>
        <strong className="planner-price" data-scenario-cost={result.scenario.totalCost}>{rupiah(result.scenario.totalCost)}</strong>
        <p className="planner-muted">{result.scenario.purchases}× pembelian / {horizon} hari</p>
        <p className="planner-muted" data-extra-cost={result.extraCost}>Tambahan estimasi {rupiah(result.extraCost)} · {result.extraPurchases}× pembelian</p>
      </article>
    </div>}
    <p className="planner-muted">Harga tetap, pemakaian konstan, tanpa rollover, dan pembelian ulang paket yang sama diasumsikan memungkinkan. Kuota aktual, FUP, hotspot, aturan pembelian ulang dan kualitas sinyal belum terverifikasi. Skenario tidak mengubah katalog, ranking atau pesanan.</p>
  </div>;
}
