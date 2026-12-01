import { useMemo,useState } from "react";
import type { IbpItem } from "../api/ibp.ts";
import { gb,rupiah } from "../format.ts";
import { PERIODS,profileDecision,validateProfile,type UsageProfile } from "./model.ts";
import type { useProfile } from "./useProfile.ts";
type ProfileState=ReturnType<typeof useProfile>;
export function ProfileDashboard({items,state,onApply}:{items:IbpItem[];state:ProfileState;onApply:(p:UsageProfile)=>void}){
  const [open,setOpen]=useState(false);
  return <details className="cost-planner profile-dashboard" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>Profil penggunaan &amp; ringkasan keputusan{state.profile?" · tersimpan":""}</summary>
    {open&&<DashboardBody items={items} state={state} onApply={onApply}/>}
  </details>;
}
function DashboardBody({items,state,onApply}:{items:IbpItem[];state:ProfileState;onApply:(p:UsageProfile)=>void}){
  const {profile,persisted,save,clear}=state;
  const [daily,setDaily]=useState(String(profile?.dailyGb??1));
  const [horizon,setHorizon]=useState(String(profile?.horizonDays??30));
  const [budget,setBudget]=useState(profile?.budget==null?"":String(profile.budget));
  const [operator,setOperator]=useState(profile?.operator??"");
  const [error,setError]=useState(false);
  const ops=useMemo(()=>[...new Set([...items.map(i=>i.operator),...(operator?[operator]:[])])].filter(Boolean).sort(),[items,operator]);
  const decision=useMemo(()=>profile?profileDecision(items,profile):null,[items,profile]);
  const reset=()=>{clear();setDaily("1");setHorizon("30");setBudget("");setOperator("");setError(false);};
  return <div className="planner-body">
    <p className="planner-muted">Simpan kebutuhan sendiri, bukan data penggunaan yang diambil dari perangkat. Profil hanya disimpan di perangkat ini ketika Anda menekan Simpan, sampai dihapus. Tidak ada akun atau pengiriman ke server.</p>
    <form className="form" onSubmit={e=>{e.preventDefault();const p=validateProfile({dailyGb:Number(daily),horizonDays:Number(horizon),budget:budget.trim()===""?null:Number(budget),operator});setError(!p||!save(p));}}>
      <label>Pemakaian per hari (GB)<input id="profile-daily" type="number" min="0.1" max="100" step="0.1" required value={daily} onChange={e=>setDaily(e.target.value)}/></label>
      <label>Periode<select id="profile-horizon" value={horizon} onChange={e=>setHorizon(e.target.value)}>{PERIODS.map(n=><option value={n} key={n}>{n} hari</option>)}</select></label>
      <label>Anggaran total (Rp, opsional)<input id="profile-budget" type="number" min="0" step="1" value={budget} onChange={e=>setBudget(e.target.value)}/></label>
      <label>Operator<select id="profile-operator" value={operator} onChange={e=>setOperator(e.target.value)}><option value="">Semua operator</option>{ops.map(o=><option key={o}>{o}</option>)}</select></label>
      <div className="tool-actions"><button type="submit" className="tbtn" id="save-profile">Simpan profil</button>{profile&&<button type="button" className="tbtn" id="clear-profile" onClick={reset}>Hapus profil</button>}</div>
    </form>
    {error&&<p role="alert">Profil tidak valid.</p>}
    {!persisted&&<p role="status">Penyimpanan lokal tidak tersedia. Perubahan berlaku selama sesi; penghapusan penyimpanan lama belum dapat dipastikan.</p>}
    {profile&&decision&&<article className="planner-result" data-profile-dashboard="">
      <h3>Ringkasan profil tersimpan</h3>
      <dl className="planner-metrics">
        <div><dt>Kebutuhan selama {profile.horizonDays} hari</dt><dd data-profile-demand={decision.demandGb}>{gb(decision.demandGb)}</dd></div>
        <div><dt>Operator</dt><dd>{profile.operator||"Semua"}</dd></div>
        <div><dt>Anggaran total</dt><dd>{profile.budget===null?"Tanpa batas":rupiah(profile.budget)}</dd></div>
        <div><dt>Biaya nominal terendah</dt><dd data-profile-minimum={decision.minimum?.totalCost}>{decision.minimum?rupiah(decision.minimum.totalCost):"—"}</dd></div>
      </dl>
      {decision.best?<p>Estimasi: {decision.best.item.name} · {decision.best.purchases}× pembelian{decision.remaining===null?"":` · sisa anggaran ${rupiah(decision.remaining)}`}.</p>:decision.minimum?<p data-profile-gap={decision.budgetGap}>Belum memenuhi anggaran. Tambahan minimum dalam simulasi: {rupiah(decision.budgetGap!)}. Kriteria operator tetap.</p>:<p>Tidak ada paket yang dapat dihitung dengan profil ini.</p>}
      <button type="button" className="tbtn" id="apply-profile" onClick={()=>onApply(profile)}>Gunakan profil di simulator</button>
      <p className="planner-muted">Ringkasan memakai profil tersimpan dan snapshot katalog saat ini. Kuota nominal, harga tetap, pemakaian konstan dan kemungkinan pembelian ulang adalah asumsi. Bukan pengukuran perangkat atau jaminan pengeluaran.</p>
    </article>}
  </div>;
}
