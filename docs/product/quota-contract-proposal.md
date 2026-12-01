# P5 — Public quota evidence contract proposal
Status: proposal only, not deployed or assumed by Bli.ic.

## Why
The current v1 public catalogue provides listed volume_gb, validity_days, and rate_per_gb_day. Those are useful for nominal economics, but do not establish nationwide unrestricted quota, actual delivered quota, repeat-purchase conditions, FUP, hotspot eligibility or speed. Treat these dimensions independently. Unknown must remain unknown.

## Suggested additive v1 fields (subject to producer review)
- quota_evidence: null or object with observed_volume_gb (positive finite number), observed_at (UTC ISO 8601), and evidence_kind (e.g. voucher_label_observation). Optional; observation is not a guarantee of unrestricted or future delivery. If only a correction is available, name and document it as a correction, not full observation coverage. Null is no published evidence, never equality with listed volume.
- quota_breakdown: null or structured object separating unrestricted_gb, local_gb, application_gb and other explicitly verified components. Each field nullable. Do not sum overlapping buckets. Explicit source semantics and coverage are needed before interpreting total. Never derive unrestricted quota from a product title.
- hotspot_allowed: boolean or null; null = unverified.
- fup: null or structured evidence including threshold and period, with post-threshold behavior if verified.
- repeat_purchase: null or explicitly verified renewal/stacking rules. Do not infer from availability.

These are proposed consumer-facing semantics, not statements that producer data already exists. Do not expose supplier identifiers, raw upstream responses, serials, phone numbers, orders, internal prices or inventory quantities. No breaking changes to current keys or scoring. Producer owns freshness, identity validation and release; Bli.ic should ignore unknown keys until a reviewed schema and tests land.

## Acceptance gate
- Producer contract and OpenAPI updated together; explicit nullable/missing behavior and timestamp freshness.
- Verify old consumers, cache/ETag stability, no extra per-item queries, and no disclosure of sensitive or internal data.
- Fixtures for no evidence, valid observation, stale/identity mismatch, conflicting/malformed evidence, and quota restrictions.
- Bli.ic retains separate listed/observed/unrestricted fields, labels provenance and time, and only enables effective-quota ranking when the intended metric is supported.
- No Laravel change in this feature batch. Coordinate through the backend standardization owner before implementing.

## Consumer preparation (2026-12-02)
Read-only recheck of Laravel main `c3637a91026d9832bf4a1d8b3ffa1e737d56a2ed` confirms no public quota_evidence fields in CardPresenter, DynamicCatalogueService or OpenAPI. Bli.ic has a pure **draft-only** validator in `src/quota/draftEvidence.ts` (not imported into live normalization or production bundle). Proposed exact UTC Z timestamps, explicit voucher_label_observation kind, positive numeric volume, 30-day max age, future/invalid/stale/absent distinguished; no assumption of observation coverage or unrestricted quota. This decoder may change with producer review. Regression test proves unapproved fields are ignored by current live parser and ranking. A separate user-entered hypothetical quota sensitivity simulator is available independently; it is not an evidence field or actual quota estimate. Producer implementation and contract approval remain open.
