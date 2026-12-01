# Pre-feature hardening

Baseline: 6e1513ef22486ec8f2f46be352e7d2d88ad319dc (2026-12-02 audit).

Production branch: `claude/wonderful-ptolemy-e4t37p`. Pushes there automatically deploy Pages; do not merge or deploy without owner approval. This engineering branch only triggers read-only CI.

## Batch 1
- CI: unit tests and build, test gates in existing Pages and Android workflows.
- Catalogue: reject invalid response shapes, invalid prices/currency, duplicate codes, incomplete/cyclic pagination; avoid duplicate first-page requests.
- Checkout: restrict to observed Babelii guest order HTTPS endpoint and matching product code; no transaction performed.
- Cache: invalidate legacy normalized data, reject invalid timestamps, retain in-memory snapshot if IndexedDB fails.
- Refresh: single in-flight request and polling cleanup.
- Regression tests for catalogue, links, cache and pagination.

## Batch 2: recommendation correctness
- Batch 1 unit tests/build passed: Actions runs 46733607774 and 46733646821.
- Shared financial-comparison eligibility: fixed positive IDR price, structured positive quota and duration; Wizard and Operator require at least one day. Catalogue still shows inferred duration and uses it consistently for sorting. Unlimited Wizard requires known duration, which may be inferred as before.
- Explain cumulative relaxation; no artificial unique winner when all operators tie; deterministic tie-breakers.
- Avoid misleading upsell to shorter validity, ensure hotspot preference is not lost on hybrid ties, explain hotspot inference/FUP and conditional quota.
- No change to scoring weights or economic metric; API semantics still require producer validation.
- CI runs on PR events only to avoid duplicate push and PR builds; production workflows unchanged.

## Remaining before feature work
- Confirm API contract for availability, quota types, price types, FUP, hotspot and purchase URL with Babelii.
- Verify actual API semantics for remaining recommendation assumptions (including duration source, FUP, hotspot and effective quota).
- Browser integration tests for overlapping refresh, offline and storage failures; Android runtime smoke.
- Verify actual CI result; default branch migration/protection requires owner/admin workflow and separate release plan.
- Accessibility, performance measurement, dependency and release security audit.
- No merge or deployment until explicitly authorized.
