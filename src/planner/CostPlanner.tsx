import { useEffect, useMemo, useState } from "react";
import type { UsageProfile } from "../profile/model.ts";
import type { IbpItem } from "../api/ibp.ts";
import { BuyButton } from "../components/BuyButton.tsx";
import { PackageActions } from "../shortlist/PackageActions.tsx";
import { gb, rupiah } from "../format.ts";
import { cleanTitle } from "../presentation/title.ts";
import { planCosts, validPlanInput, type PlanInput } from "./engine.ts";

type PlannerSeed={profile:UsageProfile;revision:number};
export function CostPlanner({ items, onScenario,seed }: { items: IbpItem[]; onScenario:(code:string,daily:string,horizon:string)=>void;seed:PlannerSeed|null }) {
  const [open, setOpen] = useState(false);
  useEffect(()=>{if(seed)setOpen(true)},[seed]);
  return (
    <details className="cost-planner internet-cost-planner" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>Simulasi biaya internet</summary>
      {open && <PlannerForm key={seed?.revision??0} items={items} onScenario={onScenario} seed={seed?.profile}/>}
    </details>
  );
}

function PlannerForm({ items,onScenario,seed }: { items: IbpItem[]; onScenario:(code:string,daily:string,horizon:string)=>void;seed?:UsageProfile }) {
  const [daily, setDaily] = useState(String(seed?.dailyGb??1));
  const [horizon, setHorizon] = useState(String(seed?.horizonDays??30));
  const [budget, setBudget] = useState(seed?.budget==null?"":String(seed.budget));
  const [operator, setOperator] = useState(seed?.operator??"");
  const ops = useMemo(() => [...new Set([...items.filter(i => i.available).map(i => i.operator),...(operator?[operator]:[])])].sort(), [items,operator]);
  const input: PlanInput = { dailyGb: Number(daily), horizonDays: Number(horizon),
    budget: budget.trim() === "" ? undefined : Number(budget), operator: operator || undefined };
  const valid = validPlanInput(input);
  const plans = useMemo(() => planCosts(items, input), [items, daily, horizon, budget, operator]);
  return (
    <div className="planner-body">
      <p className="planner-muted">Bandingkan estimasi biaya untuk pemakaian harian yang sama, termasuk pembelian ulang saat kuota atau masa aktif habis.</p>
      <form className="form" onSubmit={e => e.preventDefault()}>
        <label>Pemakaian per hari (GB)
          <input id="planner-daily" type="number" inputMode="decimal" min="0.1" max="100" step="0.1" required value={daily} onChange={e => setDaily(e.target.value)} />
        </label>
        <label>Periode simulasi
          <select id="planner-horizon" value={horizon} onChange={e => setHorizon(e.target.value)}>
            <option value="7">7 hari</option><option value="30">30 hari</option><option value="90">90 hari</option>
          </select>
        </label>
        <label>Anggaran total (Rp, opsional)
          <input id="planner-budget" type="number" inputMode="numeric" min="0" step="1" value={budget} onChange={e => setBudget(e.target.value)} placeholder="Tanpa batas" />
        </label>
        <label>Operator
          <select id="planner-operator" value={operator} onChange={e => setOperator(e.target.value)}>
            <option value="">Semua operator</option>{ops.map(op => <option key={op}>{op}</option>)}
          </select>
        </label>
      </form>
      <p className="planner-muted" role="status">
        {!valid ? "Masukkan pemakaian 0,1–100 GB/hari dan anggaran yang valid."
          : plans.length === 0 ? "Tidak ada paket yang memenuhi anggaran dan kriteria."
          : `Kebutuhan estimasi ${gb(input.dailyGb * input.horizonDays)} selama ${input.horizonDays} hari. ${plans.length} pilihan biaya terendah.`}
      </p>
      {valid && plans.length > 0 && <div className="planner-results">
        {plans.map((p, i) => (
          <article className="planner-result" key={p.item.code} data-plan-code={p.item.code} data-plan-cost={p.totalCost}>
            <div className="planner-result-top"><span>{i === 0 ? "Estimasi biaya terendah" : `Alternatif ${i}`}</span><strong>{p.item.operator}</strong></div>
            <h3>{cleanTitle(p.item.name)}</h3>
            <strong className="planner-price">{rupiah(p.totalCost)}</strong><small> / {input.horizonDays} hari</small>
            <dl className="planner-metrics">
              <div><dt>Pembelian</dt><dd>{p.purchases}×</dd></div>
              <div><dt>Harga per paket</dt><dd>{rupiah(p.item.price)}</dd></div>
              <div><dt>Kuota / masa aktif</dt><dd>{gb(p.item.volumeGb)} / {p.item.validityDays} hari</dd></div>
              <div><dt>Kuota belum terpakai*</dt><dd>{gb(p.unusedGb)}</dd></div>
            </dl>
            <p className="planner-muted">Pembelian ulang sekitar setiap {+p.usableDaysPerPurchase.toFixed(2)} hari jika pemakaian konstan ({p.limitingFactor === "quota" ? "batas kuota" : p.limitingFactor === "validity" ? "batas masa aktif" : "kuota dan masa aktif"}).</p>
            <BuyButton item={p.item} small />
            <PackageActions item={p.item}/>
            <button type="button" className="tbtn" data-scenario-from={p.item.code} onClick={()=>onScenario(p.item.code,daily,horizon)}>Uji sensitivitas paket ini</button>
          </article>
        ))}
      </div>}
      <p className="planner-muted">*Simulasi mengasumsikan seluruh kuota dapat dipakai, harga tetap, tanpa rollover, dan paket yang sama bisa dibeli ulang. Sisa kuota termasuk yang kedaluwarsa atau belum terpakai di akhir periode. Syarat operator, kuota lokal/aplikasi, FUP, biaya tambahan dan aturan pembelian ulang dapat mengubah hasil. Bukan jaminan biaya atau ketersediaan.</p>
    </div>
  );
}
