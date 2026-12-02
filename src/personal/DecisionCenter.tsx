import {useMemo,useState} from "react";
import {gb,rupiah,rupiahPrecise} from "../format.ts";
import type {UsageProfile} from "../profile/model.ts";
import type {Ledger} from "./model.ts";
import {availableBudget,eligibleRenewalEntry,householdRows,observedDaily,renewalCandidates,renewalSeed} from "./decision.ts";

export function DecisionCenter({ledger,scope,month,today,budget,defaultBudget,catalogueReady,onPlan}:{ledger:Ledger;scope:string;month:string;today:string;budget:number|null;defaultBudget:number|null;catalogueReady:boolean;onPlan:(p:UsageProfile)=>void}){
  const [open,setOpen]=useState(false);
  return <details className="cost-planner personal-decision" onToggle={e=>setOpen(e.currentTarget.open)}><summary>Pusat keputusan &amp; rencana berikutnya</summary>{open&&<DecisionBody key={scope} ledger={ledger} scope={scope} month={month} today={today} budget={budget} defaultBudget={defaultBudget} catalogueReady={catalogueReady} onPlan={onPlan}/>}</details>;
}
function DecisionBody({ledger,scope,month,today,budget,defaultBudget,catalogueReady,onPlan}:{ledger:Ledger;scope:string;month:string;today:string;budget:number|null;defaultBudget:number|null;catalogueReady:boolean;onPlan:(p:UsageProfile)=>void}){
  const [source,setSource]=useState(""),[daily,setDaily]=useState(""),[horizon,setHorizon]=useState("30"),[cap,setCap]=useState(""),[operator,setOperator]=useState("");
  const scoped=useMemo(()=>scope==="all"?ledger:{...ledger,entries:ledger.entries.filter(e=>(e.profileId??"personal")===scope)},[ledger,scope]);
  const candidates=useMemo(()=>renewalCandidates(scoped,today),[scoped,today]);
  const rows=useMemo(()=>householdRows(ledger,month,today,defaultBudget),[ledger,month,today,defaultBudget]);
  const entry=eligibleRenewalEntry(ledger,scope,source,today);
  const chosen=candidates.find(c=>c.entry.id===entry?.id);
  const observed=entry?observedDaily(entry,today):null;
  const remaining=availableBudget(scoped,month,budget,today);
  const seed=renewalSeed({daily,horizon,budget:cap,operator});
  const sourceValid=!source||!!entry;
  return <div className="planner-body">
    <h3>Ringkasan kebutuhan berikutnya</h3>
    <p className="planner-muted">Berdasarkan paket aktif tercatat. Urutan perhatian memakai batas masa aktif atau estimasi kuota, bukan jaminan waktu penggantian. Jangan menggabungkan sisa kuota dari beberapa paket.</p>
    {candidates.length===0?<p>Belum ada paket aktif tercatat.</p>:<div className="insight-attention">{candidates.slice(0,5).map(c=><p key={c.entry.id} data-renewal-entry={c.entry.id}><strong>{c.entry.name}</strong> · {c.estimate&&c.estimate.projectedDays<c.days?"Perkiraan kuota habis":"Batas masa aktif"} {Math.ceil(c.nextDays)} hari.</p>)}{candidates.length>5&&<p>+{candidates.length-5} paket lain</p>}</div>}
    {scope==="all"?<>
      <h3>Efisiensi antarprofil</h3><p className="planner-muted">Pengeluaran bulan pembelian terpilih; biaya/GB hanya dari paket dengan konsumsi terkonfirmasi. Perbedaan kebutuhan dan kelengkapan data membuat angka ini bukan peringkat kualitas profil.</p>
      <div className="comparison-scroll" tabIndex={0} role="region" aria-label="Ringkasan antarprofil"><table className="comparison-table"><thead><tr><th scope="col">Profil</th><th scope="col">Pengeluaran tercatat</th><th scope="col">Sisa anggaran</th><th scope="col">Paket aktif</th><th scope="col">Bukti ekonomi</th><th scope="col">Rp/GB</th></tr></thead><tbody>{rows.map(r=><tr key={r.profile.id} data-household-profile={r.profile.id} data-household-spend={r.spending.total}><th scope="row">{r.profile.name}</th><td>{r.spending.count?rupiah(r.spending.total):"Belum ada catatan"}</td><td>{r.spending.remaining===null?"—":(r.spending.remaining<0?"−":"")+rupiah(Math.abs(r.spending.remaining))}</td><td>{r.active}</td><td>{r.evidence.known}/{r.evidence.count}</td><td>{r.evidence.weightedCost===null?"—":rupiahPrecise(r.evidence.weightedCost)}</td></tr>)}</tbody></table></div>
      <p>Pilih satu profil untuk menyusun rencana pembelian berikutnya.</p>
    </>:<>
      <h3>Rencana simulasi pembelian</h3>
      <p className="planner-muted">Pilih paket sebagai konteks atau gunakan input manual. Simulasi dimulai dari paket baru, tidak mengurangi kuota aktif, tidak membeli otomatis dan tidak mengasumsikan penggabungan paket. Periode simulasi bukan tanggal aktivasi yang dijadwalkan.</p>
      <div className="form">
        <label>Paket sumber (opsional)<select id="renewal-source" value={entry?.id??""} onChange={e=>{const id=e.target.value;const selected=eligibleRenewalEntry(ledger,scope,id,today);setSource(id);setDaily("");setCap("");setOperator(selected?.operator??"");}}><option value="">Input manual</option>{candidates.map(c=><option key={c.entry.id} value={c.entry.id}>{c.entry.name} · {c.entry.operator}</option>)}</select></label>
        <label>Kebutuhan harian (GB)<input id="renewal-daily" type="number" min="0.1" max="100" step="any" value={daily} onChange={e=>setDaily(e.target.value)}/></label>
        <label>Periode simulasi<select id="renewal-horizon" value={horizon} onChange={e=>setHorizon(e.target.value)}>{[7,30,90].map(n=><option key={n} value={n}>{n} hari</option>)}</select></label>
        <label>Anggaran simulasi (Rp, opsional)<input id="renewal-budget" type="number" min="0" step="1" value={cap} onChange={e=>setCap(e.target.value)}/></label>
        <label>Operator (opsional)<input id="renewal-operator" maxLength={128} value={operator} onChange={e=>setOperator(e.target.value)} placeholder="Semua operator"/></label>
      </div>
      {chosen&&<p className="planner-muted">Batas masa aktif {chosen.days} hari. {observed===null?"Belum ada estimasi konsumsi yang memenuhi syarat simulator.":`Estimasi konsumsi dari ${chosen.estimate?.from}–${chosen.estimate?.to}: ${gb(observed)}/hari.`}</p>}
      {!sourceValid&&<p role="status">Paket sumber tidak lagi aktif atau tidak tersedia pada profil ini. Pilih sumber baru.</p>}
      <div className="tool-actions">
        {observed!==null&&<button type="button" id="renewal-use-observed" className="tbtn" onClick={()=>setDaily(String(observed))}>Gunakan estimasi konsumsi</button>}
        {remaining!==null&&<button type="button" id="renewal-use-budget" className="tbtn" onClick={()=>setCap(String(remaining))}>Gunakan sisa anggaran {rupiah(remaining)}</button>}
        <button type="button" id="renewal-plan" className="tbtn" disabled={!sourceValid||!seed||!catalogueReady} onClick={()=>{if(seed&&sourceValid&&catalogueReady)onPlan(seed);}}>Buka simulator biaya</button>
      </div>
      <p className="planner-muted">Sisa anggaran hanya dapat diterapkan secara eksplisit untuk bulan berjalan; periode simulasi mungkin melampaui akhir bulan. Tidak mengubah profil rekomendasi tersimpan.</p>
      {!catalogueReady&&<p role="status" data-renewal-unavailable="">Katalog tidak tersedia atau kedaluwarsa. Rencana dapat disusun, tetapi simulator membutuhkan snapshot katalog yang masih dapat digunakan.</p>}
      {seed&&<p data-renewal-demand={seed.dailyGb*seed.horizonDays}>Kebutuhan simulasi {gb(seed.dailyGb*seed.horizonDays)} selama {seed.horizonDays} hari.</p>}
    </>}
  </div>;
}
