# Regression results | 19 December 2026

The supplied QA review recorded 273 identified, 254 executed, 236 passed, 18 failed, 11 blocked and 8 unexecuted. It identified 12 confirmed defects and one suspected issue. The original ledger and repeat.cjs, timing.cjs, edgecases.cjs, restart.cjs, extra.cjs and ride.cjs were unavailable. The local scripts with similar names are reconstructions. The 18 historical failure references are mapped in QA_13_ISSUES_FIX_REPORT.md. Their scenarios were exercised with replacement checks. No historical case was reclassified or added to current totals.

|Final suite|Passed|Failed|Skipped or blocked within suite|
|---|---:|---:|---:|
|Frontend|67|0|0|
|Backend including 16 unit checks|40|0|0|
|Browser workflow assertions|12|0|0|
|PWA browser verification|1|0|0|

Baseline automated suites had 64 frontend and 33 backend passes. Final unique automated total is 107. Browser total is 13 checks across two runs. Supplementary runs below are separate. Original ledger replay, hardware and hosted checks remain unavailable. Frontend lint, focused backend lint, production build and git diff --check passed. Next reported multiple lockfiles during workspace root inference. Backend has no dedicated lint script. The PWA probe used port 3000 because 3001 was occupied.

## Commands and evidence

From the repository root with local test environment variables, Chrome and sibling .phase1-tools dependencies. Use only a disposable replica set. The harness used port 27028, frontend 3000 and API 5000. Do not run these probes against a shared database. The local manager used node output/qa-remediation/db.cjs with serve and stop flag files. It has been shut down.

~~~powershell
npm.cmd test --prefix frontend
npm.cmd run test:unit --prefix backend
npm.cmd test --prefix backend
npm.cmd run lint --prefix frontend
frontend/node_modules/.bin/eslint.cmd --no-config-lookup --rule 'no-unreachable:error' --rule 'no-dupe-keys:error' --rule 'no-unused-vars:error' $files
npm.cmd run build --prefix frontend
node scripts/verify-phase1-browser.cjs
node scripts/verify-phase1-pwa.cjs
git diff --check
~~~

$files denotes the changed backend JavaScript files including new files in the issue report. Under output/qa-remediation/ see release-checks.txt, release-status.txt, release-*.log, release-browser/results.json and release-pwa.json. Supplementary commands used the following arguments from the same root.

~~~powershell
$q='output/qa-remediation'
node $q/probe.cjs baseline-api
node $q/visual.cjs baseline-ui
node $q/eta.cjs baseline-eta
node $q/probe.cjs candidate-api
node $q/eta.cjs candidate-eta
node $q/simulation.cjs simulation
node $q/timing.cjs timing
node $q/timing2.cjs final-timing
node $q/cadence.cjs cadence
node $q/recover.cjs reconnect
node $q/ride.cjs paced1
node $q/ride.cjs paced2
node $q/ride.cjs paced3
node $q/after.cjs final-ui
node $q/preview.cjs preview-final
node $q/preview.cjs preview-frame
~~~

Baseline runs used the initial checkout 24d7292. Each argument names its evidence folder. Earlier exploratory failures are retained. See GPS_ETA_RETEST_REPORT.md for timing, pre-shift rejection and speed guard diagnostics. The preview test initially counted a direction arrow as a stop. The first bounds assertion missed clipping because the mobile canvas exceeded its wrapper. Screenshot review exposed this. The final check measures both titled endpoints and the canvas against the visible wrapper.

## Interface

baseline-ui/results.json and final-ui/results.json cover 14 views at 320, 375, 390, 430, 768, 1024 and 1440 pixels, blue and orange, light, dark and system (resolved light). Each pass covered 588 combinations across authentication, guest, commuter, admin, driver and map screens. No horizontal overflow, page errors or hydration warnings were observed. A caught error boundary could still render fallback content, so the journeys also checked live guest labels.

image-diff.json compares 29 screenshot pairs using grayscale differences of at least 20. Live guest changed 17.31% after restoring content. Preview changed by up to 0.45%, other pairs by at most 0.06%. After that comparison, a preview-only resize correction was tested at five widths in preview-final/. The final height override was rebuilt and retested in preview-frame/ at all five widths. See frame-build.log, frame-tests.log, frame-lint.log and frame.log. The broader browser suite preceded this last CSS utility change. Pending, invalid and unavailable geometry and reopening passed. No general redesign. These checks do not rule out every label collision. One local guest DOMContentLoaded sample was 175 ms. The admin load used a profile request and two grouped dashboard reads. Preview requested stops, buses and route detail without expanding list payloads.
