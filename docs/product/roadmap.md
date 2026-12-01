# Bli.ic product roadmap

Positioning: Internet Decision Intelligence — compare, plan and understand the economic value of internet packages. Web and Capacitor share one UI and domain engine. Avoid extra dependencies, account requirements and unnecessary network requests.

## P1 — Internet cost planner (initial implementation)
- Within Rekomendasi, expandable and not a new tab. 7/30/90-day horizon, daily GB, optional total budget and operator.
- Rank available fixed-price packages with structured positive quota and validity >=1 day by whole repeat-purchase cost, then fewer purchases, unused GB and stable product code.
- Constant usage, no rollover, same package repeated on expiry or exhaustion; this is a scenario estimate, not a guarantee of repeat-purchase eligibility, unrestricted quota, FUP or future price. Unknown/unlimited pure quota excluded.
- Reuse the existing catalogue and validated checkout; no backend writes/new API calls, no personal data. Unit and browser regression tests, CI evidence required.
- Preserve RC2 hardening baseline and release authorization separately.

## Proposed next features (not yet implemented)
1. Side-by-side shortlist (2–3 packages): total price, duration, quota, per-GB and per-day economics, caveats; client-only.
2. Local watchlist and observed price/stock changes: snapshot timestamps, no fabricated historical data or notifications while closed; retention/consent before adding storage.
3. Smarter recommendation transparency: explain exclusions, trade-offs and relative savings against a user-selected baseline; never claim savings against arbitrary market averages.
4. Structured effective quota/FUP/hotspot support: coordinate additive public API fields with Babelii producer, evidence and explicit unknown handling before ranking by restrictions.
5. Multi-package purchase planning: only after renewal/stacking rules are known; avoid optimizing fictional combinations.

## Quality gate
Maintain fast startup and virtualized catalogue, no new API requests for local tools, accessible keyboard/mobile layout, reusable pure domain functions. Batch code changes before CI; no production deployment without explicit approval. 
