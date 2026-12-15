# Phase 1 conversion inventory

Source: complete 41-page `FYP 40 Percent.pdf`, sections 1.5, 3.3, 3.5, 3.6, Table 3.12 and Chapter 4. Figures 4.2, 4.4, 4.5, 4.7 and 4.8 were rendered and inspected.

## Workspace boundary

The university copy is `D:/BS SE/FYP PROJECT/40 percent/Smart-Public-Transit-Tracking-System`. It is a regular directory, not a link. Git reports this exact root. The original remote is still configured; no push, deployment, original-project edits or original-database access is authorized. Initial Git status contained an untracked root `package-lock.json`, which is retained.

## Retain and verify

| Module | Existing implementation | Conversion work |
|---|---|---|
| FR-01–05 authentication | User, auth controller/middleware, protected role pages | Keep bcrypt/JWT; remove Google; keep commuter as passenger role identifier |
| FR-06–09 routes/stops | Route, Stop, RouteStop, road geometry service, admin forms/map previews | Retain road geometry and shared stop assignments; add route number |
| FR-10–12 fleet/drivers | Bus, driver controller, transactional assignments | Remove seats and booking dependencies; protect active-shift assignments |
| FR-13–17 shifts/GPS | Shift, GPS validator, driver location hook, latest-fix slot | Automatic return; explicit five-second uploads; retain reliability safeguards |
| FR-18–21 real time | watchBus/locationUpdate, live maps, stale checks | Restore latest location on subscription/reconnect; remove booking socket rooms |
| FR-22–25 browsing/ETA | Public routes/buses, next-stop calculation | Replace straight-line ETA distance with directional polyline distance |
| FR-26–27 admin | Overview, fleet panel and Leaflet map | Remove analytics, reports, occupancy; show active shifts |
| FR-28–30 PWA/deployment | Manifest, icons, splash, install UI | Basic worker only; independent deployment preparation; no deployment |

## Remove across layers

| Phase 2 module | Surfaces found |
|---|---|
| Booking/payment/seat selection | app/booking, app/my-trips, booking components/service, backend booking routes/controller/service/model, payment service |
| Seat management | DriverSeatControl, driver/seats, bus admin forms/table, seat API routes/controller/service, Bus seat fields, socket occupancy/seat events |
| Driver booking/pickup | DriverPassengerPanel, PassengerMarker, driver booking socket rooms, passenger location events and shift cleanup queries |
| Safety/trust | app/safety, safety service/routes/controller/model, Bus trust fields, marketing copy |
| Alerts/reports/analytics | app/reports, admin alerts/reports, notification panel, route alert calls, dashboard services/widgets, report/alert models |
| Google sign-in | Auth component, auth API route/controller, Google library and User fields |
| Offline synchronization/data saver | Service worker caches, IndexedDB transit snapshots, booking queue, query persistence, data-saver settings/control/hook |
| Native Android/scaling extras | No native app, Redis adapter or WAF provisioning found in source inventory |

Existing CSS, branding, icon assets, transitions, typography, responsive breakpoints and map controls are retained. Removed modules remain recoverable in copied Git history, not as exposed application routes.

## Document differences requiring explicit reporting

- Figure 4.2 contains Google, booking and report controls inconsistent with section 1.5.2. Written scope and the user's explicit exclusions govern functionality; screenshots guide visual preservation.
- Existing Next.js 16.3.5 / React 19.2.8 differ from PDF Next.js 14 / React 18. No downgrade requested or performed.
- Existing role value `commuter` corresponds to passenger; `admin` corresponds to administrator.
- Existing geometry is directional Leaflet coordinate arrays, not a renamed GeoJSON field. Preserve those working fields.
- Existing Shift `status` is the active flag, `startedAt`/`endedAt` are timestamps; retain those names.
- Existing GPS was callback-driven, return was manual and ETA used straight-line distance. These require implementation changes, not a compliance claim.
- FR-30 explicitly requires actual deployment. Configuration preparation alone cannot pass it; deployment is withheld under the user's instruction.
