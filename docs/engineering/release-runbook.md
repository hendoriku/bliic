# Bli.ic release acceptance and rollback
Conditional release candidate. No merge or deployment without owner authorization.

## Acceptance
- RC1: 3eeb85ede22889c41c87483f38d35163475a6937, Actions 46738906898, automated checks passed. RC2 requires exact-SHA evidence.
- Local: npm ci, npm test, npm run build, npm run verify:dist, npm run test:browser.
- Explicit live acceptance: npm run acceptance:api. At most two GETs; no schedule or aggressive retries. Conditional 200 does not prove 304.
- Label PR release-acceptance only for controlled same-repo verification; remove afterward. Debug/test APK artifacts expire after three days. Not Play Store release artifacts.
- Use isolated emulator/device; install both APKs, run adb shell am instrument -w net.diofis.bliic.test/androidx.test.runner.AndroidJUnitRunner. Record actual output, device and OS. Check launch, rotation/back, offline/reconnect, validated checkout without submitting a transaction.
- Manual browser: keyboard focus, 200% text zoom, screen-reader announcements, 320/390 px viewport, all tabs. Automated Chrome is not manual assistive technology verification.
- Remaining findings: moderate dev tooling vulnerabilities, generated Cordova library test conflict, real low-end performance and FUP/hotspot semantics. Issue #2 tracks acceptance.

## Release and rollback
Production branch: claude/wonderful-ptolemy-e4t37p. Unprotected at RC1; base 6e1513ef22486ec8f2f46be352e7d2d88ad319dc. Push/merge may deploy Pages. Do not change default branch during release.
1. Verify exact PR head, base SHA, mergeability, successful checks, and outstanding risk acceptance.
2. Owner configures applicable protection/ruleset requiring PR/CI and prohibiting force pushes/deletion; verify effective protection.
3. Obtain explicit merge/deployment approval; record prior production SHA and Pages run.
4. After approved merge, verify deployment and public site read-only.
5. On regression, stop release activity and obtain approval for a revert through a separate PR. Never force-push/reset production. Verify rollback CI and Pages deployment.
6. Coordinate API rollback separately with the producer; no incidental backend changes.

Product preview: use PR label `product-preview` for a single same-repository verification batch with short-lived APK artifacts, without live API acceptance. Remove label after the run. Debug signing keys may differ across runners; installing over a prior APK may fail. Do not uninstall a user's prior build without warning about loss of local watchlist and cache. No Play Store/release signing claim.

Web app-shell update: the generated service worker caches only the exact versioned static shell, not API or checkout. Do not force activation over existing clients. New versions activate once old tabs/windows close; after deployment/rollback close old tabs and reopen, then verify version and fresh catalogue. Test first online load, offline reload with valid/expired/missing IndexedDB and upgrade on actual mobile browser. Native APK does not register the worker.

## Offline shell release guard
- Verify SHA-256 integrity map and app shell installation; a mixed deployment must fail installation rather than cache mixed assets. Cache read errors fall back to network.
- Before enabling first production worker, validate upgrade and rollback on real browser. Reverting to a pre-worker build by deleting sw.js alone is not a sufficient rollback: existing worker can continue controlling the scope. Prepare and test a same-URL retirement worker that removes only this app's shell cache and unregisters, then restore the older build through approved PR. Do not clear IndexedDB/profile/watchlist indiscriminately. This rollback drill is still open and a production release gate.
- Offline or >5-minute snapshot blocks checkout while allowing analysis up to the 3-day cache maximum; confirm reconnect refresh and no stale checkout links. This is a conservative app policy, not proof of live price.

## Retirement procedure (approval required; fixture verification pending)
The emergency template is scripts/retire-shell.js. It is NOT included in normal dist. Before an approved rollback to a pre-worker build, produce the known-good older dist separately and copy this exact reviewed template to dist/sw.js at the original scope URL. Verify the retirement artifact and serve sw.js with JavaScript MIME type and revalidation. Preserve the file at the same URL for returning clients; deleting it prematurely can leave clients on the old shell. The retirement worker immediately activates, removes only cache keys prefixed by bliic-shell:<scope pathname>:, unregisters, and has no fetch handler. Close all old Bli.ic clients and reopen online. Verify the old page loads, worker is unregistered and profile/watchlist/IndexedDB survive. Never use a global Clear-Site-Data response or indiscriminate cache deletion. Do not ship the retirement template as a normal worker. If re-enabling later, verify a fresh worker installation and rollback again. No actual production rollback was performed.
