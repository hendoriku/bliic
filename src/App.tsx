import { Calculator, Library, RadioTower, RefreshCw, TriangleAlert, WandSparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ApiClient, ApiError } from "./api/client.ts";
import { checkoutBlockReason, isFresh, isUsableAge, pollDelay, readCache, STALE_WARN_MS, writeCache } from "./api/cache.ts";
import { describeDiff, diffCatalogue } from "./api/diff.ts";
import { formatAge, formatDateTime } from "./format.ts";
import { fetchIbpConditional, type IbpItem } from "./api/ibp.ts";
import { ItemsView } from "./components/ItemsView.tsx";
import { CheckoutContext } from "./components/CheckoutContext.ts";
import { ShellUpdateNotice } from "./components/ShellUpdateNotice.tsx";
import { PersonalDashboard } from "./personal/PersonalDashboard.tsx";
import { useLedger } from "./personal/useLedger.ts";
import { localDay } from "./personal/model.ts";
import { ViewToggle } from "./components/ViewToggle.tsx";
import { usePersistentState } from "./hooks.ts";
import { nextTab, parseTab, tabHash, type Tab } from "./tabs.ts";
import { VIEWS, VIEW_STORAGE_KEY, type View } from "./view.ts";
import { analyzeRecommendations, OBJECTIVES, OBJECTIVE_LABEL, type Objective, type Need } from "./recommend.ts";
import { RecommendationEvidence } from "./RecommendationEvidence.tsx";
import { QuotaScenario } from "./quota/QuotaScenario.tsx";
import { CostPlanner } from "./planner/CostPlanner.tsx";
import { AdvancedEconomics } from "./economics/AdvancedEconomics.tsx";
import { ProfileDashboard } from "./profile/ProfileDashboard.tsx";
import { useProfile } from "./profile/useProfile.ts";
import type { UsageProfile } from "./profile/model.ts";
import { PackageTools } from "./shortlist/PackageTools.tsx";
import { SelectionContext } from "./shortlist/PackageActions.tsx";
import { useWatchlist } from "./shortlist/useWatchlist.ts";
import { Explorer } from "./explorer/Explorer.tsx";
import { OperatorAdvisor } from "./OperatorAdvisor.tsx";
import { Wizard } from "./Wizard.tsx";
import { PartnerCenter } from "./partners/PartnerCenter.tsx";

const client = new ApiClient({
  baseUrl: import.meta.env.VITE_API_BASE_URL ?? "https://babelii.diofis.net/public-api/v1",
  // Respons katalog besar dan kadang lambat (server bisa "bangun" 3-10 detik), jadi waktu tunggu dan percobaan ulang dilonggarkan.
  timeoutMs: 20_000,
  retries: 2,
});

/** Alasan kegagalan dalam bahasa yang bisa dipahami pengguna. */
export function describeError(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.kind) {
      case "rate-limit":
        return "Server sedang membatasi permintaan, coba lagi sebentar lagi";
      case "timeout":
        return "Server lambat merespons";
      case "network":
        return navigator.onLine === false ? "Tidak ada koneksi internet" : "Tidak bisa menjangkau server";
      case "server":
        return `Server sedang bermasalah (HTTP ${err.status ?? "5xx"})`;
      default:
        return `Respons tidak terduga${err.status ? ` (HTTP ${err.status})` : ""}`;
    }
  }
  return "Terjadi kesalahan tak terduga";
}

type Load =
  | { kind: "loading" }
  | { kind: "ok"; items: IbpItem[]; at: number; refreshing: boolean; notice?: string }
  | { kind: "error"; message: string };

export function App() {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [online,setOnline]=useState(()=>navigator.onLine!==false);
  const watch = useWatchlist(load.kind === "ok" ? load.items : null, load.kind === "ok" ? load.at : null);
  const [compare,setCompare]=useState<string[]>([]);
  const profile=useProfile();
  const ledger=useLedger();
  const [confirmWatchReset,setConfirmWatchReset]=useState(false);
  const [pendingPlan,setPendingPlan]=useState<UsageProfile|null>(null);
  const [toolsOpen,setToolsOpen]=useState(false);
  // Tab mengikuti hash URL (#katalog, #rekomendasi, #bantu) sehingga bisa dibagikan sebagai tautan langsung.
  // Detik berjalan agar usia data ("5 menit lalu") ikut diperbarui tanpa perlu interaksi.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const [tab, setTabState] = useState<Tab>(() => parseTab(window.location.hash));
  useEffect(() => {
    const onHash = () => setTabState(parseTab(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  // Operator yang dipilih dari tab Operator ("Lihat semua paket ..."), dipakai sebagai filter awal Katalog.
  const [catalogOperator, setCatalogOperator] = useState("");
  useEffect(() => {
    if (tab !== "katalog") setCatalogOperator("");
  }, [tab]);
  const seeCatalog = (operator: string) => {
    setCatalogOperator(operator);
    setTab("katalog");
  };
  const setTab = (t: Tab) => {
    setTabState(t);
    // replaceState: berpindah tab tidak menambah riwayat (tombol Back tidak berputar antar tab).
    window.history.replaceState(null, "", tabHash(t));
  };
  // Pilihan tampilan dipakai bersama oleh semua tab dan diingat antar kunjungan.
  const [view, setView] = usePersistentState<View>(VIEW_STORAGE_KEY, "tabel", VIEWS);

  const loadRef = useRef(load);
  loadRef.current = load;
  const inFlight = useRef(false);
  const retryNotBefore = useRef(0);
  const memoryCache = useRef<Awaited<ReturnType<typeof readCache>>>(null);
  const failures = useRef(0); // gagal berturut-turut: dipakai untuk memperlambat polling agar tidak membebani server

  // Pemberitahuan singkat saat katalog berubah ("27 paket dihapus, 59 harga berubah").
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 9000);
    return () => window.clearTimeout(id);
  }, [toast]);

  /**
   * Stale-while-revalidate. Tampilkan cache lebih dulu (dibaca asinkron dari IndexedDB), lalu periksa server dengan
   * permintaan bersyarat (ETag): data tidak berubah -> 304 tanpa isi. Mode `silent` (polling) tidak menyentuh
   * indikator "Menyegarkan…" dan tidak pernah menggantikan data yang tampil dengan layar error.
   */
  const reload = async ({ force = false, silent = false }: { force?: boolean; silent?: boolean } = {}) => {
    setOnline(navigator.onLine!==false);
    if (inFlight.current || (navigator.onLine!==false && Date.now() < retryNotBefore.current)) return;
    inFlight.current = true;
    try {
    const remembered = memoryCache.current;
    const cached = remembered && isUsableAge(remembered.at) ? remembered : await readCache();
    memoryCache.current = cached;
    if (navigator.onLine === false) {
      setNow(Date.now());
      setLoad(cached
        ? { kind: "ok", items: cached.items, at: cached.at, refreshing: false, notice: "Tidak ada koneksi internet. Menampilkan data tersimpan." }
        : { kind: "error", message: "Tidak ada koneksi internet" });
      return;
    }
    if (!silent) {
      if (cached) {
        const fresh = isFresh(cached) && !force;
        setNow(Date.now());
        setLoad({ kind: "ok", items: cached.items, at: cached.at, refreshing: !fresh });
        if (fresh) return;
      } else {
        setLoad({ kind: "loading" });
      }
    } else if (loadRef.current.kind !== "ok") {
      return;
    }
    try {
      const res = await fetchIbpConditional(client, cached?.etag ?? null);
      const now = Date.now();
      setNow(now);
      failures.current = 0;
      retryNotBefore.current = 0;
      if (res.status === "not-modified" && cached) {
        memoryCache.current = { ...cached, at: now };
        void writeCache(memoryCache.current);
        // Data identik: pertahankan referensi `items` agar daftar tidak dirender ulang.
        setLoad({ kind: "ok", items: cached.items, at: now, refreshing: false });
      } else if (res.status === "ok") {
        const shown = loadRef.current;
        if (shown.kind === "ok") {
          const msg = describeDiff(diffCatalogue(shown.items, res.items));
          if (msg) setToast(`Katalog diperbarui: ${msg}`);
        }
        memoryCache.current = { at: now, etag: res.etag, items: res.items };
        void writeCache(memoryCache.current);
        setLoad({ kind: "ok", items: res.items, at: now, refreshing: false });
      }
    } catch (err) {
      failures.current++;
      if (err instanceof ApiError && err.retryAfterMs !== undefined) retryNotBefore.current = Date.now() + err.retryAfterMs;
      setLoad((cur) =>
        cur.kind === "ok" && isUsableAge(cur.at)
          ? { ...cur, refreshing: false, notice: `Gagal menyegarkan: ${describeError(err)}. Menampilkan data tersimpan.` }
          : { kind: "error", message: describeError(err) },
      );
    }
    } finally {
      inFlight.current = false;
    }
  };

  useEffect(() => {
    void reload();
  }, []);

  // Hampir realtime: selama tab terlihat, periksa ulang tiap menit. Bila gagal, jedanya melebar (maks. 5x) agar tidak
  // membebani server yang membatasi permintaan.
  useEffect(() => {
    let timer = 0;
    let stopped = false;
    const schedule = () => {
      if (stopped) return;
      timer = window.setTimeout(tick, pollDelay(failures.current, retryNotBefore.current));
    };
    const tick = async () => {
      const cur = loadRef.current;
      if (document.visibilityState === "visible" && navigator.onLine !== false) {
        if (cur.kind === "ok" && !cur.refreshing) await reload({ silent: true });
        else if (cur.kind === "error") await reload({ force: true });
      }
      schedule();
    };
    schedule();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, []);

  // Segera periksa saat koneksi kembali atau tab dibuka lagi bila data sudah lewat masa segarnya atau penyegaran terakhir gagal.
  // Jeda 15 detik antar percobaan.
  const lastAttempt = useRef(0);
  useEffect(() => {
    const refreshIfNeeded = () => {
      const cur = loadRef.current;
      if (navigator.onLine === false || cur.kind === "loading" || (cur.kind === "ok" && cur.refreshing)) return;
      const needs = cur.kind === "error" || (cur.kind === "ok" && (!!cur.notice || !isFresh({ at: cur.at })));
      if (!needs || Date.now() - lastAttempt.current < 15_000) return;
      lastAttempt.current = Date.now();
      void reload({ silent: cur.kind === "ok" });
    };
    const onOnline=()=>{setOnline(true);setNow(Date.now());refreshIfNeeded();};
    const onOffline=()=>{setOnline(false);setNow(Date.now());};
    const onVisible = () => {if(document.visibilityState==="visible"){setOnline(navigator.onLine!==false);setNow(Date.now());refreshIfNeeded();}};
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const usable=load.kind==="ok"&&isUsableAge(load.at,now);
  const checkoutBlock=load.kind==="ok"?checkoutBlockReason(online,load.at,now):"Segarkan harga";
  return (
    <div className="app">
      <header className="top">
        <h1>
          <img className="logo" src={`${import.meta.env.BASE_URL}favicon.png`} alt="" width={28} height={28} />
          Bli.ic <span>by Babelii</span>
        </h1>
        <p className="subtitle">Internet Package Calculator · <a href="#mitra" onClick={e=>{e.preventDefault();setTab("mitra");}}>Build with Babelii</a></p>
        <nav className="tabs" role="tablist" aria-label="Navigasi utama" onKeyDown={e => {
          const next = nextTab(tab, e.key);
          if (next === null) return;
          e.preventDefault();
          setTab(next);
          document.getElementById(`tab-${next}`)?.focus();
        }}>
          <button type="button" id="tab-katalog" role="tab" aria-controls="active-panel" tabIndex={tab === "katalog" ? 0 : -1} aria-selected={tab === "katalog"} onClick={() => setTab("katalog")}><Library size={16} aria-hidden />Katalog</button>
          <button type="button" id="tab-rekomendasi" role="tab" aria-controls="active-panel" tabIndex={tab === "rekomendasi" ? 0 : -1} aria-selected={tab === "rekomendasi"} onClick={() => setTab("rekomendasi")}><Calculator size={16} aria-hidden />Rekomendasi</button>
          <button type="button" id="tab-bantu" role="tab" aria-controls="active-panel" tabIndex={tab === "bantu" ? 0 : -1} aria-selected={tab === "bantu"} onClick={() => setTab("bantu")}><WandSparkles size={16} aria-hidden />Bantu Pilih</button>
          <button type="button" id="tab-operator" role="tab" aria-controls="active-panel" tabIndex={tab === "operator" ? 0 : -1} aria-selected={tab === "operator"} onClick={() => setTab("operator")}><RadioTower size={16} aria-hidden />Operator</button>
          <button type="button" id="tab-saya" role="tab" aria-controls="active-panel" tabIndex={tab === "saya" ? 0 : -1} aria-selected={tab === "saya"} onClick={() => setTab("saya")}>Internet Saya</button>
          <button type="button" id="tab-mitra" role="tab" aria-controls="active-panel" tabIndex={tab==="mitra"?0:-1} aria-selected={tab==="mitra"} onClick={()=>setTab("mitra")}>Mitra</button>
        </nav>
      </header>

      <main>
        <ShellUpdateNotice/>
        {watch.blocked&&<div className="catalogue-status" role="alert" data-watch-storage-blocked=""><div>{watch.status==="conflict"?"Watchlist berubah di penyimpanan. Muat ulang sebelum mengedit.":"Watchlist tidak valid; data lama tidak ditimpa."}</div><div className="tool-actions"><button type="button" className="tbtn" id="watch-storage-reload" onClick={()=>{watch.reload();setConfirmWatchReset(false);}}>Muat ulang watchlist</button>{watch.status==="corrupt"&&<><button type="button" className="tbtn" id="watch-reset-request" onClick={()=>setConfirmWatchReset(v=>!v)}>Hapus data watchlist rusak</button>{confirmWatchReset&&<button type="button" className="tbtn" id="watch-reset-confirm" onClick={()=>{if(watch.clear())setConfirmWatchReset(false);}}>Konfirmasi hapus permanen</button>}</>}</div></div>}
        <div id="active-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} tabIndex={0}>
        {tab==="mitra"?<PartnerCenter items={load.kind==="ok"&&usable?load.items:null} at={load.kind==="ok"&&usable?load.at:null} online={online} stale={!!checkoutBlock}/>:tab==="saya"?<PersonalDashboard store={ledger} today={localDay(new Date(now))} budget={profile.profile?.horizonDays===30?profile.profile.budget:null} catalogueReady={usable} onPlan={p=>{setPendingPlan(p);setTab("rekomendasi");}}/>:<>
        {load.kind === "loading" && <p className="state" role="status">Memuat paket…</p>}
        {load.kind === "error" && (
          <div className="state error" role="alert">
            <p>Gagal memuat data paket.</p>
            <small>{load.message}</small>
            <button className="tbtn" onClick={() => void reload({ force: true })}><RefreshCw size={15} aria-hidden />Coba lagi</button>
          </div>
        )}
        {load.kind === "ok" && !isUsableAge(load.at, now) && (
          <div className="state error" role="alert">
            <p>Data katalog terlalu lama. Segarkan untuk melihat harga dan ketersediaan terbaru.</p>
            <button className="tbtn" onClick={() => void reload({ force: true })}>Segarkan</button>
          </div>
        )}
        {!usable && (profile.profile||watch.list.length>0||!profile.persisted||!watch.persisted) && <details className="local-data-controls"><summary>Kelola data lokal</summary><p>Profil dan watchlist dapat dihapus tanpa katalog atau koneksi.</p><div className="tool-actions">{profile.profile&&<button type="button" className="tbtn" onClick={profile.clear}>Hapus profil</button>}{watch.list.length>0&&<button type="button" className="tbtn" disabled={watch.blocked} onClick={watch.clear}>Hapus watchlist</button>}</div>{(!profile.persisted||!watch.persisted)&&<p role="status">Penyimpanan diblokir; perubahan penyimpanan belum dapat dipastikan.</p>}</details>}
        {load.kind === "ok" && isUsableAge(load.at, now) && (
          <SelectionContext.Provider value={{compare,setCompare,watch,snapshotAt:load.at}}>
            <CheckoutContext.Provider value={{block:checkoutBlock,at:load.at}}>
            {!online && <div className="catalogue-status" role="status" data-offline-status=""><TriangleAlert size={16} aria-hidden/><span>Offline · katalog tersimpan untuk analisis. Pembelian dinonaktifkan.</span></div>}
            {online && checkoutBlock && <div className="catalogue-status" role="status"><TriangleAlert size={16} aria-hidden/><span>Harga perlu diperbarui sebelum membeli.</span></div>}
            {!load.refreshing && now - load.at > STALE_WARN_MS && (
              <div className="stale" role="status">
                <TriangleAlert size={18} aria-hidden />
                <p>
                  Data terakhir diperbarui <strong>{formatAge(now - load.at)}</strong> dan belum bisa disegarkan. Harga dan ketersediaan paket bisa sudah berbeda.
                </p>
                <button className="tbtn sm" onClick={() => void reload({ force: true })}>
                  <RefreshCw size={13} aria-hidden />
                  Segarkan sekarang
                </button>
              </div>
            )}
            {(compare.length>0 || watch.list.length>0) && tab!=="katalog" && <div className="selection-bar"><button type="button" className="tbtn" id="open-package-tools" onClick={()=>{setToolsOpen(true);setTab("katalog");}}>Lihat pilihan · {compare.length} dibandingkan · {watch.list.length} dipantau</button></div>}
            {tab === "katalog" && <><PackageTools items={load.items} at={load.at} watch={watch} compare={compare} setCompare={setCompare} open={toolsOpen} setOpen={setToolsOpen} /><Explorer items={load.items} view={view} onViewChange={setView} initialOperator={catalogOperator} /></>}
            {tab === "rekomendasi" && <Recommend items={load.items} view={view} onViewChange={setView} profile={profile} incomingPlan={pendingPlan} onPlanConsumed={()=>setPendingPlan(null)} />}
            {tab === "bantu" && <Wizard items={load.items} view={view} onViewChange={setView} />}
            {tab === "operator" && <OperatorAdvisor items={load.items} onSeeCatalog={seeCatalog} />}
            <p className="updated" title={`Terakhir diperbarui ${formatDateTime(load.at)}`}>
              {load.refreshing ? "Menyegarkan data…" : `Data diperbarui ${formatAge(now - load.at)}`}
              {load.notice && <> · <span className="warn">{load.notice}</span></>}
              {" "}
              <button className="tbtn sm" disabled={load.refreshing} onClick={() => void reload({ force: true })}>
                <RefreshCw size={13} className={load.refreshing ? "spin" : undefined} aria-hidden />
                Segarkan
              </button>
            </p>
            </CheckoutContext.Provider>
          </SelectionContext.Provider>
        )}
        </>}
        </div>
      </main>

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <RefreshCw size={14} aria-hidden />
          <span>{toast}</span>
          <button className="tbtn sm" onClick={() => setToast(null)} aria-label="Tutup pemberitahuan">Tutup</button>
        </div>
      )}

      {/* Mengikuti footer website Babelii: satu baris kecil, rata tengah, warna redup. */}
      <footer className="foot">
        <p><a href="#mitra" onClick={e=>{e.preventDefault();setTab("mitra");}}>Developer &amp; Mitra</a> · <a href="https://github.com/hendoriku/bliic" target="_blank" rel="noopener noreferrer">GitHub</a></p>
        <p>&copy; {new Date().getFullYear()} Babelii - Kiosk &amp; PPOB. All rights reserved.</p>
      </footer>
    </div>
  );
}

function uniq(items: IbpItem[], pick: (i: IbpItem) => string): string[] {
  return [...new Set(items.map(pick))].sort();
}

function Recommend({ items, view, onViewChange, profile,incomingPlan,onPlanConsumed }: { items: IbpItem[]; view: View; onViewChange: (v: View) => void; profile:ReturnType<typeof useProfile>;incomingPlan:UsageProfile|null;onPlanConsumed:()=>void }) {
  const [budget, setBudget] = useState("");
  const [minGb, setMinGb] = useState("");
  const [minDays, setMinDays] = useState("");
  const [op, setOp] = useState("");
  const [objective, setObjective] = useState<Objective>("gb-day");
  const [plannerSeed,setPlannerSeed]=useState<{profile:UsageProfile;revision:number}|null>(()=>incomingPlan?{profile:incomingPlan,revision:1}:null);
  useEffect(()=>{if(incomingPlan)onPlanConsumed();},[incomingPlan,onPlanConsumed]);
  const [scenarioSeed,setScenarioSeed]=useState<{code:string;daily:string;horizon:string;revision:number}|null>(null);

  const ops = useMemo(() => uniq(items, (i) => i.operator), [items]);

  const need: Need = {
    budget: budget ? Number(budget) : undefined,
    minGb: minGb ? Number(minGb) : undefined,
    minDays: minDays ? Number(minDays) : undefined,
    operator: op || undefined,
  };
  const analysis = useMemo(() => analyzeRecommendations(items, need, objective), [items, budget, minGb, minDays, op, objective]);
  const results = analysis.results;
  const entries = useMemo(() => results.map(r => ({ item: r.item, note: r.reason, showType: true })), [results]);

  return (
    <section>
      <ProfileDashboard items={items} state={profile} onApply={p=>setPlannerSeed(prev=>({profile:p,revision:(prev?.revision??0)+1}))}/>
      <CostPlanner items={items} seed={plannerSeed} onScenario={(code,daily,horizon)=>setScenarioSeed(prev=>({code,daily,horizon,revision:(prev?.revision??0)+1}))} />
      <AdvancedEconomics items={items}/>
      <form className="form" onSubmit={(e) => e.preventDefault()}>
        <label>Anggaran maksimum per pembelian (Rp)
          <input inputMode="numeric" type="number" min="0" placeholder="mis. 50000" value={budget} onChange={(e) => setBudget(e.target.value)} />
        </label>
        <label>Kuota minimum (GB)
          <input inputMode="decimal" type="number" min="0" placeholder="mis. 10" value={minGb} onChange={(e) => setMinGb(e.target.value)} />
        </label>
        <label>Masa aktif minimum (hari)
          <input inputMode="numeric" type="number" min="0" placeholder="mis. 30" value={minDays} onChange={(e) => setMinDays(e.target.value)} />
        </label>
        <label>Operator
          <select value={op} onChange={(e) => setOp(e.target.value)}>
            <option value="">Semua</option>
            {ops.map((o) => <option key={o}>{o}</option>)}
          </select>
        </label>
        <label>Prioritas pengurutan
          <select id="recommend-objective" value={objective} onChange={e => setObjective(e.target.value as Objective)}>
            {OBJECTIVES.map(o => <option key={o} value={o}>{OBJECTIVE_LABEL[o]}</option>)}
          </select>
        </label>
      </form>
      <p className="planner-muted" role="status">{analysis.valid ? `${analysis.matched} paket sesuai kriteria · ${results.length} ditampilkan` : "Kriteria tidak valid."}</p>
      <RecommendationEvidence analysis={analysis}/>
      <QuotaScenario items={items} recommended={analysis.cheapest && !results.some(r=>r.item.code===analysis.cheapest!.code) ? [...results.map(r=>r.item),analysis.cheapest] : results.map(r=>r.item)} seed={scenarioSeed}/>
      <div className="bar">
        <h2 className="h2">Rekomendasi untuk Anda</h2>
        <ViewToggle view={view} onChange={onViewChange} />
      </div>
      {results.length === 0 ? (
        <p className="state">Tidak ada paket yang ditampilkan. Periksa kriteria atau alasan pengecualian di atas.</p>
      ) : (
        <ItemsView entries={entries} view={view} />
      )}
    </section>
  );
}
