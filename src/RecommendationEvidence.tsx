import { useState } from "react";
import { rupiah, rupiahPrecise, gb } from "./format.ts";
import { compareRecommendation, EXCLUSIONS, EXCLUSION_LABEL, metric, OBJECTIVE_LABEL, type RecommendationAnalysis } from "./recommend.ts";
const sign = (n:number, format:(n:number)=>string) => n===0 ? "0" : (n>0?"+":"−")+format(Math.abs(n));
const num = new Intl.NumberFormat("id-ID",{maximumFractionDigits:2});
export function RecommendationEvidence({ analysis }: {analysis: RecommendationAnalysis}) {
  const [baselineCode,setBaselineCode]=useState("");
  const [candidateCode,setCandidateCode]=useState("");
  const candidates=analysis.results.map(r=>r.item);
  const options=[...candidates];
  if (analysis.cheapest && !options.some(i=>i.code===analysis.cheapest!.code)) options.push(analysis.cheapest);
  const candidate=candidateCode?candidates.find(i=>i.code===candidateCode):candidates[0];
  const baseline=options.find(i=>i.code===baselineCode&&i.code!==candidate?.code);
  const delta=candidate&&baseline ? compareRecommendation(candidate,baseline,analysis.objective):null;
  return <details className="cost-planner recommendation-evidence">
    <summary>Mengapa paket ini direkomendasikan?</summary>
    <div className="planner-body">
      {!analysis.valid ? <p className="planner-muted" role="status">Masukkan kriteria yang valid. Tidak ada pengurutan untuk input ini.</p> : <>
        <p className="planner-muted" id="recommendation-count"><strong>{analysis.matched}</strong> dari {analysis.total} paket memenuhi semua kriteria. {analysis.results.length} ditampilkan; kriteria tidak dilonggarkan otomatis.</p>
        <p className="planner-muted">Diurutkan menurut {OBJECTIVE_LABEL[analysis.objective].toLowerCase()}, lalu harga pembelian dan kode produk jika seri. Kuota dan masa aktif berasal dari katalog, bukan tebakan nama atau kuota bebas pakai.</p>
        <dl className="recommendation-exclusions">{EXCLUSIONS.map(reason=><div key={reason}><dt>{EXCLUSION_LABEL[reason]}</dt><dd data-exclusion={reason}>{analysis.excluded[reason]}</dd></div>)}</dl>
        <p className="planner-muted">Satu paket dihitung sekali pada alasan pertama yang gagal. Paket mungkin juga gagal pada kriteria lain.</p>
        {candidates.length>0 && <div className="evidence-comparison">
          <h3>Bandingkan dengan paket acuan</h3>
          <label>Paket rekomendasi
            <select id="recommend-candidate" value={candidate?.code??""} onChange={e=>{setCandidateCode(e.target.value);if(e.target.value===baselineCode)setBaselineCode("");}}>
              {!candidate&&<option value="" disabled>Pilih rekomendasi yang masih memenuhi kriteria</option>}
              {candidates.map(i=><option key={i.code} value={i.code}>{i.name} · {rupiah(i.price)}</option>)}
            </select>
          </label>
          <label>Paket acuan (pilihan Anda)
            <select id="recommend-baseline" value={baseline?.code??""} onChange={e=>setBaselineCode(e.target.value)}>
              <option value="">Pilih paket pembanding</option>
              {options.filter(i=>i.code!==candidate?.code).map(i=><option key={i.code} value={i.code}>{i.name} · {rupiah(i.price)}{i.code===analysis.cheapest?.code?" (harga terendah)":""}</option>)}
            </select>
          </label>
          {!candidate&&<p role="status">Pilihan sebelumnya tidak lagi memenuhi kriteria. Pilih paket rekomendasi baru.</p>}
          {candidate && baseline && delta && <div className="planner-result" data-recommend-tradeoff="">
            <div className="planner-result-top">Rekomendasi dibanding acuan yang dipilih</div>
            <dl className="planner-metrics">
              <div><dt>{OBJECTIVE_LABEL[analysis.objective]} rekomendasi</dt><dd>{rupiahPrecise(metric(candidate,analysis.objective)!)}</dd></div>
              <div><dt>{OBJECTIVE_LABEL[analysis.objective]} acuan</dt><dd>{rupiahPrecise(metric(baseline,analysis.objective)!)}</dd></div>
              <div><dt>Selisih harga pembelian</dt><dd data-tradeoff-price={delta.priceDelta}>{sign(delta.priceDelta,rupiah)}</dd></div>
              <div><dt>Selisih kuota katalog</dt><dd>{sign(delta.quotaDelta,gb)}</dd></div>
              <div><dt>Selisih masa aktif</dt><dd>{sign(delta.validityDelta,n=>num.format(n)+" hari")}</dd></div>
              <div><dt>Selisih metrik yang dipilih</dt><dd>{delta.metricReductionPct===0?"Sama":num.format(Math.abs(delta.metricReductionPct))+"% "+(delta.metricReductionPct>0?"lebih rendah":"lebih tinggi")}</dd></div>
            </dl>
            <p className="planner-muted">Selisih metrik bukan jaminan penghematan uang. Gunakan simulasi biaya untuk periode pemakaian yang sama.</p>
          </div>}
        </div>}
      </>}
      <p className="planner-muted">Kualitas jaringan, kuota utama/lokal, FUP, hotspot, dan aturan pembelian ulang belum terverifikasi di API. Periksa ketentuan produk sebelum membeli.</p>
    </div>
  </details>;
}
