import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";
import { ShoppingCart } from "lucide-react";
import { useContext, useState, type MouseEvent } from "react";
import { CheckoutContext } from "./CheckoutContext.ts";
import {checkoutBlockReason} from "../api/cache.ts";
import { safeBuyUrl, type IbpItem } from "../api/ibp.ts";

/**
 * Tombol beli yang dipakai semua tampilan (kartu, daftar, tabel).
 * - Web: tautan biasa ke halaman pesan Babelii di tab baru.
 * - Aplikasi Android (Capacitor): dibuka di dalam aplikasi lewat Chrome Custom Tabs, bukan memindahkan ke Chrome.
 */
export function BuyButton({ item, small = false }: { item: IbpItem; small?: boolean }) {
  const {block,at}=useContext(CheckoutContext);
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);
  const cls = `btn${small ? " sm" : ""}`;
  const url = safeBuyUrl(item.buyUrl, item.code);
  if (item.available && url && block) return <span className={`${cls} disabled`} data-checkout-blocked="" aria-disabled="true">{block}</span>;
  if (item.available && url) {
    const onClick = (e: MouseEvent) => {
      if(at===null||checkoutBlockReason(navigator.onLine!==false,at,Date.now())){e.preventDefault();setFailed(true);return;}
      if (!Capacitor.isNativePlatform()) return;
      e.preventDefault();
      if (opening) return;
      setOpening(true);
      setFailed(false);
      void Browser.open({ url }).catch(() => setFailed(true)).finally(() => setOpening(false));
    };
    return (
      <a className={cls} data-buy-link="" aria-label={`${failed ? "Gagal membuka, coba lagi: " : opening ? "Membuka: " : "Beli "}${item.name}`} href={url} target="_blank" rel="noopener noreferrer" onClick={onClick}>
        <ShoppingCart size={small ? 14 : 16} strokeWidth={2.2} aria-hidden />
        {opening ? "Membuka…" : failed ? "Coba lagi" : "Beli"}
        {failed && <span role="status" className="buy-error"> — Gagal membuka halaman</span>}
      </a>
    );
  }
  return <span className={`${cls} disabled`}>Tidak tersedia</span>;
}
