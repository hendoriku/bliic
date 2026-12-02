import {useMemo,useState} from "react";
import type {IbpItem} from "../api/ibp.ts";
import {formatDateTime,rupiah} from "../format.ts";
import {CATALOGUES,CONTACT_URL,REPO_URL,SORTS,catalogueSummary,publicQuery,publicSample,requestExample,type Catalogue,type Query,type Language} from "./model.ts";
const labels:Record<Catalogue,string>={"ibp":"IBP (gabungan)","data-voucher":"Data Voucher","electric-quota":"Kuota Elektrik","data-package":"Paket Data"};
export function PartnerCenter({items,at,online,stale}:{items:readonly IbpItem[]|null;at:number|null;online:boolean;stale:boolean}){
  const stats=useMemo(()=>items===null?null:catalogueSummary(items),[items]);
  const [q,setQ]=useState<Query>({catalogue:"ibp",brand:"",available:false,sort:""});
  const [lang,setLang]=useState<Language>("curl");
  const [showAll,setShowAll]=useState(false);
  const [sampleCode,setSampleCode]=useState("");
  const [copy,setCopy]=useState("");
  const url=publicQuery(q),snippet=requestExample(q,lang);
  const sampleItems=useMemo(()=>items?.slice(0,20)??[],[items]);
  const sample=sampleItems.find(i=>i.code===sampleCode)??sampleItems[0];
  async function copyText(value:string){
    try{await navigator.clipboard.writeText(value);setCopy("Teks disalin.");}
    catch{setCopy("Clipboard tidak tersedia. Pilih dan salin teks secara manual.");}
  }
  return <section className="partner-center" data-partner-center="">
    <header className="partner-intro">
      <p className="partner-eyebrow">FOR DEVELOPERS &amp; BUSINESS PARTNERS</p>
      <h2>Build with Babelii</h2>
      <p>Bli.ic adalah contoh aplikasi independen yang memanfaatkan katalog produk internet Babelii. Jelajahi data yang terstandardisasi, evaluasi integrasi, dan diskusikan kebutuhan kemitraan H2H.</p>
      <p className="planner-muted">Explore standardized catalogue data and discuss server-to-server cooperation. Public catalogue access is read-only; H2H transaction access requires separate qualification and approval.</p>
      <div className="tool-actions"><a className="btn" data-partner-contact="" href={CONTACT_URL} target="_blank" rel="noopener noreferrer">Diskusikan kemitraan</a><a className="tbtn" href={REPO_URL} target="_blank" rel="noopener noreferrer">Source code &amp; docs</a></div>
      <p className="planner-muted">Kontak mengarah ke halaman kontak Babelii, bukan pendaftaran otomatis atau persetujuan H2H. Jangan kirim kredensial atau data pelanggan melalui kanal publik.</p>
    </header>
    <section className="partner-panel">
      <h3>Catalogue intelligence</h3>
      <p className="planner-muted">Ringkasan snapshot IBP yang sudah diterima dan dinormalisasi aplikasi. Hanya produk harga tetap yang ditampilkan client; bukan seluruh produk Babelii, daftar harga reseller, atau jaminan stok.</p>
      {stats&&at!==null?<><p data-partner-snapshot="">Snapshot {formatDateTime(at)} · {!online?"Offline / tersimpan":stale?"Perlu disegarkan":"Dalam batas usia tampilan"}</p>
      <dl className="partner-metrics">
        <div><dt>Produk terlihat</dt><dd data-partner-count={stats.count}>{stats.count}</dd></div>
        <div><dt>Kode unik terlihat</dt><dd>{stats.unique}</dd></div>
        <div><dt>Tersedia tercatat</dt><dd>{stats.available}</dd></div>
        <div><dt>Kuota &amp; masa aktif terstruktur</dt><dd>{stats.both}/{stats.count}</dd></div>
        <div><dt>Operator tercatat (termasuk tidak diketahui)</dt><dd>{stats.operators.length}</dd></div>
        <div><dt>Rentang harga publik terlihat</dt><dd>{stats.min===null||stats.max===null?"—":rupiah(stats.min)+" – "+rupiah(stats.max)}</dd></div>
      </dl>
      <p className="planner-muted">Kelengkapan kuota {stats.volume}/{stats.count}; masa aktif {stats.validity}/{stats.count}. Nilai kosong bisa sesuai karakter produk unlimited; bukan skor kualitas pemasok. Kode unik diperiksa pada data client setelah validasi, bukan audit database sumber.</p>
      <h4>Distribusi operator</h4>
      <div className="partner-distribution">{stats.operators.slice(0,showAll?stats.operators.length:8).map(o=><div key={o.name} className="partner-distribution-row"><span>{o.name==="-"?"Tidak diketahui":o.name}</span><div aria-hidden="true"><i style={{width:(stats.count?100*o.count/stats.count:0)+"%"}}/></div><span>{o.available}/{o.count}</span></div>)}</div>
      <p className="planner-muted">Tersedia tercatat / jumlah produk. Asal katalog: {stats.categories.map(c=>c.name+" ("+c.count+")").join(", ")||"—"}.</p>
      {stats.operators.length>8&&<button className="tbtn" type="button" onClick={()=>setShowAll(v=>!v)}>{showAll?"Ringkas":"Lihat seluruh operator"}</button>}
      {sample&&<details><summary>Contoh struktur produk dari snapshot</summary><label>Pilih dari maksimal 20 contoh<select id="partner-sample" value={sample.code} onChange={e=>setSampleCode(e.target.value)}>{sampleItems.map(i=><option key={i.code} value={i.code}>{i.code} · {i.name}</option>)}</select></label><pre tabIndex={0} data-partner-sample="">{JSON.stringify(publicSample(sample),null,2)}</pre><p className="planner-muted">Proyeksi field publik yang dipilih, bukan respons API lengkap. Kuota tercantum bukan bukti kuota bebas pembatasan.</p></details>}
      </>:<p role="status" data-partner-no-snapshot="">Snapshot katalog belum tersedia atau melewati batas usia. Dokumentasi dan pembuat contoh tetap dapat digunakan.</p>}
    </section>
    <section className="partner-panel">
      <h3>Public API playground</h3>
      <p>Susun permintaan GET tanpa akun atau token. Tidak ada request otomatis dari alat ini. Buka URL secara eksplisit untuk menguji API publik.</p>
      <div className="form">
        <label>Katalog<select id="partner-catalogue" value={q.catalogue} onChange={e=>setQ(v=>({...v,catalogue:e.target.value as Catalogue}))}>{CATALOGUES.map(c=><option key={c} value={c}>{labels[c]}</option>)}</select></label>
        <label>Operator (nama persis, opsional)<input id="partner-brand" value={q.brand} maxLength={128} onChange={e=>setQ(v=>({...v,brand:e.target.value}))} placeholder="XL"/></label>
        <label>Urutan<select id="partner-sort" value={q.sort} onChange={e=>setQ(v=>({...v,sort:e.target.value as Query["sort"]}))}>{SORTS.map(s=><option key={s} value={s}>{s||"Default server"}</option>)}</select></label>
        <label className="partner-check"><input id="partner-available" type="checkbox" checked={q.available} onChange={e=>setQ(v=>({...v,available:e.target.checked}))}/> Hanya tersedia</label>
      </div>
      <pre data-partner-url="" tabIndex={0}>{url??"Filter tidak valid"}</pre>
      <label>Contoh bahasa<select id="partner-language" value={lang} onChange={e=>{setLang(e.target.value as Language);setCopy("");}}>{["curl","javascript","python","php"].map(l=><option key={l} value={l}>{l==="php"?"PHP / Laravel":l}</option>)}</select></label>
      <pre data-partner-code="" tabIndex={0}>{snippet??"Permintaan tidak valid"}</pre>
      <div className="tool-actions"><button type="button" className="tbtn" disabled={!snippet} onClick={()=>snippet&&void copyText(snippet)}>Salin contoh</button>{url&&<a className="tbtn" data-partner-api-open="" href={url} target="_blank" rel="noopener noreferrer">Buka URL API</a>}</div>
      {copy&&<p role="status">{copy}</p>}
      <p className="planner-muted">Respons daftar lengkap memiliki data, meta dan links; periksa meta.total sebelum mengganti snapshot. Hormati cache, ETag/304, HTTP 429 dan Retry-After. Contoh sederhana bukan client produksi lengkap.</p>
    </section>
    <section className="partner-panel">
      <h3>Integration pathway</h3>
      <ol><li>Evaluasi kontrak katalog publik dan kebutuhan produk.</li><li>Diskusikan jenis integrasi, estimasi volume dan kebutuhan operasional melalui kontak Babelii.</li><li>Setelah kualifikasi, sepakati kontrak, sandbox dan acceptance bersama tim backend.</li><li>Akses transaksi hanya setelah persetujuan dan kontrol keamanan yang diperlukan.</li></ol>
      <p className="planner-muted">Belum ada sandbox H2H publik atau pendaftaran otomatis pada Bli.ic. Harga publik bukan harga khusus mitra; tidak ada janji SLA, margin, saldo, cakupan supplier, atau persetujuan.</p>
      <a href={CONTACT_URL} target="_blank" rel="noopener noreferrer">Hubungi Babelii untuk membahas kebutuhan integrasi</a>
    </section>
  </section>;
}
