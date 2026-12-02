import { useDeferredValue, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import type { IbpItem } from "../api/ibp.ts";
import { BuyButton } from "../components/BuyButton.tsx";
import { PriceVisual } from "./PriceVisual.tsx";
import { formatDateTime, gb, rupiah, rupiahPrecise } from "../format.ts";
import { comparisonMetrics, MAX_COMPARE, MAX_WATCH, toggleComparison, watchable, historyStats, MAX_HISTORY } from "./model.ts";
import type { useWatchlist } from "./useWatchlist.ts";

type Watchlist = ReturnType<typeof useWatchlist>;
const money = (n: number | null) => n === null ? "—" : rupiahPrecise(n);
const signed = (n: number) => n === 0 ? "Tidak berubah" : (n > 0 ? "+" : "−") + rupiah(Math.abs(n));
export function PackageTools({ items, at, watch, compare, setCompare, open, setOpen }: { items: IbpItem[]; at: number; watch: Watchlist; compare: string[]; setCompare: Dispatch<SetStateAction<string[]>>; open:boolean; setOpen:(v:boolean)=>void }) {
  return (
    <details className="cost-planner package-tools" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>Bandingkan & pantau paket{compare.length>0 ? ` · ${compare.length} dibandingkan` : ""}{watch.list.length > 0 ? ` · ${watch.list.length} dipantau` : ""}</summary>
      {open && <ToolsBody items={items} at={at} watch={watch} compare={compare} setCompare={setCompare} />}
    </details>
  );
}

function ToolsBody({ items, at, watch, compare, setCompare }: { items: IbpItem[]; at: number; watch: Watchlist; compare: string[]; setCompare: Dispatch<SetStateAction<string[]>> }) {
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query).trim().toLowerCase();
  const index = useMemo(() => new Map(items.map(i => [i.code, i])), [items]);
  const results = useMemo(() => {
    if (!q) return [];
    const found: IbpItem[] = [];
    for (const i of items) {
      if (i.search.includes(q) || i.operator.toLowerCase().includes(q)) found.push(i);
      if (found.length >= 8) break;
    }
    return found;
  }, [items, q]);
  const saved = new Set(watch.list.map(w => w.code));
  const toggle = (code: string) => setCompare(prev=>toggleComparison(prev, code));
  const chosen = compare.map(code => ({ code, item: index.get(code) }));
  return (
    <div className="planner-body">
      <p className="planner-muted">Pilih maksimal {MAX_COMPARE} paket untuk membandingkan, atau simpan maksimal {MAX_WATCH} paket untuk memantau perubahan.</p>
      <label className="tool-search">Cari nama, operator, atau kode
        <input id="package-tools-query" type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Mis. XL 10GB" />
      </label>
      {q && <div className="tool-options">
        {results.length === 0 && <p className="planner-muted">Paket tidak ditemukan.</p>}
        {results.map(i => <div className="tool-option" key={i.code}>
          <div><strong>{i.name}</strong><small>{i.operator} · {money(comparisonMetrics(i).price)} · {i.available ? "Tersedia" : "Tidak tersedia"} · {i.code}</small></div>
          <div className="tool-actions">
            <button type="button" className="tbtn" data-compare-code={i.code} aria-pressed={compare.includes(i.code)} disabled={!compare.includes(i.code) && compare.length >= MAX_COMPARE} onClick={() => toggle(i.code)}>{compare.includes(i.code) ? "Dipilih" : "Bandingkan"}</button>
            <button type="button" className="tbtn" data-watch-code={i.code} aria-pressed={saved.has(i.code)} disabled={watch.blocked||(!saved.has(i.code) && (!watchable(i)||watch.list.length >= MAX_WATCH))} onClick={() => saved.has(i.code) ? watch.remove(i.code) : watch.add(i, at)}>{saved.has(i.code) ? "Disimpan" : "Pantau"}</button>
          </div>
        </div>)}
      </div>}
      <div className="bar"><h2 className="h2">Perbandingan ({compare.length}/{MAX_COMPARE})</h2>{compare.length > 0 && <button type="button" className="tbtn" onClick={() => setCompare([])}>Kosongkan</button>}</div>
      {chosen.length === 0 ? <p className="planner-muted">Cari paket di atas untuk mulai membandingkan.</p> :
        <div className="comparison-scroll" tabIndex={0} role="region" aria-label="Tabel perbandingan paket">
          <table className="comparison-table">
            <thead><tr><th scope="col">Metrik</th>{chosen.map(({ code, item }) => <th scope="col" key={code} data-compared={code}>{item?.name ?? code}<br/><button type="button" className="tbtn sm" aria-label={`Hapus ${code} dari perbandingan`} onClick={() => toggle(code)}>Hapus</button></th>)}</tr></thead>
            <tbody>{([
              ["Operator", (i: IbpItem) => i.operator],
              ["Status", (i: IbpItem) => i.available ? "Tersedia" : "Tidak tersedia"],
              ["Harga", (i: IbpItem) => money(comparisonMetrics(i).price)],
              ["Kuota", (i: IbpItem) => gb(comparisonMetrics(i).volume)],
              ["Masa aktif", (i: IbpItem) => { const n = comparisonMetrics(i).validity; return n === null ? "—" : `${n} hari`; }],
              ["Rp / GB", (i: IbpItem) => money(comparisonMetrics(i).perGb)],
              ["Rp / hari", (i: IbpItem) => money(comparisonMetrics(i).perDay)],
              ["Rp / GB / hari", (i: IbpItem) => money(comparisonMetrics(i).perGbDay)],
            ] as [string, (i: IbpItem) => string][]).map(([label, render]) => <tr key={label}><th scope="row">{label}</th>{chosen.map(({code,item}) => <td key={code}>{item ? render(item) : "Tidak di katalog"}</td>)}</tr>)}
            <tr><th scope="row">Pesan</th>{chosen.map(({code,item}) => <td key={code}>{item ? <BuyButton item={item} small/> : "—"}</td>)}</tr></tbody>
          </table>
        </div>}
      <p className="planner-muted">Metrik dihitung dari kuota dan masa aktif terstruktur; tanda — berarti tidak diketahui atau tidak dapat dihitung. Kuota khusus, FUP dan pembatasan operator mungkin berlaku.</p>
      <div className="bar"><h2 className="h2">Watchlist ({watch.list.length}/{MAX_WATCH})</h2>{watch.list.length > 0 && <button type="button" className="tbtn" disabled={watch.blocked} onClick={watch.clear}>Hapus semua</button>}</div>
      <p className="planner-muted">Disimpan hanya di perangkat ini sampai dihapus. Harga awal, terakhir dan maksimal 24 perubahan harga/status berasal dari snapshot katalog yang diterima aplikasi. Riwayat bukan pemantauan kontinu atau harga pasar historis lengkap. Tidak ada pemantauan saat aplikasi ditutup atau notifikasi latar belakang.</p>
      {watch.status==="session" && <p role="status" className="planner-muted">Penyimpanan lokal tidak tersedia; watchlist hanya bertahan selama sesi ini.</p>}
      {watch.list.length === 0 ? <p className="planner-muted">Belum ada paket dipantau.</p> : <div className="planner-results">
        {watch.list.map(w => {
          const item = index.get(w.code);
          const stats=historyStats(w);
          const statusLabel={priced:"Harga teramati",missing:"Tidak di katalog",unpriced:"Harga tidak dapat dipantau",identity:"Identitas paket berubah",unknown:"Status lama tidak diketahui"};
          return <article className="planner-result" key={w.code} data-watched={w.code}>
            <h3>{w.name}</h3><p className="planner-muted">{w.operator} · {w.code}</p>
            <dl className="planner-metrics">
              <div><dt>Harga awal</dt><dd>{rupiah(w.first.price)}</dd></div>
              <div><dt>Pengamatan terakhir</dt><dd>{w.last ? rupiah(w.last.price) : statusLabel[stats.latest]}</dd></div>
              <div><dt>Perubahan sejak awal</dt><dd data-watch-delta={w.last ? w.last.price - w.first.price : undefined}>{w.last ? signed(w.last.price - w.first.price) : "—"}</dd></div>
              <div><dt>Stok awal → terakhir</dt><dd>{w.first.available ? "Tersedia" : "Tidak tersedia"} → {w.last ? (w.last.available ? "Tersedia" : "Tidak tersedia") : statusLabel[stats.latest]}</dd></div>
            </dl>
            <details className="watch-history"><summary>Riwayat perubahan ({stats.points.length}/{MAX_HISTORY})</summary>
              <dl className="planner-metrics"><div><dt>Minimum teramati (tersimpan)</dt><dd data-history-min={stats.min}>{rupiah(stats.min)}</dd></div><div><dt>Maksimum teramati (tersimpan)</dt><dd data-history-max={stats.max}>{rupiah(stats.max)}</dd></div></dl>
              <PriceVisual watch={w}/>
              <div className="personal-readings">{[...stats.points].reverse().map(p=><p key={p.at} data-price-event={p.status}>{formatDateTime(p.at)} · {p.status==="priced"?rupiah(p.price)+" · "+(p.available?"Tersedia":"Tidak tersedia"):statusLabel[p.status]}</p>)}</div>
              <p className="planner-muted">Hanya perubahan teramati yang disimpan. Rentang minimum/maksimum berdasarkan titik tersimpan dan harga awal/terakhir, bukan harga sepanjang waktu. Paket yang berubah identitas tidak dianggap sama.</p>
            </details>
            <p className="planner-muted">Awal: {formatDateTime(w.first.at)} · Diperiksa: {formatDateTime(w.checkedAt)}</p>
            <div className="tool-actions">
              <button type="button" className="tbtn" disabled={!compare.includes(w.code) && compare.length >= MAX_COMPARE} onClick={() => toggle(w.code)}>{compare.includes(w.code) ? "Dipilih" : "Bandingkan"}</button>
              <button type="button" className="tbtn" aria-label={`Hapus ${w.code} dari watchlist`} disabled={watch.blocked} onClick={() => watch.remove(w.code)}>Hapus</button>
              {item && stats.latest!=="identity" && <BuyButton item={item} small/>}
            </div>
          </article>;
        })}
      </div>}
    </div>
  );
}
