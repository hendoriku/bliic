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

## Remaining before feature work
- Confirm API contract for availability, quota types, price types, FUP, hotspot and purchase URL with Babelii.
- Review recommendation semantics, fallback relaxation, duration consistency and unknown fields.
- Browser integration tests for overlapping refresh, offline and storage failures; Android runtime smoke.
- Verify actual CI result; default branch migration/protection requires owner/admin workflow and separate release plan.
- Accessibility, performance measurement, dependency and release security audit.
- No merge or deployment until explicitly authorized.
