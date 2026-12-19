# Smart Safar | Demo decision, 19 December 2026

**Ready for a supervised local rehearsal. Field and hosted sign-off pending.** Twelve confirmed issues passed replacement regressions. B13 passed 12 local recoveries but its original intermittent cause remains uncertain. Three consecutive simulated journeys passed. Do not represent this evidence as actual vehicle tracking.

## Two-phone acceptance checklist

1. On an authorized HTTPS test deployment use an Android Chrome driver phone and an iPhone Safari passenger phone. Keep a separate admin browser open. Confirm the isolated Phase 1 data source and an assigned off-duty test bus. Keep the vehicle operator free from phone interaction.
2. Install and reopen the PWA where supported. Check sign-in, theme, keyboard, scrolling, route preview, stop order and marker visibility in portrait and landscape. Exercise denial once, check no prompt loop, restore precise location and retry outdoors.
3. Start the shift with the driver screen awake. Record first-fix time, accuracy and both dashboard counts before GPS. Check that guest home and passenger route detail show readable stop names and no private driver data.
4. With a passenger operating the device, travel a known route. Compare measured upload gaps to five seconds while moving. Record passenger marker lag, ETA at successive stops, one missed stop and the independent return path. Check one terminal transition. Compare predicted with actual arrivals.
5. While stationary disconnect for over 30 seconds. Confirm stale status and no live ETA. Switch Wi-Fi to cellular and back, including a weak coverage interval. Check new capture time, one watch, one marker, correct shift and resumed motion. Repeat after screen lock and foreground return. Mobile browsers may suspend background tracking.
6. End the shift, confirm both maps clear and totals decrease, reload and restart. Repeat across devices. Retain redacted timings and screenshots. If recovery fails, record permission, visibility, network, last fix, HTTP status and socket state separately. Use labeled local replay evidence if the network fails.

## Release and rollback

No deployment, push, seed edit or production access was performed. No data migration or index creation is required. Accuracy and arrival metadata are optional. Confirm transaction support and review existing orphan references and duplicate route/order combinations read-only before release. Resolve conflicts only through a separately authorized migration. Never reseed to roll back.

After authorization, back up the isolated environment, configure server-only secrets, allowed origins, HTTPS API and WSS endpoints, and build the matching frontend. Release the compatible API before the client. Smoke-test auth, public privacy, sockets, cache refresh and service worker activation. Complete the phone checklist before sign-off. If verification fails, pause new shifts, let active shifts finish safely and restore matching known-good artifacts and configuration. Keep the public privacy guard in place or restrict access until fixed. Recheck role separation and counts.

## Evidence and change index

- QA_13_ISSUES_FIX_REPORT.md covers causes, cases, risks and source files.
- QA_REGRESSION_RESULTS.md covers commands, totals and screenshot comparisons.
- GPS_ETA_RETEST_REPORT.md covers timing, simulated trips and measurement limits.
- PHASE1_REQUIREMENTS_REVALIDATION.md maps all requirements and use cases.
- FINAL_DEMO_READINESS.md records this decision. Local evidence is under output/qa-remediation/. QA source documents remain outside Git.
