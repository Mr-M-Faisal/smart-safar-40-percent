# Phase 1 requirements | 19 December 2026

Scope follows FYP 40 Percent and the supplied 40 Percent Review. The historical QA result was 17 full, 6 partial and 7 failed. This assessment uses controlled local evidence. Fully verified means the specified local behavior was exercised. Partial identifies remaining coverage. No field or deployment certification is implied.

**24 fully verified, 5 partially verified, 1 blocked, 0 failed, 0 not tested.** Evidence keys refer to release tests, release-browser, paced1 through paced3, reconnect, simulation, final-timing and preview-frame under output/qa-remediation/. See QA_REGRESSION_RESULTS.md for commands.

|FR|Status|Implementation and evidence|
|---|---|---|
|01|Fully verified|Registration fields and validation in authentication workflow tests.|
|02|Fully verified|Login issued signed JWTs used for protected journey requests.|
|03|Fully verified|Admin, driver and commuter sessions exercised with role checks.|
|04|Fully verified|User password hashing and login comparison covered by backend authentication checks.|
|05|Fully verified|API authorization and browser driver denial on admin pages. Public fleet privacy covered by B11.|
|06|Fully verified|Route CRUD, invalid edits and active shift conflicts in backend workflows.|
|07|Fully verified|Stop CRUD, parent validation and coordinate checks in API regressions.|
|08|Fully verified|Ordered stops and concurrent duplicate rejection in route guard tests.|
|09|Fully verified|Preview road and endpoint bounds at five widths plus fallback checks.|
|10|Fully verified|Bus management API workflows and browser fleet setup.|
|11|Fully verified|Driver account management tests and authenticated journey login.|
|12|Fully verified|Assigned driver, route and bus exercised through shift start.|
|13|Fully verified|Browser Start Shift confirmed and persisted.|
|14|Partially verified|32 successful moving uploads near five seconds. Physical provider cadence outstanding.|
|15|Fully verified|Backend rejects unauthorized and outside-shift fixes.|
|16|Fully verified|Terminal switched persisted shift and bus direction on three journeys.|
|17|Fully verified|End Shift removed both map markers without refresh.|
|18|Fully verified|Per-bus Socket.IO subscription and isolation tests.|
|19|Fully verified|32 accepted moving fixes matched passenger frames.|
|20|Partially verified|Passenger marker moved in Chrome. Real ride and mobile rendering still pending.|
|21|Fully verified|Strict 30-second boundary fixtures and stale reconnect checks.|
|22|Fully verified|Public list, search and route detail browser runs.|
|23|Fully verified|Ordered route stops and public bus detail responses checked.|
|24|Partially verified|221 next-stop predictions compared. Separate predictions for every downstream stop and field accuracy remain unverified.|
|25|Fully verified|Changing estimates delivered during journeys and checked against API and socket calculations.|
|26|Fully verified|Two dashboards agreed over five shift totals without requiring GPS.|
|27|Fully verified|Admin marker movement and removal in browser workflow, concurrent driver recovery in reconnect suite.|
|28|Partially verified|Service worker activated and browser installability checks passed. Phone install and relaunch pending.|
|29|Partially verified|588 browser combinations per pass. Physical viewports and touch pending.|
|30|Blocked|Historical HTTPS evidence predates these changes. No deployment authorized for this build.|

|Use case|Status|Evidence|
|---|---|---|
|UC01 Registration and login|Fully verified|Authentication tests and role sessions.|
|UC02 Routes and stops|Fully verified|Route guards, order and preview regressions.|
|UC03 Fleet and drivers|Fully verified|Protected assignment and management workflows.|
|UC04 Start and report GPS|Partially verified|Browser shift and cadence passed. Phone sensors pending.|
|UC05 Return and end|Fully verified|Three paced journeys and map removal.|
|UC06 Browse transit|Fully verified|Guest and commuter route and stop views.|
|UC07 Live bus and ETA|Partially verified|Passenger movement and estimates simulated. Field accuracy pending.|
|UC08 Dashboard|Fully verified|Concurrent shift counts and live map checks.|

Six use cases fully verified and two partially verified. None failed, blocked or untested.
