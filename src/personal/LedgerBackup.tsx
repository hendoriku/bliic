import {useState} from "react";
import {exportLedger,importLedger,recoverableRaw} from "./backup.ts";
import {MAX_BYTES} from "./model.ts";
import type {useLedger} from "./useLedger.ts";
export function LedgerBackup({store,today}:{store:ReturnType<typeof useLedger>;today:string}){
  const [open,setOpen]=useState(false);
  return <details className="cost-planner ledger-backup" onToggle={e=>setOpen(e.currentTarget.open)}><summary>Cadangan dan pemulihan catatan</summary>{open&&<BackupBody store={store} today={today}/>}</details>;
}
function BackupBody({store,today}:{store:ReturnType<typeof useLedger>;today:string}){
  const [output,setOutput]=useState(""),[input,setInput]=useState(""),[confirm,setConfirm]=useState(false),[message,setMessage]=useState("");
  const blocked=store.status==="corrupt"||store.status==="conflict";
  const recovery=store.status==="corrupt"?recoverableRaw(store.raw):null;
  return <div className="planner-body">
    <p className="planner-muted">Cadangan JSON berisi catatan pembelian dan kuota pribadi, tanpa enkripsi. Simpan di tempat aman. Bli.ic tidak mengirim atau mengunggahnya. Pemulihan mengganti seluruh ledger, bukan menggabungkan data; semua profil tambahan dan catatan diganti, sedangkan profil rekomendasi dan watchlist terpisah tidak berubah. Cadangan versi 2 tidak boleh dipulihkan pada versi aplikasi lama.</p>
    {store.status==="corrupt"&&<p className="planner-muted">Cadangan mentah belum tervalidasi. Simpan sebelum menghapus catatan; versi aplikasi lain mungkin masih dapat membacanya. {recovery===null?"Data mentah melebihi batas atau tidak tersedia untuk disalin di sini.":""}</p>}
    {recovery!==null&&<button id="ledger-recover-raw" type="button" className="tbtn" onClick={()=>setOutput(recovery)}>Salin data mentah untuk pemulihan</button>}
    <button id="ledger-export" type="button" className="tbtn" disabled={blocked} onClick={()=>setOutput(exportLedger(store.ledger))}>Buat teks cadangan</button>
    {output&&<label>{store.status==="corrupt"?"Data mentah (belum tervalidasi)":"Salin teks cadangan"}<textarea id="ledger-export-text" rows={4} readOnly value={output} onFocus={e=>e.currentTarget.select()}/></label>}
    <label>Tempel JSON cadangan<textarea id="ledger-import-text" rows={4} maxLength={MAX_BYTES} value={input} onChange={e=>{setInput(e.target.value);setConfirm(false);setMessage("");}}/></label>
    <label className="check"><input id="ledger-replace-confirm" type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/>Saya setuju mengganti semua catatan saat ini.</label>
    <button id="ledger-import" type="button" className="tbtn" disabled={blocked||!confirm||!input.trim()} onClick={()=>{
      const ledger=importLedger(input,today);if(!ledger||!store.save(ledger)){setMessage("Cadangan tidak valid atau penyimpanan berubah. Catatan tidak diganti.");return;}
      setMessage("Cadangan dipulihkan ke sesi ini. Periksa status penyimpanan.");setConfirm(false);setInput("");setOutput("");
    }}>Pulihkan cadangan</button>
    {message&&<p role="status" data-backup-message="">{message}</p>}
  </div>;
}
