# Smart Safar | QA remediation, 19 December 2026

The five supplied review and handoff documents were read from Downloads/testing because QA_Documents was absent. Priorities and case references follow that review. These are replacement regressions against a local production build and disposable database. The original scripts were unavailable. B01 to B12 are fixed in this environment. B13 passed locally and remains open for field confirmation.

|Issue and historical cases|Reproduction and cause|Change and retest|Residual risk|
|---|---|---|---|
|B01 P0 Critical Q00-001|Open guest home during a live trip. A populated stop object reached a React text child and triggered the fallback.|format.stopFields, home, provider, bus and live map views normalize IDs, labels and nulls. Market and Terminal rendered during journeys.|An unresolved ID may lack a display name.|
|B02 P0 High Q26-005/006|Start and end shifts without GPS. Overview remained cached while map events changed.|shiftController signals after commit. AdminDashboardPage refreshes authoritative counts on events, reconnect and focus, with debounce and stale response protection. Two admins saw 0/1/2/1/0. LiveTransitPanel distinguishes awaiting fixes.|Disconnected clients need a refresh on recovery.|
|B03 P1 High Q06-005/006|Delete or deactivate a route during a shift. DELETE succeeded because start and edit lacked mutual exclusion.|routeGuard, routeController and shiftService serialize via parent version writes in transactions. Both operations return 409 while active. Race and reuse tested.|Requires replica set transactions.|
|B04 P1 High Q07-015/018|POST a stop under an absent parent. A reference alone allowed 201.|stopController locks and checks affected parents before writes. Missing 404, inactive 409, malformed 400. Shared stops retain copy-on-edit. Geometry refresh follows commit.|Geometry may be pending.|
|B05 P1 Medium Q07-016|Submit blank latitude. Numeric coercion stored zero.|stopController validates decimal input before conversion. Blank 400, legitimate zero and bounds accepted. Partial edits tested.|Coordinates within numeric bounds can still be geographically wrong.|
|B06 P1 Medium Q07-017|Concurrently insert the same route order. Both could succeed.|Validate under parent lock. Concurrent result 201 and 409. routeStopService resolves historical ties deterministically.|Existing ties need separate review. Direct database writers bypass this guard.|
|B07 P2 Medium Q06-007|PUT whitespace into a required route field. Validation surfaced as 500.|routeController validates allowed edit fields, retains omitted values and returns 400 for invalid edits. Missing and conflict responses remain distinct.|Clients must handle validation errors.|
|B08 P2 Low Q21-005|Compare display helpers at age 30000 ms. Inclusive checks kept stale data live.|gps, liveTelemetry, driverDisplay, mapHeading and home use a strict cutoff. Shared fixtures exercise both sides and equality. Input validation remains separate.|Background timers can delay repaint.|
|B09 P1 High Q24-028/029|Pass B without entering its arrival radius. The target stayed B with no estimate.|routeDistance, busController, Bus and shiftService track accuracy and arrival separately. Plausible forward progress on an unambiguous leg advances the target without claiming arrival. C then D and reverse direction passed.|Poor accuracy, long gaps and overlapping roads defer advancement.|
|B10 P1 High Q14-025|Feed moving Chrome fixes. Transient errors cleared the watch before a valid callback. Two scheduling gates could add an interval.|useDriverLocation retains transient watches and drains newest fixes on one deadline. DriverDashboardPage excludes pre-shift captures. 32/32 accepted, mean gap 5.006 s.|Hardware acquisition and background scheduling remain unmeasured.|
|B11 P0 High Q05-007/008|Read public bus list and detail. Driver population exposed contact fields.|busController returns public allowlists with no-store. adminRoutes and busService isolate fleet assignments at /api/admin/fleet for authorized bus and driver management. Guest privacy and admin access tested.|Previously downloaded responses cannot be recalled.|
|B12 P1 Medium Q09-006|Open preview and resize. List data omitted shape and initial bounds could clip pins.|RoutePreviewModal and routeService request fresh detail, validate outbound geometry and discard late results. MapViewport refits preview on resize. Five widths, pending, unavailable, invalid and reopen passed.|Unavailable geometry intentionally shows pins only.|
|B13 P0 High suspected Q00-009|Disconnect for 33 s, reconnect stationary, then move. Historical timeout has no proven single cause.|B10 watcher and shift guards address observed failure paths. 12/12 stationary recoveries and three paced journeys passed.|Open until physical network transitions are verified.|

## Changed application, tests and verification files

- backend/src/controllers/busController.js
- backend/src/controllers/routeController.js
- backend/src/controllers/shiftController.js
- backend/src/controllers/stopController.js
- backend/src/models/Bus.js
- backend/src/routes/adminRoutes.js
- backend/src/services/routeStopService.js
- backend/src/services/shiftService.js
- backend/src/utils/gps.js
- backend/src/utils/routeDistance.js
- backend/test/phase1-workflow.test.js
- frontend/src/components/admin/AdminDashboardPage.jsx
- frontend/src/components/admin/LiveTransitPanel.jsx
- frontend/src/components/admin/buses/BusManagementPage.jsx
- frontend/src/components/admin/routes/RoutePreviewModal.jsx
- frontend/src/components/admin/users/DriverManagementPage.jsx
- frontend/src/components/bus/BusDetailsPage.jsx
- frontend/src/components/driver/DriverDashboardPage.jsx
- frontend/src/components/home/CommuterHome.jsx
- frontend/src/components/home/HomePage.jsx
- frontend/src/components/live-map/LiveMapPage.jsx
- frontend/src/components/map/MapViewport.jsx
- frontend/src/components/providers/TransitProvider.jsx
- frontend/src/hooks/useDriverLocation.js
- frontend/src/lib/transit/driverDisplay.js
- frontend/src/lib/transit/format.js
- frontend/src/lib/transit/liveTelemetry.js
- frontend/src/lib/transit/mapHeading.js
- frontend/src/services/busService.js
- frontend/src/services/routeService.js
- frontend/test/driver-gps.test.cjs
- scripts/verify-phase1-pwa.cjs
- backend/src/services/routeGuard.js
- backend/test/qa-remediation.test.js
- frontend/test/qa-remediation.test.cjs
- qa-freshness.json

The five Markdown deliverables are listed in FINAL_DEMO_READINESS.md. See QA_REGRESSION_RESULTS.md for execution evidence and GPS_ETA_RETEST_REPORT.md for measurement limits.
