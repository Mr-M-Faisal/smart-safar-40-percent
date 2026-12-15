# Smart Safar — University Phase 1 compliance

Verification date: **14 December 2026**. Source: the complete 41-page `FYP 40 Percent.pdf`, including sections 1.5, 3.3, 3.5, 3.6, Table 3.12 and Chapter 4. This report describes the converted working tree, not an official university completion percentage.

## Scope and isolation

Application changes were confined to `D:\BS SE\FYP PROJECT\40 percent\Smart-Public-Transit-Tracking-System`, the repository inside the supplied copied workspace. Temporary PDF extraction and test tooling were created in the workspace sibling `.phase1-tools`, never in the original project. The original project and production database were not modified or contacted. Initial Git status contained an unrelated untracked root `package-lock.json`; that file was retained. The copied original GitHub remote was inspected but not changed or used for a push. No cloud resource, repository or deployment was created.

Copied environment files were replaced with independent local configuration. Backend startup requires `PHASE1_MONGO_URI`, a `PHASE1_DB_NAME` beginning with `smart_safar_40_percent`, and a new JWT secret of at least 32 characters. There is no fallback to the original `MONGO_URI`. Integration and browser tests accept only a disposable localhost replica set on port 27028, generate isolated database names, verify the name before cleanup, and delete only their own fixtures. Original credentials were not reused.

The written Phase 1 requirements control scope. Figure 4.2 contains some Google/booking/report UI elements that conflict with those requirements; their visual context was considered, but those features were removed as the user explicitly requested.

**Status meanings:** PASS means the stated implementation is supported by the local evidence described below. PARTIAL means implemented and partly verified, with a named verification gap. NOT VERIFIED means the acceptance environment or action was not exercised. Local PASS does not claim physical-device or production acceptance.

## Functional requirements

| ID | Requirement | Status | Actual evidence and limits |
|---|---|---|---|
| FR-01 | Register name, email, password | PASS | `phase1-workflow.test.js`: registration succeeds, duplicate email and privileged public registration are rejected. |
| FR-02 | Email/password login and signed JWT | PASS | Correct login, bad credentials, expired token, signature verification and role-specific expiry checked through real HTTP handlers. Google endpoint returns 404. |
| FR-03 | Passenger, driver, administrator | PASS | `commuter` retains the existing passenger role name; driver/admin accounts and role checks exercised. |
| FR-04 | Password hashing | PASS | Stored password differs from supplied password and has a bcrypt hash prefix; real bcrypt login succeeds. Existing bcryptjs implementation retained. |
| FR-05 | Frontend/backend role protection | PASS | Server denies unauthenticated and wrong-role requests; tokens for deleted accounts fail. Browser shows the access-denied screen when a driver opens administration. |
| FR-06 | Route CRUD | PASS | Create/read/update/soft-delete through administrator REST endpoints; existing route forms retained and route-number field added. |
| FR-07 | Stop CRUD | PASS | Create/read/update/delete stop through REST; orphan physical stop deletion checked. Existing location/map form retained. |
| FR-08 | Ordered route-stop assignment | PASS | RouteStop relationships and sorted stop orders checked; shared physical-stop membership regression tests pass. |
| FR-09 | Route and stop map previews | PASS | Directional road geometry preserved in API detail, route preview, driver map and Leaflet maps. Geometry builder unit test verifies ordered stop pairs; browser uses a known polyline fixture, not a live routing-provider acceptance test. |
| FR-10 | Bus CRUD | PASS | Bus create/read/update/delete and route binding exercised. Seat fields are absent; direct status mutation is rejected. |
| FR-11 | Driver management | PASS | Admin creates/edits/deletes driver; password/token are absent from management responses; deleted account cannot authenticate. |
| FR-12 | Driver/bus/route assignments | PASS | Mirrored assignment and conflict validation tested. Active shifts block reassignment; deletion clears assignment. |
| FR-13 | Start shift | PASS | Concurrent starts yield one success and one conflict; driver browser confirms Start Shift and goes on duty. |
| FR-14 | Regular HTML5 GPS during shift | PARTIAL | Immediate first fresh fix, then five-second upload cadence implemented; latest-fix buffering, accuracy, permission and timestamp tests pass. Real browser uses emulated GPS. Physical phone, movement, OS background throttling and field cadence remain unverified. |
| FR-15 | Reject GPS without an active assigned shift | PASS | No-shift/wrong-role requests return 403; invalid fixes return 400 and out-of-order fixes 422. Shift-end/GPS race regression proves no later uncommitted update can reactivate the bus. |
| FR-16 | Automatic terminal return | PASS | Terminal fix switches Bus.direction and Shift.direction transactionally, including a lagging stop-index regression. Browser terminal simulation also switches to return. Actual road/geofence calibration remains a field check. |
| FR-17 | End shift and remove active service | PASS | Shift completes, bus becomes idle, later GPS is rejected; browser passenger/admin markers disappear without page reload. |
| FR-18 | Per-bus Socket.IO subscription | PASS | `watchBus` joins `bus:<id>`; two clients subscribe to one room. `unwatchBus` leaves; frontend remembers subscriptions for reconnect. |
| FR-19 | Broadcast every accepted location | PASS | Accepted committed fix reaches both clients with matching ETA/coordinates; delayed-save regression proves no emission before commit. |
| FR-20 | Automatic marker movement | PASS | Real REST/MongoDB/Socket.IO browser simulation moves both passenger and administrator Leaflet markers. Heading and Follow Bus regression tests pass. |
| FR-21 | Stale after 30 seconds | PASS | Freshness boundary is 30,000 ms; stale backend ETA becomes null. Frontend telemetry tests pass; display timers check every second, so visible warning can lag the boundary by about one second in an active tab. Browser background throttling is not covered. |
| FR-22 | Public route listing/search | PASS | Public REST and browser route list work without login. Route search, number/name matching and existing search behavior retained; live-search regression tests pass. |
| FR-23 | Stops and bus detail | PASS | Public ordered stops and bus detail endpoints exercised; route/bus detail components retained without bookings, seats or alerts. |
| FR-24 | Polyline ETA with smoothed speed | PASS | Segment projection/remaining chainage replaces straight-line ETA; tests compare road distance against diagonal distance and verify reverse geometry. Five-reading speed average retained. Missing/off-route geometry, stale data and stationary speeds yield null. Existing 20 km/h fallback remains only when no speed samples exist; this is a disclosed estimate, not measured speed. |
| FR-25 | ETA refresh after GPS | PASS | Each accepted fix recalculates ETA and broadcasts it; frontend updates ETA query state from locationUpdate. HTTP response and both socket payloads agree in integration tests. |
| FR-26 | Basic fleet dashboard counts | PASS | Dashboard response includes buses/routes/active shifts and core overview only; counts verified after shift end. Overview counts are refreshed through the dashboard Refresh action; live map telemetry updates independently. |
| FR-27 | Active bus administrator map | PASS | Browser receives live marker movement and shift-end removal; map filters `status === active`. |
| FR-28 | Installable basic PWA | PARTIAL | Production Chromium check: manifest valid, standalone display, original icons HTTP 200, service worker activated, zero installability errors, no data caches. Start URL `/live-map`. Actual Android/iOS installation and installed-window launch remain unverified. |
| FR-29 | Mobile/tablet/desktop | PARTIAL | 18 final Chromium viewport checks across 390×844, 768×1024 and 1440×1000 report no uncaught page errors or horizontal overflow. Physical devices, Safari and Firefox remain unverified. |
| FR-30 | Deployed HTTPS availability | NOT VERIFIED | Independent AWS/Atlas configuration and instructions prepared. No deployment was authorized or performed; real HTTPS/WSS and public availability have not been tested. |

## Eight use cases

These outcomes refer to local automated verification, with emulated device GPS and fixture route geometry.

| Use case | Status | Evidence |
|---|---|---|
| UC-01 Register and Login | PASS | Real registration/login, bcrypt/JWT, duplicate/invalid/expired/wrong-role cases in workflow suite. |
| UC-02 Manage Routes and Stops | PASS | Administrator CRUD, stop ordering, physical-stop sharing and geometry detail tests. |
| UC-03 Manage Buses and Drivers | PASS | Administrator CRUD, assignment conflicts, active-shift restrictions and deletion cleanup. |
| UC-04 Start Shift and Broadcast GPS | PASS | Driver browser confirmation → HTML5 geolocation simulation → PATCH → validated transaction → ETA → two live maps. |
| UC-05 Return Trip and End Shift | PASS | Terminal switches direction; browser End Shift removes both live markers; subsequent upload fails. |
| UC-06 Browse Routes and Stops | PASS | Public API and browser route browsing; ordered stop/detail responses without unnecessary authentication. |
| UC-07 View Live Bus and ETA | PASS | Passenger/admin marker movement, polyline ETA, stale handling and socket reconnect snapshot test. |
| UC-08 View Fleet Dashboard | PASS | Protected core counts, live transit overview and active-service filtering; booking/revenue/occupancy/report fields absent. |

## Database comparison — Table 3.12 / Figure 4.8

Only these six Mongoose models remain registered. No production data migration or deletion was performed.

| Collection/model | Required data and retained representation |
|---|---|
| User | `name`, `email`, bcrypt `password`, `role`; supporting phone/profile, timestamps and assignedBus retained. No googleId. |
| Route | `routeNumber`, `routeName`, directional `geometry.outbound` / `geometry.return` polylines; start/end, description and soft-delete/geometry status retained. |
| Stop | `stopName`, numeric `latitude`/`longitude` location point; existing descriptive `location` and deduplication fields retained. Coordinates remain the existing pair, not a new GeoJSON rename. |
| RouteStop | `route`, `stop`, ordered `stopOrder`; this is the sequence field without a disruptive rename. |
| Bus | `busNumber`, `route`, `driver`, `currentLocation`, `speed`, `status`; direction, heading, lastLocationUpdate, recentSpeeds and progress index support tracking reliability. No seats/capacity/occupancy/trust fields. |
| Shift | `driver`, `bus`, `direction`, `startedAt`, `endedAt`; `status: active/completed` represents the active flag; route/startDirection retained. Unique partial indexes prevent concurrent active shifts for driver or bus. |

`backend/scripts/seed-phase1.js` is an opt-in independent demo seed. It rejects a nonempty database, creates three role accounts, one assigned bus, route and ordered stops, and creates no fake live GPS or active shift. Its database guard is unit-tested; the seed itself was prepared and reviewed, not run against Atlas. Routing-provider availability must be checked when seeding a real demo.

## Retained and removed scope

Retained: email/password authentication, account/theme settings, three role workspaces, routes/stops and map previews, buses/drivers and assignments, shifts/GPS, driver's live map, automatic return, Socket.IO reconnect and snapshot recovery, passenger search/details/live map/ETA, basic admin overview, public marketing presentation and basic PWA.

Removed from accessible pages, navigation, API services, server mounts/controllers/models and relevant socket handlers: bookings and confirmation, seat selection/availability/occupancy, payments, My Trips, driver bookings and passenger pickup markers, Women Safety/tracking links, trust score, route alerts, reports, advanced analytics and Google sign-in. Removed google-auth-library and recharts dependencies. Phase 2 REST URLs and frontend routes return 404 in automated checks.

Advanced offline queue/synchronization and persistent transit snapshots were removed. Basic in-memory request caching, loading/retry states and connection warnings remain shared Phase 1 behavior. The data-saver compatibility hook always returns false and has no settings destination or active mode. Legacy CSS selectors and shared illustration assets are retained where removing them would unnecessarily alter the design; they expose no Phase 2 functionality. No native Android project or Phase 2 scaling infrastructure was introduced.

Obsolete browser/performance helper scripts with original-database fallbacks were removed. Google and booking setup documents were removed. Other original refinement/API reports are clearly marked historical/superseded; their past timings and claims are not this copy's evidence.

## UI and public presentation

The original global stylesheet, application icons, brand assets, font, colors/themes, surfaces, transparency, navigation components, splash, buttons and map controls are retained. Layout changes only close gaps left by removed features, including the administrator quick-action grid. Driver Home already combines shift controls; `/driver/shift` remains a redirect rather than a duplicate screen.

Passenger navigation retains Home, Live Buses, Routes and Account; driver navigation retains Home, Route, Track and Account; admin navigation retains Dashboard, Buses, Routes, Stops and Driver Management with account/settings in the existing menu. The marketing footer is absent from application pages, including public `/live-map`.

The starting copy did not contain separate Features, How It Works, Download or Help Centre page entrypoints. Existing home sections now have working anchors and Phase 1-only copy; a Help Centre section reuses existing cards. The footer links to these sections. About remains its existing page. The PWA opens the application rather than marketing.

Evidence: [before screenshots](output/phase1/before/), [final viewport screenshots](output/phase1/after/), [viewport results](output/phase1/after/results.json), [real API/browser simulation screenshots](output/phase1/browser/). Baseline captures included the original first-run theme prompt; final captures select the existing Blue theme to inspect unobstructed controls. These are visual inspection evidence, not pixel-identical comparisons of intentionally removed content.

## Architecture and version comparison

| PDF layer | Converted implementation | Result |
|---|---|---|
| Next.js / React / Leaflet / PWA / Socket.IO client | Existing frontend and shared components retained | Matches layered architecture. |
| Node / Express / REST / Socket.IO / ETA / Mongoose | Existing backend layers retained; ETA now follows road polyline | Matches architecture; no rewrite. |
| MongoDB Atlas | Independent URI/database preparation; tests use local replica set | Atlas provisioning/TLS unverified. |
| GPS PATCH interface | `PATCH /api/buses/:id/location` | Verified real HTTP. |
| Room subscription / location events | `watchBus` → `bus:<id>` → `locationUpdate`; `unwatchBus` supported | Verified with real sockets and reconnect. |
| Figure 4.4 five-second GPS | Fresh first fix immediately, then 5,000 ms cadence; no stale fix is redated | Matches target cadence while preserving safeguards; physical cadence unverified. |
| PDF Next 14 / React 18 / Node 20 | Next 16.3.5 / React 19.2.8 / local Node 24.18.0 | Working dependencies retained; no downgrade. AWS candidate build specifies Node 22, requiring staging validation. |

Disposable test MongoDB used 7.0.28. The downloaded default 8.3.16 executable did not start on this Windows 10 environment; a compatible isolated test executable was used instead. This does not select or downgrade the future Atlas deployment version. Current MongoDB platform requirements should be checked for deployment: [official platform matrix](https://www.mongodb.com/docs/community-platform-support/).

## Verification results and non-functional requirements

| Check | Result and evidence |
|---|---|
| Frontend unit/regression suite | `npm test`: **59 passed**, no failures/skips. [Saved output](output/phase1/frontend-tests.txt). Includes GPS reliability/cadence, permissions, stale telemetry, heading/follow, reconnect, splash, PWA and removed routes. |
| Backend full suite | `npm test`: **31 passed**, no failures/skips on disposable replica set. [Saved output](output/phase1/backend-tests.txt). Includes real transaction/HTTP/JWT/socket workflows and GPS race tests. |
| Backend database-free subset | `npm run test:unit`: **16 passed**; also included in full suite. |
| Browser workflow | `scripts/verify-phase1-browser.cjs`: real local APIs, MongoDB, Socket.IO and Chromium; GPS and route geometry are simulations. [Results](output/phase1/browser/results.json). |
| Production PWA | `scripts/verify-phase1-pwa.cjs`: zero Chromium installability errors, activated worker, valid icons, standalone start URL, no data caches or app marketing footer. [Results](output/phase1/pwa.json). |
| Responsive views | 18 after-conversion captures across three viewport sizes; no overflow or uncaught page error. [Results](output/phase1/after/results.json). |
| ESLint | `npm run lint`: passed. [Output](output/phase1/frontend-lint.txt). |
| Production build | `npm run build`: passed, 26 routes generated, excluded Phase 2 page routes absent. Multiple-lockfile root-inference warning remains because the initial unrelated root lockfile was preserved. |
| Whitespace integrity | `git diff --check`: passed after cleanup. |
| GPS delivery target | Local HTTP + commit + receipt by two socket clients measured 37.69 ms on the final recorded run. This is a single small-fixture sample, not a percentile/load test or mobile-network evidence. Under-500-ms field target **NOT VERIFIED**. |
| Route/bus loading | Recorded five local samples with one route and one bus: route-list median 15.23 ms, bus-list median 16.23 ms, including response parsing. Small-fixture loopback results do not establish production capacity. |
| ETA recalculation | Every accepted update runs polyline ETA before broadcast; response/socket equality checked. |
| Reconnect and last location | Real Socket.IO disconnect/reconnect/rejoin returns the saved location; frontend rejoin regression passes. |
| Invalid/stale GPS | Invalid coordinates/speed/accuracy/heading, old/future captures, duplicate/out-of-order timestamps and no-active-shift cases tested. |
| Security | bcrypt, signed/expired JWT, current server-side role/account lookup, assignment authorization and CORS allowlist tested. Both Socket.IO polling and WebSocket origin restrictions exercised. |
| HTTPS / WSS | Configuration prepared; real certificates, public origins and secure transport **NOT VERIFIED**. Loopback secure-context PWA test is not public HTTPS deployment. |
| Usability / compatibility | Existing simple driver controls, live map and responsive layouts retained; Chromium tested. Physical phones, Safari, Firefox and background behavior **NOT VERIFIED**. |
| Maintainability | Existing layered structure retained; focused ETA/GPS/database tests and workflow scripts added. Old Phase 2 tests replaced with appropriate scope/exclusion tests rather than disabling shared reliability checks. |

## Independent deployment readiness and remaining gaps

See [PHASE_1_DEPLOYMENT.md](PHASE_1_DEPLOYMENT.md). Prepared artifacts include independent environment examples, safe seed, `amplify.yml`, `buildspec.yml`, backend Procfile/nginx Socket.IO configuration and descriptive CodePipeline/CloudFront examples. Example JSON is planning material, not a validated AWS API request.

Deployment is **prepared, not completed**. No push or provisioning occurred. The copied remote still points at the original repository; create/configure the new `Smart-Safar-40-Percent` destination before any separately authorized push. Prefer a clean export/new history until copied Git history is audited for secrets.

Remaining acceptance work:

1. Select and validate the Amplify product/adapter that supports retained Next.js 16; classic Amplify Hosting configuration is only a candidate. Official AWS support differences are linked in the deployment guide.
2. Provision separate Atlas/AWS resources only with authorization; validate Node 22, TLS, HTTPS/WSS, CORS, origin forwarding and independent secrets in staging.
3. Install and launch the PWA on physical Android/iOS devices; check standalone navigation, icon/splash, permission recovery and background behavior.
4. Conduct a real route run to validate five-second fixes, terminal geofence, road-provider geometry, ETA accuracy, reconnect/stale presentation and end-to-end latency over normal mobile networks.
5. Exercise Safari/Firefox and realistic fleet/load sizes. No official percentage, production readiness guarantee, or real-world latency claim is inferred from these local tests.

## Modified files

The following working-tree change list is generated from Git, including new implementation/documentation files. The unrelated initial root lockfile is excluded. Evidence under `output/` is intentionally ignored by Git.

```text
M	ABOUT_PAGE_ENHANCEMENT_REPORT.md
M	DRIVER_DASHBOARD_REFINEMENT_REPORT.md
M	DRIVER_PANEL_REFINEMENT.md
M	FOOTER_REFINEMENT_REPORT.md
M	GPS_LATENCY_DIAGNOSIS_REPORT.md
M	LIVE_BUSES_MOBILE_REFINEMENT.md
M	QA_STAGE1_REPORT.md
M	QA_STAGE2_REPORT.md
M	README.md
M	SMART_SAFAR_UI_SEO_REFINEMENT_REPORT.md
D	backend/BOOKING_PAYMENT_LOCATION_API.md
M	backend/DRIVER_MANAGEMENT_API.md
D	backend/GOOGLE_AUTH_SETUP.md
M	backend/PHASE1_PERFORMANCE_REPORT.md
M	backend/PHASE2_RENDERING_REPORT.md
M	backend/SHIFT_API.md
M	backend/package-lock.json
M	backend/package.json
D	backend/scripts/check-phase2-browser.js
D	backend/scripts/check-phase3-browser.js
D	backend/scripts/measure-phase1.js
M	backend/src/config/db.js
M	backend/src/controllers/adminController.js
M	backend/src/controllers/authController.js
D	backend/src/controllers/bookingController.js
M	backend/src/controllers/busController.js
M	backend/src/controllers/dashboardController.js
D	backend/src/controllers/reportController.js
D	backend/src/controllers/routeAlertController.js
M	backend/src/controllers/routeController.js
D	backend/src/controllers/safetyController.js
M	backend/src/controllers/shiftController.js
D	backend/src/models/Booking.js
M	backend/src/models/Bus.js
D	backend/src/models/Report.js
M	backend/src/models/Route.js
D	backend/src/models/RouteAlert.js
D	backend/src/models/SafetySession.js
M	backend/src/models/Shift.js
M	backend/src/models/User.js
M	backend/src/routes/adminRoutes.js
M	backend/src/routes/authRoutes.js
D	backend/src/routes/bookingRoutes.js
M	backend/src/routes/busRoutes.js
D	backend/src/routes/reportRoutes.js
D	backend/src/routes/routeAlertRoutes.js
D	backend/src/routes/safetyRoutes.js
M	backend/src/server.js
D	backend/src/services/bookingService.js
M	backend/src/services/busAssignmentService.js
M	backend/src/services/dashboardService.js
D	backend/src/services/paymentService.js
D	backend/src/services/seatService.js
M	backend/src/services/shiftService.js
M	backend/src/utils/generateToken.js
M	backend/src/utils/gps.js
M	backend/test/dashboard.test.js
D	backend/test/driver-management.test.js
M	backend/test/gps-reliability.test.js
M	backend/test/performance.test.js
D	backend/test/seat-management.test.js
M	frontend/.gitignore
M	frontend/DRIVER_MANAGEMENT_BACKEND_GAPS.md
M	frontend/PHASE3_CACHE_REPORT.md
M	frontend/README.md
M	frontend/ROUTE_MAP_SHIFT_DEBUG.md
M	frontend/next.config.mjs
M	frontend/package-lock.json
M	frontend/package.json
M	frontend/public/service-worker.js
M	frontend/src/app/about/page.js
D	frontend/src/app/admin/alerts/page.js
M	frontend/src/app/admin/dashboard/page.js
D	frontend/src/app/admin/reports/page.js
D	frontend/src/app/booking/[id]/confirmation/page.js
D	frontend/src/app/booking/[id]/seat/page.js
D	frontend/src/app/booking/layout.js
D	frontend/src/app/booking/page.js
D	frontend/src/app/driver/seats/page.js
M	frontend/src/app/layout.js
M	frontend/src/app/manifest.js
D	frontend/src/app/my-trips/layout.js
D	frontend/src/app/my-trips/page.js
M	frontend/src/app/profile/page.js
D	frontend/src/app/reports/layout.js
D	frontend/src/app/reports/page.js
M	frontend/src/app/robots.js
D	frontend/src/app/safety/layout.js
D	frontend/src/app/safety/page.js
D	frontend/src/app/safety/track/[token]/page.js
D	frontend/src/app/safety/track/layout.js
D	frontend/src/app/settings/data-saver/page.js
M	frontend/src/components/admin/AdminDashboardPage.jsx
M	frontend/src/components/admin/AdminOverviewCards.jsx
D	frontend/src/components/admin/AnalyticsSection.jsx
M	frontend/src/components/admin/LiveTransitPanel.jsx
M	frontend/src/components/admin/QuickActions.jsx
D	frontend/src/components/admin/ReportsWidget.jsx
M	frontend/src/components/admin/buses/AddBusModal.jsx
M	frontend/src/components/admin/buses/BusTable.jsx
M	frontend/src/components/admin/buses/DeleteBusModal.jsx
M	frontend/src/components/admin/buses/EditBusModal.jsx
M	frontend/src/components/admin/routes/AddRouteModal.jsx
M	frontend/src/components/admin/routes/EditRouteModal.jsx
D	frontend/src/components/auth/GoogleSignIn.jsx
M	frontend/src/components/auth/LoginPage.jsx
M	frontend/src/components/auth/RegisterPage.jsx
D	frontend/src/components/booking/BookingPage.jsx
D	frontend/src/components/booking/BookingProgress.jsx
D	frontend/src/components/booking/ConfirmationPage.jsx
D	frontend/src/components/booking/MyTripsPage.jsx
D	frontend/src/components/booking/SeatSelectionPage.jsx
M	frontend/src/components/bus/BusCard.jsx
M	frontend/src/components/bus/BusDetailsPage.jsx
M	frontend/src/components/common/CacheStatus.jsx
M	frontend/src/components/common/CardBackdrop.jsx
D	frontend/src/components/common/DataSaverControl.jsx
M	frontend/src/components/common/SmartLink.jsx
M	frontend/src/components/driver/DriverDashboardPage.jsx
M	frontend/src/components/driver/DriverMap.jsx
D	frontend/src/components/driver/DriverPassengerPanel.jsx
D	frontend/src/components/driver/DriverSeatControl.jsx
M	frontend/src/components/driver/DriverStatusCard.jsx
M	frontend/src/components/home/CommuterHome.jsx
M	frontend/src/components/home/HomePage.jsx
M	frontend/src/components/live-map/LiveMapPage.jsx
M	frontend/src/components/map/BusDetailsPanel.jsx
M	frontend/src/components/map/BusMarker.jsx
M	frontend/src/components/map/MapShell.jsx
D	frontend/src/components/map/PassengerMarker.jsx
M	frontend/src/components/navigation/AppExperience.jsx
M	frontend/src/components/navigation/Footer.jsx
M	frontend/src/components/providers/TransitProvider.jsx
M	frontend/src/components/pwa/PwaSupport.jsx
M	frontend/src/components/route/RouteCard.jsx
M	frontend/src/components/route/RouteDetailsPage.jsx
M	frontend/src/components/routes/RoutesPage.jsx
M	frontend/src/components/settings/SettingsScreen.jsx
M	frontend/src/config/api.js
M	frontend/src/hooks/useDataSaver.js
M	frontend/src/hooks/useDriverLocation.js
M	frontend/src/hooks/useLiveBuses.js
M	frontend/src/hooks/useTelemetryNow.js
M	frontend/src/lib/api/axios.js
M	frontend/src/lib/auth/token.js
D	frontend/src/lib/data/homeData.js
M	frontend/src/lib/live-map/liveBusSearch.js
M	frontend/src/lib/live-map/liveMapStorage.js
D	frontend/src/lib/offline/bookingQueue.js
M	frontend/src/lib/query/transitQueries.js
M	frontend/src/lib/socket/socket.js
M	frontend/src/lib/transit/format.js
M	frontend/src/services/adminService.js
D	frontend/src/services/alertService.js
M	frontend/src/services/authService.js
D	frontend/src/services/bookingService.js
M	frontend/src/services/busService.js
D	frontend/src/services/reportService.js
D	frontend/src/services/safetyService.js
M	frontend/test/driver-dashboard.test.cjs
M	frontend/test/driver-gps.test.cjs
M	frontend/test/footer.test.cjs
M	frontend/test/phase3-cache.test.cjs
M	frontend/test/pwa-startup.test.cjs
A (untracked)	.gitignore
A (untracked)	PHASE_1_40_PERCENT_COMPLIANCE.md
A (untracked)	PHASE_1_DEPLOYMENT.md
A (untracked)	PHASE_1_FEATURE_INVENTORY.md
A (untracked)	amplify.yml
A (untracked)	backend/.env.example
A (untracked)	backend/.platform/nginx/conf.d/elasticbeanstalk/01_socketio.conf
A (untracked)	backend/Procfile
A (untracked)	backend/scripts/seed-phase1.js
A (untracked)	backend/src/utils/routeDistance.js
A (untracked)	backend/test/phase1-unit.test.js
A (untracked)	backend/test/phase1-workflow.test.js
A (untracked)	buildspec.yml
A (untracked)	deployment/cloudfront-behaviors.example.json
A (untracked)	deployment/codepipeline.example.json
A (untracked)	frontend/.env.example
A (untracked)	scripts/verify-phase1-browser.cjs
A (untracked)	scripts/verify-phase1-pwa.cjs
```


