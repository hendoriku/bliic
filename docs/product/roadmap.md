# Bli.ic product roadmap

Positioning: Internet Decision Intelligence — compare, plan and understand the economic value of internet packages. Web and Capacitor share one UI and domain engine. Avoid extra dependencies, account requirements and unnecessary network requests.

## P1 — Internet cost planner (initial implementation)
- Within Rekomendasi, expandable and not a new tab. 7/30/90-day horizon, daily GB, optional total budget and operator.
- Rank available fixed-price packages with structured positive quota and validity >=1 day by whole repeat-purchase cost, then fewer purchases, unused GB and stable product code.
- Constant usage, no rollover, same package repeated on expiry or exhaustion; this is a scenario estimate, not a guarantee of repeat-purchase eligibility, unrestricted quota, FUP or future price. Unknown/unlimited pure quota excluded.
- Reuse the existing catalogue and validated checkout; no backend writes/new API calls, no personal data. Unit and browser regression tests, CI evidence required.
- Preserve RC2 hardening baseline and release authorization separately.

## P2/P3 — Package comparison and local watchlist (implemented, CI pending)
- Catalogue expandable tools; bounded search (8), compare up to 3 packages using structured price/quota/validity and computed unit economics. Unknown metrics stay unknown, missing items do not become out-of-stock.
- Explicit user save/remove, up to 20 records; local storage only, no account or personal identifier, no server writes, retained until removed. Baseline and latest observed snapshot; no fabricated history, no background notification. Storage failure falls back to current session.
- Update watchlist from newer complete validated snapshots already received by App, even outside Catalogue; ignore older cached snapshots. Existing checkout safety reused.
- P1 run 46742832794: 125 unit tests, production build and two planner browser checks passed; browser script failed on duplicate top-level CDP const declaration. Scope input events to fix; batch P2/P3 with P1 fix.

## P4 — Recommendation intelligence (verified)
- Commit 5371dca, CI 46745315502: 138 unit tests, 35 browser checks, web and Android builds, security threshold passed; main JS 106.25 kB gzip.
- P1–P3 verified at 5b9ae6e, CI 46743653274: 131 unit tests, 31 browser checks, web/Android builds and high/critical audit passed; 104.48 kB gzip main JS.
- Explicit ranking objective: purchase price, price/GB, price/day or price/GB/day. Compute from structured fields rather than rounded producer rates; deterministic ties.
- Reconciled, exclusive first-failure exclusions; no automatic relaxation. User-selected baseline from displayed results and eligible lowest-price candidate; separate purchase-price, quota, validity and metric differences. Never imply guaranteed cash savings.
- P5 contract audit completed, see [proposal](quota-contract-proposal.md). Nominal, observed and unrestricted volume are different concepts; producer review required. No backend changes.

## P5 — Quota sensitivity and evidence foundation (client implementation, CI pending)
- Optional scenario in Rekomendasi: select a matching package, explicitly select hypothetical usable share (25/50/75/100%), daily usage and 7/30/90-day horizon. Compare repeat-purchase cost against 100% nominal assumption. No implicit scenario, no mutation of catalogue/rankings, no new storage/network or checkout change.
- Draft observation validator is test-only and not imported into live catalogue normalization. Strict numeric/source/UTC timestamps, 30-day freshness (proposed from producer's existing correction policy), absent/invalid/future/stale distinguished. Observation never implies unrestricted quota. Unknown proposed fields cannot change production recommendations.
- Rechecked Laravel main c3637a91026d9832bf4a1d8b3ffa1e737d56a2ed: CardPresenter/OpenAPI/DynamicCatalogueService still expose nominal volume and validity, not observation or restrictions. Await reviewed producer contract before integration.
- 9 unit tests and 4 browser checks added. No backend writes, production calls or deployment.

## Proposed next features (not yet implemented)
- Reviewed P5 producer integration: structured observation, verified quota breakdown/FUP/hotspot and renewal semantics. Only activate ranking once evidence is authoritative.
- P6 multi-package planning: first define allowed renewal/stacking/operator constraints; no claim of optimal actual purchase without producer evidence.

## Quality gate
Maintain fast startup and virtualized catalogue, no new API requests for local tools, accessible keyboard/mobile layout, reusable pure domain functions. Batch code changes before CI; no production deployment without explicit approval. 

## Product Experience — integrated preview (CI pending)
- P5 client tools verified at ec0728d, CI 46746133516: 147 unit tests, 39 browser checks, 107.20 kB main JS gzip. P5 producer integration still gated by approved schema.
- Shared session comparison and existing local watchlist from visible catalogue/recommendation/wizard cards, list and table; compare selection survives tab navigation. Direct navigation opens the tools panel. Planner passes package, consumption and horizon to sensitivity tool but never assumes usable share.
- Virtualizer remeasures document offset after expandable panels resize; browser checks cover cross-tab selection and handoff. No new dependency or request.
- Preview artifact label is separate from live release acceptance; no live API traffic in preview CI. Debug artifact only, not production release. CI diff classification fails closed if git diff fails.

## Personal profile, dashboard and offline shell (CI pending)
- Integrated preview 88a9d29, CI 46746990526 SUCCESS, 147 unit tests, 46 browser checks, main JS 107.82 kB gzip. Preview artifact 15540776130 verified ZIP/inner APK integrity; SHA-256 ZIP fd2418c9eb33e897203050563cbc0a7ad02d840fe8daf03046158b7e237f1b87. No live API call. Label removed.
- Explicit local usage profile (daily GB, period, budget, operator); save/delete, session fallback, no device telemetry; dashboard compares projected minimum and budget shortfall without relaxing operator. Apply profile to planner explicitly.
- Generate content-addressed app-shell service worker; exact same-origin allowlist, no API/checkout caching, no native registration, no skipWaiting. Old clients close before activation; offline catalogue remains governed by IndexedDB 3-day max age. No first-ever offline guarantee.
- Verify generated shell and total compressed JS/CSS budgets (135 KiB/8 KiB). Chosen headroom from current baseline. 7 unit and 9 browser checks, including server-unreachable reload. Device/manual service-worker upgrade testing remains open. P5 producer integration and P6 remain gated.

## Product maturity batch (CI pending)
- 9092b8b / run 46748137373: 154 unit tests, TypeScript, build, 11 shell assets and gzip budgets passed. Chrome startup timeout before any browser checks; Android skipped. No functional browser pass claimed.
- Raise bounded Chrome startup timeout to 30s and capture bounded stderr on failure. Verify fresh document after reload.
- Offline/stale checkout blocked while valid cached data remain analyzable; 5-minute freshness threshold is an explicit conservative consumer policy, not a price guarantee. Refresh/reconnect restores only eligible links.
- Reject entire malformed or duplicate cached snapshot; no silent partial data. No cache schema migration needed. Local profile/watchlist deletion available even when catalogue is missing.
- Build hashes each shell asset and worker installation uses request integrity; avoid mixed deploy versions. Cache access failure falls back to network. Add offline/expired cache and reconnect browser checks. 3 unit + 6 browser checks. No new dependency/API request.

## Release candidate consolidation (CI pending)
- 4a93287 verified by 46748809714: 157 unit, 61 browser checks, web/Android compilation and security gate passed. Total gzip JS 109328 bytes, CSS 4865 bytes. Offline cold reload, stale/expired checkout and local deletion verified.
- Add waiting-version notice (no forced refresh), 320px layout checks across four tabs, narrow-screen action row, bounded service-worker upgrade with intentionally mismatched integrity and valid replacement; prior shell remains available until clients close.
- Add emergency retirement worker as source only (not automatically built/deployed); isolated browser rollback fixture checks unregister, scoped cache deletion, preservation of actual profile/watchlist/catalogue and unrelated cache.
- Request short-lived debug preview artifact in this same CI, not a separate workflow. No live API call, backend changes or deployment. Device/manual accessibility and real production-like upgrade remain open.

## Phase II — Personal Internet Intelligence (isolated development)
- Base: verified product candidate 4a84998, CI 46750066955 (157 unit/82 browser). Combined release PR #5 remains frozen; CI 46752178444 found new high tar tooling advisory despite successful functional and Android checks. Resolve separately; never bypass audit.
- P7: Internet Saya fifth tab, standalone even without valid catalogue. Explicit manual purchase record (price paid, purchase/activation dates, first inactive date, optional confirmed initial quota). Active/expired/closed statuses, monthly cash expenditure, optional 30-day profile budget comparison (calendar month not identical), confirmed deletion, local versioned bounded ledger. No device telemetry, phone number, transaction or backend claim.
- P8: monotonic dated remaining-quota readings; minimum two distinct days, positive consumption, latest reading <=7 days; constant-rate projection bounded by validity. No sum across overlapping packages; no automatic renewal or reminders. Manual close may leave final quota unknown.
- P9 first economics: confirmed initial and final quota required for measured-consumption cost, zero use -> no unit rate, waste at expiry only when confirmed at expiry (early closure distinct). Further Pareto/break-even analysis deferred. No claim of real operator metering.
- 12 new unit tests, 8 browser checks plus fifth-tab 320px check. Same API and dependencies; no production change. Local single-device ledger, no cross-tab sync/backup yet; storage errors visible; corrupted raw data not overwritten until explicit deletion. CI pending.

## Phase II — Advanced economics and local resilience (CI pending)
- 7da0b5a / 46764421575: 169 unit and 91 browser checks, Android and web compilation passed; total JS gzip 113387 bytes, CSS 5173. Audit still fails high tar advisory. Official fixed version 8.0.0, installed @capacitor/cli 8.6.3 requests tar ^7.5.3; do not force major override or fabricate lockfile. Separate compatibility/registry-generated lockfile work required; release remains blocked.
- P9.2 Pareto frontier over total hypothetical cost, purchase count, nominal unused quota. Retain equal vectors; all hard criteria enforced; existing planner only. Bounded display and pair chooser. Discrete break-even usage samples at 0.1–100 GB/day plus selected daily need; show sampled switches rather than exact crossover, no mixed purchases.
- Historical weighted cost and utilization by purchase month, explicit evidence coverage; only confirmed initial/final pairs, no imputed consumption or waste. Finite rate guards.
- Opt-in text JSON backup/restore, validation and replacement confirmation, no upload or encryption; schema v1 unchanged. Storage event and pre-write comparison prevent detected stale writes, explicit reload; not atomic cross-tab coordination. No guarantee against simultaneous race, no server sync.
- 12 unit tests + 10 browser checks expected, no new dependency or API call. Existing candidate remains untouched.

## Phase II — Multi-profile and observed market history (CI pending)
- 1545ae4 / 46815790560: unit/build/dist passed, historical cost/backup/restore/conflict browser checks passed; browser failed clicking advanced economics immediately after tab change. Separate navigation and mounted-panel wait before click. Android skipped; tar high audit failure remains.
- P10: up to 8 local profiles (Pribadi plus 7 additional) and 100 aggregate purchases; independent monthly budgets, profile filters, all-profile cash expense view; no aggregate budget unless every budget known; default Pribadi uses existing 30-day profile budget reference. Explicit v1→v2 migration on first additional profile save, v1 records remain implicit Pribadi; v2 validation rejects orphan/duplicate profile references, preserve metadata on writes, backups include profiles. Old Phase II builds reject v2 as unsupported: export before reverting, never clear unknown records. No phone numbers, sync or transaction inference. Profile delete only empty, explicit confirm.
- P11: watchlist keeps up to 24 observed price/status changes per product, original baseline preserved; legacy first/last only, explicit unknown gaps, missing/unpriced/identity states separate, no repeated identical points, no continuous or server history claim. Min/max of retained observations, not all-time market price. No additional API calls. Watchlist schema remains backward-readable, but older clients can discard new history on write; export/retain before downgrade.
- 9 added unit cases and 7 browser checks including navigation readiness. One batch; no new dependencies. Security blocker #7 separate.

## Phase II — Visual analytics and personal insights (CI pending)
- 13886bf / 46816703112: 190 unit and 108 browser checks, web distribution and Android compilation passed; total JS gzip 118376 bytes, CSS 5305. High tar audit still fails; release blocked separately.
- P11.2 observed price scatter timeline, proportional timestamps, unavailable price markers, distinct no-price gaps, preserved baseline, percentage change, no connecting lines or fabricated observations. At least two observed price points; no price prediction. Existing list remains accessible.
- P11.3 personal insights: up to 6 calendar months of recorded spend for selected profile(s), missing records distinguished, completed-month comparison only when both months have records and previous spend positive, current month not compared with full prior month; budget gap, confirmed expiry remainder coverage, repeated high unused quota (>=20% in >=2 confirmed expired packages), near-expiry/estimated depletion attention <=3 days. Explicit heuristic thresholds; no background notifications, no automatic recommendations/transactions. Active attention not restricted to purchase month. No server calls, dependency changes or schema migration. Nine unit and three browser checks planned.

## Phase II — Unified personal decision intelligence (CI pending)
- b6f1c1b / 46817366012: 199 unit /111 browser checks, web and Android compile passed, JS gzip 120615 bytes / CSS 5423. Audit high tar remains #7.
- P11.4–P11.7: Decision Center connects scoped active-package attention, household expense/coverage table and explicit renewal simulation. Single-profile source only, no inferred activation/stacking/aggregate quota. Observed daily rate requires fresh forecast and planner bounds; manual input starts blank. Optional current-month remaining budget applied only on explicit action, no assumption calendar matches simulation horizon. Source stale/removed blocks handoff. Exact parameters transferred to existing cost planner without changing saved usage profile; catalogue usability gate, offline planning retained. Six unit + seven browser checks. No new schema/dependencies/network calls. No auto purchase/reminder, no backend edits.

## Phase II consolidation and dependency lab (CI pending)
- 37e18af / 46818046515: 205 unit /118 browser checks, web/Android build passed; all-chunk gzip 122506 JS bytes /5452 CSS bytes. Audit high tar still blocks.
- Consolidation: filter personal entries by status without modifying totals; disable mutation controls during conflicted/corrupt storage; explicit raw recovery for bounded unknown ledger payloads (not trusted import); no silent replacement. Recommendation comparison clears identical baseline and requires fresh selection when explicit candidate is no longer eligible.
- CI always audits after successful npm install on substantive changes (previous dependency-only classifier could skip newly published advisories). Docs-only scope remains cheap. Optional same-repository security-probe label runs a scratch-only registry-generated tar 8 override, clean install, audit, fresh Android template extraction/sync and actual-project build/sync/compile. No candidate package/lock promoted, no production credentials, no APK publication, original audit remains failing until remediation. Evidence artifact only; remove label after run. Capacitor 9.0.0 still declares tar ^7.5.3 and raises Node minimum to 24; do not migrate just to evade advisory. 1 unit + 5 browser checks added.

## Phase II acceptance — observed dependency audit evidence (CI pending)
- 49ec1a3 / 46818762857: 206 unit /123 browser checks passed, web/Android compile passed, JS gzip 122844 bytes / CSS 5474. Original audit failed. Artifact 15574074702 SHA-256 verified against downloaded ZIP: tar 8.0.0 registry resolution, npm ci and CLI extract API passed, but candidate audit failed new GHSA-7c32-79xj-j3jp (tar <8.0.2). No extraction or full candidate build executed. Do not promote 8.0.0.
- Latest upstream tag v8.0.5 (2026-12-02) selected for isolated second probe, pin and verify all resolved tar versions, run candidate unit, build, distribution, browser, fresh Android extraction/sync and existing project compile. Candidate audit still required; original checkout unchanged. Evidence-only artifact. No APK until green dependency promoted.
- Watchlist storage strict whole-payload validation, no write on mount, pre-write byte comparison and cross-tab event conflict, explicit reload/reset for corrupted data. Session-only fallback retained; not atomic multi-tab transaction. Checkout validates current clock and connectivity on normal link click; unavailable not labeled out of stock. One additional unit / four browser checks. No new runtime dependency or API request.

## Phase II final acceptance and performance (CI pending)
- 654c71f / 46819943146: 207 unit and 127 browser checks passed, web/distribution/Android compilation passed, JS gzip 123412 bytes / CSS 5474. Original audit failed high. Probe artifact 15575970802 actual ZIP SHA-256 fb67dd25c1fd789174c68314e7e2e8ef53abb49dfafd68dbb70ab16ab7cbc977 matched metadata, CRC valid. tar 8.0.5 clean install, resolution/export, high audit (2 moderate glob/minimatch remain), fresh Android add and sync passed. Scratch unit tests failed solely because tracked fixtures/ibp.sample.json omitted (203 passing, one failed file, later stages skipped); no promotion yet.
- Round 3 copies fixtures, asserts presence and removes synthetic dist before build. Same exact pinned tar 8.0.5, registry-generated lock; full candidate acceptance remains required, original checkout lock unchanged. No APK until promoted dependency passes actual CI.
- Performance: exact Pareto scan replaces worst-case quadratic frontier comparison with O(n log n) compressed purchase-count prefix minima; objective ties processed in a group, stable existing planner ordering preserved. Oracle comparison across 24 deterministic catalogues and 4000 identical objective points. Memoize profile-scoped ledger and derived totals/history/list; avoid computing household rows when individual scope selected. No measured device speed claim. Derived catalogue metric overflow/underflow becomes null instead of poisoning cached snapshot. Three new unit checks; browser count unchanged.

## Phase II security promotion — RC acceptance pending
- 4a5266a / 46822601325: original baseline 210 unit /127 browser, distribution and Android compile passed. Scratch tar 8.0.5 passed all 14 probe steps including same 210/127 tests, fresh template extraction/sync and project Android compile. JS gzip 123568 bytes / CSS 5474. Candidate audit 0 high/critical, 2 moderate (glob/minimatch) remain, no threshold reduction.
- Artifact 15575139924 ZIP verified SHA-256 05987d0b454c71080c75c0c3a9595d66c4c2eadafe49212590e7958f418e428b and CRC. Promote exact npm-generated manifest/lock via matching Git blob identities 10a5181ce33369980ab52b05b7591f015efa49f1 and 762441e9a423037e21d10c3ae1dea478e9a2b12e (lock SHA-256 795d488bd4a356bb071de580e70a1f19b904fc5053a1882f2187d9b959cf1836). Scope override @capacitor/cli tar 8.0.5, removes four transitive packages; all other dependency versions unchanged. No new runtime dependencies. Moderate tooling findings tracked separately; no claim of zero vulnerabilities or device execution.
- Remove security-probe label, request product-preview only (no live API acceptance). Fresh actual checkout CI must pass before APK publication. PR #5/production unchanged; no merge/deploy. Reconcile independent Phase I security blocker only under release coordination.

## Phase III — partner acquisition
The product goal now includes public partner discovery and integration confidence. See [Phase III roadmap](../partners/roadmap.md). Initial batch P12–P17 implements positioning, documentation and a separate developer/partner centre with local snapshot metrics and request examples. P18–P22 remain gated by producer review; preserve the frozen Phase II candidate. No live request, signup, credentials, wholesale quotation, telemetry or production action.
