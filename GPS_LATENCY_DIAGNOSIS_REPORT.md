> Historical reference from the original copied application. Its feature claims, timings, setup commands and deployment details do not describe or authorize operations on this university copy. Use [the Phase 1 compliance report](PHASE_1_40_PERCENT_COMPLIANCE.md) and independent deployment guide instead.

# GPS latency diagnosis

Date: October 28, 2026

## Outcome and confirmed cause

Instrumentation and a failing regression test preceded the functional fix. The driver hook discarded every valid GPS callback while its HTTP upload was busy. After that upload completed, it waited for another browser callback. Since watchPosition does not guarantee an interval, this adds an unbounded callback wait on top of network/database time.

The fix retains one newest valid pending capture and drains it as soon as the current upload settles. It never creates a FIFO backlog, fabricates intermediate positions, retries a failed capture, or sends a submitted timestamp twice. Pending data is revalidated for age and accuracy before upload and discarded on offline, permission denial, authorization loss or effect cleanup. Server ordering remains authoritative across reconnects and concurrent devices.

This is a confirmed application bottleneck, not proof that it was the sole cause of the reported two-phone delay. Production device/network/Render timings were not available.

## Instrumentation and measured stages

Diagnostics require BOTH an explicit flag and development mode:
- Frontend: NEXT_PUBLIC_GPS_DIAGNOSTICS=1 with next dev.
- Backend: GPS_DIAGNOSTICS=1 and NODE_ENV=development.
- Production mode disables diagnostics even if the flag is present.
- Each capture gets a random trace ID. Optional development-only gpsTraceId input and _gpsTrace response/event metadata correlate stages without storing diagnostics in MongoDB.
- Frontend records are bounded to 500 entries in window.__SMART_SAFAR_GPS_TRACE__; backend records use the [gps-latency] prefix.
- No coordinates, tokens, booking details, names or account IDs are logged.

Local durations use performance.now(). GPS capture age uses the phone's own epoch timestamp. Never subtract monotonic timestamps from different devices. Correlate IDs and compare local stage durations; HTTP duration minus server processing is at most a composite transport/client residual, not a one-way network measurement. Keep device clocks automatic for the existing server timestamp safeguards.

One integration sample used this workstation and the configured database through an isolated random test database. A deliberate 150 ms save gate tested slow persistence. These are single-sample test results, NOT production latency or before/after measurements:

| Stage | Measured duration |
| --- | ---: |
| Backend auth user lookup | 163.29 ms |
| Controller GPS parsing/validation | 0.06 ms |
| Transaction driver lookup | 204.35 ms |
| Transaction bus lookup | 218.32 ms |
| Active shift lookup | 116.36 ms |
| Route progress and ETA work | 228.72 ms |
| Mongo save, including injected 150 ms delay | 357.42 ms |
| Full transaction including commit/retry wrapper | 1,330.94 ms |
| Commit completed ? socket emit completed | 1.25 ms |
| Socket emit call | 1.04 ms |
| Backend receipt ? socket emit completed | 1,496.83 ms |
| Backend receipt ? HTTP response finish | 1,498.34 ms |
| Initial event-loop turn delay | 2.68 ms |

Backend timing starts after Express JSON parsing, not at network ingress. Validation above is parsing only; assignment/shift/order validation also occurs inside the transaction. Save timing excludes transaction commit; transaction total includes it. Socket emit completion means queued by Socket.IO, not acknowledged by the other phone.

The trace also records transaction attempts, process-wide CPU deltas, RSS and aggregate pool checkout counts. No production CPU, memory, pool saturation or cold-start measurements were collected. CPU deltas can include concurrent requests; pool counters are observational samples, not per-request queue attribution.

Instrumented but not physically measured here: GPS callback frequency and age, accuracy, visibility, upload slot wait, HTTP duration on the driver, admin socket receipt, React scheduling/evaluation/commit, actual Leaflet position application and the next animation-frame opportunity. The latter is not proof of pixels being painted. Unit tests use synthetic monotonic clocks and are not real rendering benchmarks. Repeated React diagnostic entries can occur; use the earliest valid stage for each trace ID.

## Before/after evidence

With the first upload deliberately unresolved, three valid consecutive captures were delivered:
- Before fix: one upload; releasing it did not send a newer capture. Regression failed (1 upload versus expected 2).
- After fix: first capture uploads, then newest pending capture uploads immediately after release; intermediate capture is superseded. Regression passes without another GPS callback.
- No physical before/after millisecond results were measured. The backend sample above measures the instrumented unchanged persistence path, not a database optimization.

## Pipeline inspection

### Browser and upload
Existing high-accuracy watchPosition options remain enableHighAccuracy:true, maximumAge:10000, timeout:20000. Existing 100-metre accuracy and 30-second age filters remain. The upload request timeout stays eight seconds. PATCH mutations are not automatically retried by Axios. Only one upload runs at a time within the hook.

Reconnect starts a new watch lifecycle and discards pending captures. Aborting a client request does not guarantee cancellation of server work; existing transactional timestamp and shift checks protect that race. Out-of-order 422 responses do not revoke the shift, while existing access-ending errors halt uploads.

### Backend
Current user authorization, assigned driver/bus checks, active-shift query, timestamp ordering, route progress/ETA work and bus write remain in the existing transaction. Majority commit happens before emission. Existing shift-end/reassignment conflict handling is preserved. The test explicitly held a save and verified no event was emitted before acceptance/commit.

Database/network round trips are substantial in this sample, but production causality is unverified. No indexes, pool settings, write concerns, transaction guarantees, Render configuration or deployment infrastructure were changed.

### Socket and admin map
Admin receives room-scoped telemetry through existing subscriptions and rejoin behavior. No polling response is needed before updating marker coordinates. Existing mergeTelemetry rejects stale events. Listener cleanup remains intact.

AdminMapWidget passes telemetry to stable keyed markers. BusMarker's memo comparison includes coordinates and timestamps. Installed React Leaflet updates the existing Leaflet instance with setLatLng when position changes. The heading refresh timer is not a coordinate refresh timer. Existing 180 ms heading rotation and camera-follow behavior do not delay position application; marker CSS does not animate position over a long duration. No marker movement or camera changes were needed.

## Modified files

Backend:
- backend/src/utils/gpsDiagnostics.js ? new opt-in stage, process and pool diagnostics.
- backend/src/server.js ? diagnostic middleware/pool observation.
- backend/src/middleware/auth.js ? traced user lookup.
- backend/src/controllers/busController.js ? measured transaction phases and optional correlation metadata.
- backend/test/gps-reliability.test.js ? gated slow save, commit-before-event and real socket delivery.
- backend/test/gps-diagnostics.test.js ? development opt-in/production-disable coverage.
- backend/package.json ? include diagnostic unit test in test command.

Frontend:
- frontend/src/lib/transit/gpsDiagnostics.js ? new bounded, privacy-limited trace helpers.
- frontend/src/hooks/useDriverLocation.js ? instrumentation and bounded latest-valid pending slot.
- frontend/src/hooks/useLiveBuses.js ? socket receipt, state and stale-event diagnostics.
- frontend/src/components/admin/AdminMapWidget.jsx ? commit diagnostic.
- frontend/src/components/map/BusMarker.jsx ? actual marker-position/frame diagnostic.
- frontend/test/driver-gps.test.cjs ? slow/rapid/order/expiry/reconnect/permission/cleanup tests.
- frontend/test/gps-latency.test.cjs ? monotonic timing, privacy, production disabling and installed React Leaflet update test.
- GPS_LATENCY_DIAGNOSIS_REPORT.md ? this report.

## Automated verification

- Backend npm.cmd test: 56 passed, zero failed (about 243 seconds), including the new slow-save integration test. Existing coverage includes real Socket.IO delivery, GPS ordering, shift ending/reassignment during uploads, ETA, booking/seats and passenger privacy.
- Additional backend diagnostic unit test: 1 passed. It was added to the npm test script after the full run; 57 backend tests were verified across those runs.
- Frontend node --experimental-vm-modules --test test/*.test.cjs: 61 passed, zero failed.
- Frontend lint: passed.
- Frontend production build: passed (34 static pages generated).
- git diff --check: passed at code review; repeated after report completion.
- Initial restricted-shell test spawn and PowerShell npm.ps1 entry-point failures were resolved by running approved test processes and npm.cmd. They were environment launch failures, not failing application tests.

Frontend regression coverage includes rapid fixes during slow upload, latest-only retention, stale/out-of-order captures, pending expiry, offline/reconnect, permission denial, authorization failure, failed-upload non-retry, cleanup during upload, stale event rejection and immediate setLatLng behavior. Browser paint latency is not measured by these unit tests.

## Repeatable two-phone verification

1. Use an isolated HTTPS development test environment with both diagnostic flags enabled and authorized test accounts/data. Do not switch the production service into development mode. Both phones need a secure context, automatic clocks and remote developer-console access. Clear trace buffers before each run.
2. Phone A: sign in as assigned driver, start a shift, allow precise location, keep the app visible. Phone B: sign in as admin, open the bus map and keep it visible.
3. Observe several minutes of safe movement outdoors. Save both frontend trace buffers and backend trace lines. Record browser/OS, network type and power-saving state without collecting credentials.
4. For each ID, inspect driver callback interval/age/accuracy, slotWaitMs and HTTP duration; backend lookup/save/transaction/emit durations; then admin socket_receive ? React commit ? leaflet_position. Use each device's monotonic differences, not cross-device clock subtraction. Report sample count, median and p95 by stage.
5. Introduce controlled slow uploads in the test environment. Verify newer callbacks replace the single pending capture and the newest eligible capture starts immediately when the request completes. There should be no FIFO catch-up motion or overlapping hook uploads.
6. Test offline ? online and Wi-Fi/mobile switching. Confirm room rejoin, fresh captures, no resend of the old pending capture and no stale coordinate regression.
7. End the shift while an upload is pending; verify no subsequent unauthorized acceptance, GPS stops, and the admin sees authoritative shift state. Also test permission denial and leaving the driver workspace.
8. Background/lock then foreground each phone. Record callback gaps separately from HTTP/database/socket delays. Confirm recovery without claiming uninterrupted background GPS.
9. Check marker movement separately from Follow Bus/camera movement; verify rotation, follow, seat/booking and offline UI behavior remain unchanged. Repeat with diagnostics disabled to assess instrumentation overhead.

## Real-device status and remaining limitations

No physical two-phone retest or browser visual/paint benchmark was performed in this environment. The user's original observation remains the real-device evidence; the regression and database/socket measurements establish a code defect and a reproducible fix, not a production latency guarantee.

Mobile browsers and installed PWAs can suspend location/watchers and sockets in background or under power saving. GPS callbacks have no fixed cadence, and poor fixes remain rejected. OS permissions, satellite visibility, mobile RTT, hosting cold starts and database placement may still dominate. Continuous background GPS is not promised. Diagnose those using the new traces before changing accuracy filters, upload intervals, infrastructure or transaction safeguards.
