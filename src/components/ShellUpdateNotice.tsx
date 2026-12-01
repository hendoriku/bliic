import { useSyncExternalStore } from "react";
import { hasPendingShellUpdate,subscribeShellUpdate } from "../registerShell.ts";
export function ShellUpdateNotice(){
  const pending=useSyncExternalStore(subscribeShellUpdate,hasPendingShellUpdate);
  return pending?<aside className="shell-update" role="status" data-shell-update="">Versi baru siap. Simpan kebutuhan Anda, tutup semua tab Bli.ic, lalu buka kembali untuk memperbarui aplikasi.</aside>:null;
}
