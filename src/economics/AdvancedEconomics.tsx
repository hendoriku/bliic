import { useMemo,useState } from "react";
import type { IbpItem } from "../api/ibp.ts";
import { gb,rupiah } from "../format.ts";
import { compareUsage,comparisonChoices,frontier,observedSwitches } from "./engine.ts";
export function AdvancedEconomics({items}:{items:readonly IbpItem[]}){
  const [open,setOpen]=useState(false);
  return <details className="cost-planner advanced-economics" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>Analisis ekonomi lanjutan</summary>{open&&<EconomicsBody items={items}/>}
  </details>;
}
function EconomicsBody({items}:{items:readonly IbpItem[]}){
  const [daily,setDaily]=useState("1"),[horizon,setHorizon]=useState("30"),[budget,setBudget]=useState(""),[operator,setOperator]=useState("");
  const [aCode,setA]=useState(""),[bCode,setB]=useState("");
  const input=useMemo(()=>({dailyGb:Number(daily),horizonDays:Number(horizon),budget:budget.trim()===""?undefined:Number(budget),operator:operator||undefined}),[daily,horizon,budget,operator]);
  const result=useMemo(()=>frontier(items,input),[items,input]);
  const choices=useMemo(()=>comparisonChoices(result),[result]);
  const a=choices.find(p=>p.item.code===aCode)?.item;
  const b=choices.find(p=>p.item.code===bCode&&p.item.code!==a?.code)?.item;
  const rows=useMemo(()=>a&&b?compareUsage(a,b,input):[],[a,b,input]);
  const switches=observedSwitches(rows);
  const ops=useMemo(()=>[...new Set(items.map(i=>i.operator))].sort(),[items]);
  return <div className="planner-body">
    <p className="planner-muted">Simulasi pembelian ulang satu paket dengan pemakaian konstan. Harga, kuota nominal, masa aktif dan kemungkinan membeli ulang diasumsikan tetap. Tidak mengoptimasi kombinasi paket atau mengklaim kuota terbuang.</p>
    <form className="form" onSubmit={e=>e.preventDefault()}>
      <label>Pemakaian (GB/hari)<input id="economic-daily" type="number" min="0.1" max="100" step="any" value={daily} onChange={e=>setDaily(e.target.value)}/></label>
      <label>Periode<select value={horizon} onChange={e=>setHorizon(e.target.value)}>{[7,30,90].map(n=><option key={n} value={n}>{n} hari</option>)}</select></label>
      <label>Anggaran total (Rp)<input id="economic-budget" type="number" min="0" step="1" value={budget} onChange={e=>setBudget(e.target.value)}/></label>
      <label>Operator<select value={operator} onChange={e=>setOperator(e.target.value)}><option value="">Semua</option>{ops.map(o=><option key={o}>{o}</option>)}</select></label>
    </form>
    <h3>Pilihan Pareto</h3>
    <p className="planner-muted" role="status" data-pareto-count={result.frontier.length}>{!result.valid?"Kriteria tidak valid.":result.eligible===0?"Tidak ada paket sesuai batas.":`${result.frontier.length} pilihan tidak didominasi dari ${result.eligible} simulasi. Menampilkan maksimal 8; tidak ada satu pilihan yang selalu terbaik.`}</p>
    <div className="planner-results">{result.frontier.slice(0,8).map(p=><article className="planner-result" data-pareto-code={p.item.code} key={p.item.code}>
      <h3>{p.item.name}</h3><span className="planner-muted">{p.item.operator}</span><div className="planner-price">{rupiah(p.totalCost)}</div><p>{p.purchases}× pembelian · {gb(p.unusedGb)} nominal tidak digunakan selama periode</p>
    </article>)}</div>
    <h3>Perbandingan titik peralihan biaya</h3>
    <p className="planner-muted">Pilih dua paket dari maksimal 20 simulasi termurah dan 8 pilihan Pareto sesuai kriteria awal. Tabel menguji beberapa tingkat konsumsi tanpa membatasi biaya agar perbedaan terlihat. Anggaran awal tetap ditandai. Titik peralihan adalah rentang sampel, bukan titik impas eksak.</p>
    <div className="form">
      <label>Paket A<select id="economic-a" value={a?.code??""} onChange={e=>{setA(e.target.value);if(e.target.value===bCode)setB("");}}><option value="">Pilih A</option>{choices.map(p=><option key={p.item.code} value={p.item.code}>{p.item.name} · {p.item.operator}</option>)}</select></label>
      <label>Paket B<select id="economic-b" value={b?.code??""} onChange={e=>setB(e.target.value)}><option value="">Pilih B</option>{choices.filter(p=>p.item.code!==a?.code).map(p=><option key={p.item.code} value={p.item.code}>{p.item.name} · {p.item.operator}</option>)}</select></label>
    </div>
    {a&&b&&rows.length>0&&<>
      <div className="comparison-scroll" tabIndex={0} role="region" aria-label="Tabel perbandingan biaya"><table className="comparison-table"><thead><tr><th scope="col">GB/hari</th><th scope="col">A: {a.name}</th><th scope="col">B: {b.name}</th><th scope="col">Lebih murah</th></tr></thead><tbody>{rows.map(r=><tr key={r.dailyGb} data-economic-sample={r.dailyGb}><th scope="row">{r.dailyGb}</th><td>{r.a?rupiah(r.a.totalCost):"—"}{r.a&&input.budget!==undefined&&r.a.totalCost>input.budget?" (di atas anggaran)":""}</td><td>{r.b?rupiah(r.b.totalCost):"—"}{r.b&&input.budget!==undefined&&r.b.totalCost>input.budget?" (di atas anggaran)":""}</td><td>{r.winner==="a"?"A":r.winner==="b"?"B":r.winner==="tie"?"Sama":"—"}</td></tr>)}</tbody></table></div>
      <p className="planner-muted" data-economic-switches={switches.length}>{switches.length?switches.map(s=>`${s.from}–${s.to} GB/hari: ${s.fromWinner.toUpperCase()} → ${s.toWinner.toUpperCase()}`).join("; "):"Tidak ada pergantian pemenang yang terdeteksi pada sampel. Peralihan di antara sampel masih mungkin."}</p>
    </>}
  </div>;
}
