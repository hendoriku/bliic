import { useState } from "react";
import { LedgerBackup } from "./LedgerBackup.tsx";
import { historicalEconomics } from "./model.ts";
import { gb,rupiah,rupiahPrecise } from "../format.ts";
import { addEntry,addReading,closeEntry,expenseSummary,finalEconomics,forecast,localDay,MAX_PACKAGES,MAX_READINGS,packageStatus,type Entry } from "./model.ts";
import type { useLedger } from "./useLedger.ts";
type Store=ReturnType<typeof useLedger>;
const nullable=(v:FormDataEntryValue|null)=>v===null||String(v).trim()===""?null:Number(v);
export function PersonalDashboard({store,today,budget}:{store:Store;today:string;budget:number|null}){
  const [month,setMonth]=useState(today.slice(0,7));
  const [addOpen,setAddOpen]=useState(false);
  const [confirmClear,setConfirmClear]=useState(false);
  const [error,setError]=useState("");
  const totals=expenseSummary(store.ledger,month,budget);
  const history=historicalEconomics(store.ledger,month);
  const active=store.ledger.entries.filter(e=>packageStatus(e,today)==="active");
  const sorted=[...store.ledger.entries].sort((a,b)=>Number(packageStatus(b,today)==="active")-Number(packageStatus(a,today)==="active")||b.purchasedOn.localeCompare(a.purchasedOn)||a.id.localeCompare(b.id));
  return <section className="personal-dashboard">
    <h2 className="h2">Internet Saya</h2>
    <p className="planner-muted">Catatan manual untuk satu perangkat/profil. Tidak membaca konsumsi perangkat, tidak mengakses akun operator, dan bukan bukti transaksi Babelii. Data hanya tersimpan di perangkat ini.</p>
    {store.status==="corrupt"&&<p role="alert">Catatan tersimpan tidak valid. Data lama tidak ditimpa. Hapus catatan secara eksplisit untuk mulai kembali.</p>}
    {store.status==="conflict"&&<div role="alert" className="catalogue-status" data-ledger-conflict="">Catatan di penyimpanan berubah atau belum dibaca. Untuk menghindari menimpa data, muat ulang catatan sebelum mengedit. Perubahan sesi yang belum disimpan akan hilang.<button type="button" className="tbtn" id="ledger-reload" onClick={()=>{store.reload();setAddOpen(false);setConfirmClear(false);setError("");}}>Muat ulang catatan</button></div>}
    {store.status==="session"&&<p role="status">Penyimpanan lokal tidak dapat dipastikan. Catatan sesi dapat hilang setelah aplikasi ditutup; penghapusan data lama mungkin belum berhasil.</p>}
    <label className="personal-month">Bulan pembelian<input id="personal-month" type="month" value={month} onChange={e=>{if(/^\d{4}-\d{2}$/.test(e.target.value))setMonth(e.target.value);}}/></label>
    <div className="personal-metrics">
      <div><small>Pengeluaran tercatat</small><strong data-personal-expense={totals.total}>{rupiah(totals.total)}</strong><span>{totals.count} pembelian</span></div>
      <div><small>Paket aktif tercatat</small><strong data-personal-active={active.length}>{active.length}</strong><span>Tidak menjumlahkan kuota lintas paket</span></div>
      {budget!==null&&<div><small>{totals.remaining!<0?"Melampaui anggaran profil":"Sisa anggaran profil"}</small><strong>{rupiah(Math.abs(totals.remaining!))}</strong><span>Anggaran profil 30 hari sebagai acuan bulan kalender, bukan periode identik.</span></div>}
    </div>
    <details className="cost-planner personal-history"><summary>Efisiensi historis bulan pembelian</summary><div className="planner-body"><p className="planner-muted">Hanya paket dengan kuota awal dan akhir terkonfirmasi; biaya tertimbang = jumlah biaya / jumlah konsumsi tercatat. Bukan rerata harga per paket.</p><dl className="planner-metrics"><div><dt>Cakupan data</dt><dd data-history-known={history.known}>{history.known}/{history.count} paket</dd></div><div><dt>Konsumsi terkonfirmasi</dt><dd>{history.known?gb(history.used):"—"}</dd></div><div><dt>Biaya tertimbang per GB</dt><dd data-history-cost={history.weightedCost??undefined}>{history.weightedCost===null?"—":rupiahPrecise(history.weightedCost)}</dd></div><div><dt>Utilisasi kuota</dt><dd>{history.utilization===null?"—":(history.utilization*100).toFixed(1)+"%"}</dd></div><div><dt>Sisa saat kedaluwarsa</dt><dd>{history.expiryKnown?gb(history.unused):"—"} · {history.expiryKnown} paket terkonfirmasi</dd></div></dl></div></details>
    <LedgerBackup store={store} today={today}/>
    <div className="bar"><h3 className="h2">Paket &amp; riwayat ({store.ledger.entries.length}/{MAX_PACKAGES})</h3><button type="button" id="personal-add" className="tbtn" aria-expanded={addOpen} disabled={store.status==="corrupt"||store.status==="conflict"||store.ledger.entries.length>=MAX_PACKAGES} onClick={()=>setAddOpen(v=>!v)}>{addOpen?"Batal":"Catat pembelian"}</button></div>
    {addOpen&&<form className="form personal-form" onSubmit={e=>{
      e.preventDefault();const data=new FormData(e.currentTarget);
      const entry:Entry={id:crypto.randomUUID(),name:String(data.get("name")??""),operator:String(data.get("operator")??""),price:Number(data.get("price")),purchasedOn:String(data.get("purchase")),activatedOn:String(data.get("activation")),expiresOn:String(data.get("expiry")),initialGb:nullable(data.get("quota")),readings:[],closedOn:null,finalGb:null};
      const next=addEntry(store.ledger,entry,today);
      if(!next||!store.save(next)){setError("Catatan tidak valid atau batas penyimpanan tercapai. Periksa tanggal, harga dan kuota.");return;}
      setError("");setAddOpen(false);
    }}>
      <label>Nama paket<input name="name" required maxLength={120}/></label>
      <label>Operator<input name="operator" required maxLength={64}/></label>
      <label>Harga dibayar (Rp)<input name="price" required type="number" min="0" max="1000000000" step="1"/></label>
      <label>Tanggal pembelian<input name="purchase" required type="date" defaultValue={today} max={today}/></label>
      <label>Tanggal aktivasi<input name="activation" required type="date" defaultValue={today} max={today}/></label>
      <label>Tanggal pertama tidak aktif<input name="expiry" required type="date"/></label>
      <label>Kuota awal terkonfirmasi (GB, opsional)<input name="quota" type="number" min="0.001" max="100000" step="any"/></label>
      <button className="tbtn" type="submit" id="personal-save">Simpan pembelian</button>
    </form>}
    {error&&<p role="alert">{error}</p>}
    {!sorted.length&&<p className="planner-muted">Belum ada catatan pembelian.</p>}
    <div className="personal-entries">{sorted.map(entry=><PackageEntry key={entry.id} entry={entry} store={store} today={today}/>)}</div>
    {(store.ledger.entries.length>0||store.status!=="ready")&&<div className="tool-actions"><button className="tbtn" type="button" id="personal-clear" onClick={()=>setConfirmClear(v=>!v)}>Hapus semua catatan</button>{confirmClear&&<><span>Penghapusan permanen pada perangkat ini.</span><button type="button" className="tbtn" id="personal-confirm-clear" disabled={store.status==="conflict"} onClick={()=>{if(store.clear()){setConfirmClear(false);setAddOpen(false);setError("");}else setError("Muat ulang catatan terlebih dahulu.");}}>Konfirmasi hapus</button><button type="button" className="tbtn" onClick={()=>setConfirmClear(false)}>Batal</button></>}</div>}
  </section>;
}
function PackageEntry({entry,store,today}:{entry:Entry;store:Store;today:string}){
  const [mode,setMode]=useState<"reading"|"close"|"delete"|null>(null);
  const [error,setError]=useState("");
  const status=packageStatus(entry,today),prediction=forecast(entry,today),economics=finalEconomics(entry);
  const last=entry.readings.at(-1);
  const done=()=>{setMode(null);setError("");};
  return <article className="planner-result personal-entry" data-personal-entry={entry.id}>
    <div className="planner-result-top"><span>{entry.operator}</span><strong>{status==="active"?"Aktif":status==="expired"?"Kedaluwarsa (belum ditutup)":"Ditutup"}</strong></div>
    <h3>{entry.name}</h3><strong>{rupiah(entry.price)}</strong>
    <p className="planner-muted">Dibeli {entry.purchasedOn} · Aktif {entry.activatedOn} · Tidak aktif mulai {entry.expiresOn}{entry.closedOn?" · Ditutup "+entry.closedOn:""}</p>
    <dl className="planner-metrics">
      <div><dt>Kuota awal terkonfirmasi</dt><dd>{gb(entry.initialGb)}</dd></div>
      <div><dt>{entry.closedOn?"Kuota akhir tercatat":"Sisa terakhir tercatat"}</dt><dd>{gb(entry.closedOn?entry.finalGb:last?.remainingGb??null)}</dd></div>
      {prediction&&<><div><dt>Rata-rata dari catatan</dt><dd data-consumption-rate={prediction.rate}>{gb(prediction.rate)}/hari</dd></div><div><dt>Estimasi batas berikutnya</dt><dd data-forecast-days={Math.min(prediction.projectedDays,prediction.validityDays)}>{Math.ceil(Math.min(prediction.projectedDays,prediction.validityDays))} hari · {prediction.limitedBy==="quota"?"kuota":prediction.limitedBy==="validity"?"masa aktif":"keduanya"}</dd></div></>}
      {economics&&<><div><dt>Konsumsi tercatat</dt><dd data-actual-used={economics.usedGb}>{gb(economics.usedGb)}</dd></div><div><dt>Biaya/GB konsumsi tercatat</dt><dd data-actual-cost={economics.costPerUsedGb??undefined}>{economics.costPerUsedGb===null?"—":rupiahPrecise(economics.costPerUsedGb)}</dd></div><div><dt>Sisa saat kedaluwarsa terkonfirmasi</dt><dd>{gb(economics.unusedAtExpiryGb)}</dd></div></>}
    </dl>
    {prediction?<p className="planner-muted">Proyeksi konstan dari {prediction.from} sampai {prediction.to}; bukan pembacaan kuota saat ini.</p>:status==="active"&&<p className="planner-muted">Prediksi memerlukan minimal dua catatan berbeda tanggal, konsumsi positif, dan catatan terbaru maksimal 7 hari.</p>}
    {last&&<details><summary>Catatan sisa kuota ({entry.readings.length}/{MAX_READINGS})</summary><div className="personal-readings">{[...entry.readings].reverse().map(r=><p key={r.day}>{r.day} · {gb(r.remainingGb)}</p>)}</div></details>}
    <div className="tool-actions">
      {entry.closedOn===null&&entry.readings.length<MAX_READINGS&&<button className="tbtn" type="button" data-add-reading="" onClick={()=>{setError("");setMode(mode==="reading"?null:"reading");}}>Catat sisa kuota</button>}
      {entry.closedOn===null&&<button className="tbtn" type="button" data-close-entry="" onClick={()=>{setError("");setMode(mode==="close"?null:"close");}}>Tutup paket</button>}
      <button className="tbtn" type="button" onClick={()=>{setError("");setMode(mode==="delete"?null:"delete");}}>Hapus catatan</button>
    </div>
    {mode==="reading"&&<form className="form" onSubmit={e=>{e.preventDefault();const d=new FormData(e.currentTarget);const next=addReading(store.ledger,entry.id,{day:String(d.get("day")),remainingGb:Number(d.get("remaining"))},today);if(!next||!store.save(next)){setError("Gunakan tanggal setelah catatan sebelumnya, sebelum kedaluwarsa, dan sisa kuota tidak melebihi sebelumnya.");return;}done();}}>
      <label>Tanggal pengamatan<input name="day" type="date" min={entry.activatedOn} max={today} required defaultValue={today<entry.expiresOn?today:""}/></label><label>Sisa kuota (GB)<input name="remaining" type="number" required min="0" max="100000" step="any"/></label><button className="tbtn" data-save-reading="" type="submit">Simpan pengamatan</button>
    </form>}
    {mode==="close"&&<form className="form" onSubmit={e=>{e.preventDefault();const d=new FormData(e.currentTarget);const next=closeEntry(store.ledger,entry.id,String(d.get("day")),nullable(d.get("final")),today);if(!next||!store.save(next)){setError("Tanggal penutupan dan kuota akhir tidak konsisten.");return;}done();}}>
      <label>Tanggal berakhir/dihentikan<input name="day" type="date" required min={entry.activatedOn} max={today<entry.expiresOn?today:entry.expiresOn} defaultValue={today<entry.expiresOn?today:entry.expiresOn}/></label><label>Sisa kuota terkonfirmasi pada tanggal tersebut (opsional)<input name="final" type="number" min="0" max="100000" step="any"/></label><button type="submit" className="tbtn" data-save-close="">Konfirmasi tutup</button><p className="planner-muted">Kosongkan sisa akhir jika tidak diketahui. Tidak menganggap kuota terakhir otomatis menjadi kuota terbuang.</p>
    </form>}
    {mode==="delete"&&<div className="tool-actions"><span>Hapus pembelian dan seluruh pengamatannya?</span><button type="button" className="tbtn" onClick={()=>{if(!store.save({version:1,entries:store.ledger.entries.filter(e=>e.id!==entry.id)}))setError("Tidak dapat menghapus.");else done();}}>Konfirmasi hapus</button><button type="button" className="tbtn" onClick={done}>Batal</button></div>}
    {error&&<p role="alert">{error}</p>}
  </article>;
}
