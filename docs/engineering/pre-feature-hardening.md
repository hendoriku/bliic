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

## Sprint 12 — bounded hardening checkpoints
1. Batch 2 CI passed (run 46734591576).
2. Public IBP v1 contract reviewed: complete response, meta.total, boolean availability, fixed/open price, 60s freshness, ETag. No structured hotspot/FUP fields.
3. Network snapshot count validated separately from sampled fixtures.
4. Reject malformed stock, currency and duplicate identity instead of optimistic availability.
5. Exclude valid open-price rows from the fixed-price client without treating them as malformed.
6. Do not retry early when Retry-After exceeds the inline wait cap.
7. Apply server cooldown to automatic/manual refresh; retry initial errors on visible/online polling.
8. Apply cache age limits to memory and displayed snapshots as well as disk.
9. Keyboard purchase uses the same validated BuyButton and native handler.
10. Stabilize recommendation entries and cancel superseded PR CI runs.
11. Add missing Operator shortcut in PWA manifest and correct README.
12. Add offline regression tests and validate IBP in the explicitly invoked read-only smoke script. CI pending for this commit.

Scope: no feature expansion, no write to the API producer, no live smoke invocation, no production merge/deploy. Public contract only; no private implementation copied into this public repository. Runtime integration, bundle metrics, actual Android execution and dependency audit remain open.

## Batch 4 — targeted performance and accessibility
- Previous head f466847 CI passed (run 46735494875).
- Reuse Intl formatters instead of allocating them per displayed price; regression coverage preserves output.
- Horizontal tab keyboard navigation, roving tabindex and labelled active panel.
- View toggle uses native buttons with pressed state rather than incomplete radio keyboard semantics.
- Virtual-list keyboard moves from the actually focused item; update active index on focus, and support ResizeObserver absence.
- Respect reduced motion for progress and text buttons.
- Browser keyboard and screen-reader smoke, Android runtime verification and measured performance remain required. CI pending.

## Batch 5 — distribution and release safety
- Batch 4 CI passed (run 46735959504).
- PR gate verifies built local assets and logs uncompressed bundle sizes, compiles Android debug and instrumentation APK without uploading or deploying, and audits npm dependencies (high/critical threshold). This deliberately adds Android work to PR CI during hardening; no dependency update by guesswork.
- Correct instrumentation package assertion and check bundled index on device; execution remains pending. Restrict cleartext Android traffic, handle native checkout open failure.
- Pages deploy restricted to production candidate branches even on manual dispatch; write privileges limited to deploy job, checkout does not persist credentials; workflow timeouts.
- PWA manifest verification, explicit documentation of offline cold-start limitation; no service worker added in this feature freeze.
- CI pending. Remaining: actual audit output, browser/device tests, performance baseline and production release approval.

## Batch 5.1 — CI failure triage
- Run 46736612026: 115/115 tests passed, web production build, dist checks and Capacitor sync passed. Main JS 317.64 kB (100.48 kB gzip), CSS 16.75 kB (4.18 kB gzip), total dist 452496 bytes (without optional font download).
- Gradle failed in the generated Cordova library's own instrumentation test task: kotlin-stdlib 1.8.22 conflicts with jdk7/jdk8 1.6.21. Unqualified root tasks selected instrumentation tasks in all modules, beyond the application's test scope.
- Select :app:assembleDebug and :app:assembleDebugAndroidTest explicitly. Keep the app instrumentation compile gate; no global Kotlin version override or suppression. Third-party library instrumentation conflict recorded separately; if app scope still fails, inspect its dependency graph before alignment.
- npm audit executes after a successful npm ci even if a later independent check fails. No merge or deployment. New CI pending.

## Batch 5.2 — security remediation and CI efficiency
- Run 46737240935: web checks passed; app instrumentation dependency resolution failed on Maven Central HTTP 429 (JUnit/Hamcrest), not a proven app code or Kotlin failure. Retry only that observed transient condition once, with cooldown. Keep app compile gate.
- npm audit independently reported 1 critical (cross-spawn GHSA-ghv9-86vm-4v8m) and 5 moderate findings in the dev/build dependency tree. Critical fixed release is cross-spawn 7.1.0 according to upstream advisory. Do not bypass the gate or invent integrity hashes.
- CI temporarily generates a candidate package-lock patch via non-forced npm audit fix, package-lock-only and ignore-scripts, on the runner; no write access or automatic commit. Audit failure remains blocking. Review the actual diff before committing and remove diagnostic after remediation.
- Classify cumulative PR diff conservatively: docs-only skips installs/builds; app/build changes include Android; dependency/workflow changes include audit. Ready-for-review runs full gate. Same-repo PR can write its scoped Gradle cache, foreign fork remains read-only. Existing production workflows untouched.
- No merge or deployment. New CI pending.

## Batch 5.3 — reviewed lockfile remediation
- Run 46737711632: all web checks, app debug APK and app instrumentation APK compilation passed. Audit of old lockfile failed with 1 critical and 5 moderate.
- Applied exact npm-generated lockfile patch from that run, validating every diff context against previous head. Changes only in development dependencies: Capacitor CLI 8.5.3 to 8.6.3, cross-spawn 7.0.6 to 7.1.2, glob 13.0.6 to 13.0.7, xcode 3.0.1 to 4.0.0 (transitive), removal of uuid 7.0.3. No direct manifest or runtime dependency changes.
- Candidate audit reported two remaining moderate issues (glob and minimatch); record rather than force a major-version upgrade. High/critical gate retained. Removed temporary lockfile diagnostic. New CI must validate install, tests, builds and audit before release.
- Android device execution, browser integration, final deployment approval still outstanding. No merge or deployment.

## Stage 0.10 — final verification, browser gate
- Run 46738216380 on 0a1c284 passed all 115 unit/regression tests, web production build, dist verification, Android debug and instrumentation APK compilation, and npm high/critical audit. Main JS 317.64 kB (100.48 kB gzip), CSS 16.75 kB (4.18 kB gzip).
- Residual dev tooling risk: glob/minimatch two moderate issues; high/critical zero. Keep dependency remediation in backlog. No forced upgrade or invented lock metadata.
- Add dependency-free Chrome headless smoke against production bundle on same PR runner. Local HTTP + synthetic catalogue, browser network block and mocked API. Covers initial load, keyboard tabs, each screen, single-flight ETag refresh, invalid snapshot fallback, mobile viewport, IndexedDB warm reload. Does not execute a purchase or contact production.
- Browser smoke is pending actual CI. Android instrumentation is compiled, not executed. Manual screen reader, measured interaction latency, real API read-only smoke and release approval remain outstanding.
- No merge or deployment.

## Release acceptance batch — RC2 candidate
- RC1 3eeb85e, run 46738906898: 115 unit tests, 11 browser checks, Android compile and security threshold passed.
- Offline refresh uses valid cache without sending network requests; reconnect revalidates. Relative API paths, credential-bearing URLs and excessive Retry-After handled.
- Virtual table row counts/indices and sort semantics, keyboard radio navigation in Operator Advisor.
- Expand isolated browser test with offline/online, blocked browser storage, 1,500 synthetic products, virtualization/search and radio keyboard checks.
- Explicit release-acceptance label enables short-lived debug/test APK artifacts and at most two read-only public IBP requests. No credentials, order submission or response body saved. Routine PRs remain fixture-only. Remove label after acceptance run before future commits. Local DNS failed before contacting API.
- Device execution, manual accessibility and branch protection remain open; new CI pending. No merge or deploy.

## Remaining before feature work
- Confirm API contract for availability, quota types, price types, FUP, hotspot and purchase URL with Babelii.
- Verify actual API semantics for remaining recommendation assumptions (including duration source, FUP, hotspot and effective quota).
- Browser integration tests for overlapping refresh, offline and storage failures; Android runtime smoke.
- Verify actual CI result; default branch migration/protection requires owner/admin workflow and separate release plan.
- Accessibility, performance measurement, dependency and release security audit.
- No merge or deployment until explicitly authorized.
