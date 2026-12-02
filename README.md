# Bli.ic by Babelii

**Internet Package & Catalogue Intelligence — public reference client for Babelii.**

Bli.ic helps consumers compare internet packages and demonstrates how developers can build useful products with Babelii's standardized public catalogue. It is also a discovery point for businesses interested in discussing server-to-server (H2H) cooperation.

[Try Bli.ic](https://bliic.diofis.net/) · [Developer & partner guide](docs/partners/README.md) · [Public catalogue integration](docs/integration/quickstart.md) · [Contact Babelii](https://babelii.diofis.net/contact)

- **Consumers:** compare packages, estimate nominal internet costs, and manage manual personal records (availability depends on the released version).
- **Developers:** inspect a reference implementation, explore the read-only public catalogue, and learn responsible caching and validation.
- **Businesses:** evaluate the catalogue and discuss integration needs. Public prices are not wholesale quotations. H2H transactional access is separately qualified and approved; no credentials, automatic signup or public transactional sandbox are provided here.

**Bahasa Indonesia:** Bli.ic adalah aplikasi pembanding paket internet sekaligus demonstrasi pemanfaatan katalog publik Babelii. Calon mitra dapat mempelajari struktur data dan membahas integrasi H2H melalui kontak Babelii.

The Phase III Developer Center (#mitra) is a development candidate, not a claim that the live website has been upgraded. Public source visibility is not an open-source license; reuse permissions are not granted by this README. A license decision is pending.

Web app: Vite + React + TypeScript, Android wrapper: Capacitor.

## Web

```bash
npm ci
npm run dev        # pengembangan
npm run build      # hasil di dist/
npm test
npm run verify:dist # setelah build; cek aset lokal dan manifest
```

Dideploy otomatis ke GitHub Pages oleh `.github/workflows/pages.yml` (domain: https://bliic.diofis.net).

## Tautan langsung ke tab

Tab aktif mengikuti bagian `#` pada URL, jadi bisa dibagikan sebagai tautan:

| Tautan | Membuka |
|---|---|
| `https://bliic.diofis.net/` | Bantu Pilih (bawaan) |
| `https://bliic.diofis.net/#katalog` | Katalog |
| `https://bliic.diofis.net/#rekomendasi` | Rekomendasi |
| `https://bliic.diofis.net/#bantu` | Bantu Pilih |
| `https://bliic.diofis.net/#operator` | Operator (pemilih operator) |
| `#saya` | Internet Saya (Phase II candidate) |
| `#mitra` | Developer Center (Phase III candidate) |

Nilai yang tidak dikenal jatuh ke Bantu Pilih. Aplikasi yang dipasang di layar HP (PWA) juga punya pintasan tekan-lama ke tab konsumen yang tersedia pada versi terpasang.

## Android (APK)

Di GitHub: tab **Actions** → **Build Android APK** → **Run workflow**, lalu unduh artifact `bliic-debug-apk` (berisi `app-debug.apk`).
APK debug bisa dipasang langsung di HP (izinkan "install dari sumber tidak dikenal").

Lokal (butuh JDK 21 dan Android SDK):

```bash
npm run android:apk      # hasil: android/app/build/outputs/apk/debug/app-debug.apk
npm run android:open     # buka di Android Studio
```

Di aplikasi Android, tombol **Beli** membuka halaman pesan Babelii di dalam aplikasi (Chrome Custom Tabs).
Untuk Google Play diperlukan build release yang ditandatangani (AAB); itu belum disiapkan. Debug APK bukan release produksi.

## Engineering safety

PR menjalankan unit test, web build, verifikasi aset, kompilasi debug APK dan instrumentation APK, serta npm audit. Kompilasi APK bukan bukti tes berjalan di perangkat. Smoke API produksi hanya dijalankan secara eksplisit; tidak dijalankan oleh CI PR. PWA memiliki manifest, pintasan, dan app-shell service worker pada build web produksi. Setelah instalasi cache shell dan katalog berhasil, aplikasi dapat dibuka kembali tanpa jaringan selama katalog belum melewati batas usia. Native APK tidak mendaftarkan worker. Worker tidak menyimpan API atau checkout; versi baru menunggu tab lama ditutup.

Branch produksi saat ini `claude/wonderful-ptolemy-e4t37p`; merge ke sana memicu deployment. Lihat [engineering backlog](docs/engineering/pre-feature-hardening.md).

Browser smoke (set `CHROME_BIN` if Chrome is not on PATH): `npm run build && npm run test:browser`. Uses an isolated synthetic catalogue and does not contact the production API.

For controlled release acceptance, see [release runbook](docs/engineering/release-runbook.md). `npm run acceptance:api` performs at most two read-only GET requests, without writing fixtures or placing orders.

## Product development
See [product roadmap](docs/product/roadmap.md). In Rekomendasi, the optional cost simulator estimates whole repeat-purchase cost from daily GB and a 7/30/90-day horizon using the existing catalogue; operator restrictions and actual prices can differ.

In Katalog, **Bandingkan & pantau paket** compares up to three packages and saves up to twenty local watchlist entries. Observations use existing complete catalogue snapshots; no background notifications or extra network requests.

Recommendation ranking offers four explicit economic objectives, a reconciled explanation of excluded packages, and user-selected baseline comparison. Nominal catalogue quota is not verified unrestricted quota; see [P5 contract proposal](docs/product/quota-contract-proposal.md).

The optional quota sensitivity tool compares nominal cost with an explicitly selected hypothetical usable-quota percentage. It is not actual quota evidence, does not alter rankings, and needs no new API requests. Draft observation parsing remains disconnected from live data until producer contract review.

Package comparison is shared across tabs in the current session, with direct Bandingkan/Pantau controls on visible packages. Cost planner can transfer a package and usage period to quota sensitivity; the usable share remains an explicit assumption.

Profil penggunaan disimpan hanya saat pengguna memilih Simpan, dapat dihapus, dan mengisi simulator biaya melalui tindakan eksplisit. Dashboard menggunakan asumsi nominal dan tidak membaca penggunaan data perangkat. Build memverifikasi shell dan batas gzip total JS/CSS.

Offline or data older than five minutes disables checkout until appropriate refresh; valid cached data remain available for analysis. Malformed cache snapshots are rejected entirely. Profile/watchlist can be deleted even when the catalogue is unavailable. Web shell installation uses per-asset integrity checks; production rollout requires upgrade/rollback validation.

A pending shell update displays a notice and waits for existing tabs to close. Emergency pre-worker rollback uses the scoped retirement template described in the release runbook; it is not part of a normal build. Preview APK is debug-only.

Phase II (isolated development): Internet Saya provides local manual purchase/active package records, monthly expenses, dated remaining quota, bounded forecast, and confirmed closing economics. It works without usable catalogue, does not read device data, and never infers successful Babelii purchase. No server sync. First inactive date is exclusive; manual remaining readings do not prove unrestricted quota.

Advanced economics includes Pareto tradeoffs and sampled single-package repeat-cost comparisons, not exact break-even or mixed-package optimization. Internet Saya adds weighted historical cost with coverage and explicit JSON backup/restore. Backup text is unencrypted and stays local; detected cross-tab changes require reload before edits (not atomic synchronization).

Internet Saya supports up to eight local profiles and aggregate monthly expenses, with explicit v1→v2 migration when adding a profile. Back up before downgrading; older Phase II builds do not understand v2. Watchlist records up to 24 observed price/status changes per product, not continuous market history.

Visual analytics adds recorded price markers (not interpolated prices), six-month local expense summaries and evidence-bounded personal insights. Missing observations are not zero spend, current month is not compared to a completed month, and attention is in-app only.

Decision Center connects personal and household records with an explicitly chosen renewal simulation. It transfers input to the existing cost planner without changing saved recommendation preferences, combining quota, or scheduling purchases. Observed consumption and remaining current-month budget are optional explicit inputs.

Phase II consolidation adds status filtering and bounded raw recovery for unsupported personal ledger data. Security-probe is a maintainer-only CI experiment, not an approved dependency change or release. Normal audit remains enforced.

Pareto filtering uses an exact sorted prefix-minimum scan; equal objective vectors retain distinct identities. Personal dashboard memoizes derived scoped data. Dependency probe must include tracked fixtures and complete candidate acceptance before promotion.

Phase III: see [partner roadmap](docs/partners/roadmap.md). The Developer Center uses the existing IBP snapshot; its request builder never makes an automatic network request. Statistics cover visible fixed-price rows, not the entire platform or supplier inventory.
