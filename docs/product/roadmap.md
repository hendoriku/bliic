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

## P4 — Recommendation intelligence (implemented, CI pending)
- P1–P3 verified at 5b9ae6e, CI 46743653274: 131 unit tests, 31 browser checks, web/Android builds and high/critical audit passed; 104.48 kB gzip main JS.
- Explicit ranking objective: purchase price, price/GB, price/day or price/GB/day. Compute from structured fields rather than rounded producer rates; deterministic ties.
- Reconciled, exclusive first-failure exclusions; no automatic relaxation. User-selected baseline from displayed results and eligible lowest-price candidate; separate purchase-price, quota, validity and metric differences. Never imply guaranteed cash savings.
- P5 contract audit completed, see [proposal](quota-contract-proposal.md). Nominal, observed and unrestricted volume are different concepts; producer review required. No backend changes.

## Proposed next features (not yet implemented)
4. Structured effective quota/FUP/hotspot support: coordinate additive public API fields with Babelii producer, evidence and explicit unknown handling before ranking by restrictions.
5. Multi-package purchase planning: only after renewal/stacking rules are known; avoid optimizing fictional combinations.

## Quality gate
Maintain fast startup and virtualized catalogue, no new API requests for local tools, accessible keyboard/mobile layout, reusable pure domain functions. Batch code changes before CI; no production deployment without explicit approval. 
