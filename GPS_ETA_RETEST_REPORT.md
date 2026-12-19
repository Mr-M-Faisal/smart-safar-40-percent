# Smart Safar GPS and ETA retest

19 December 2026 | Local Chromium, Next production build, Express, Socket.IO, disposable single-node MongoDB replica set. All movement was simulated. Evidence paths below are relative to output/qa-remediation.

## Moving GPS

The first candidate still delivered 19 fixes in a 185-change exercise. Its first 18 gaps were approximately ten seconds. Four browser requests lacked a completed response even though the server emitted the fixes. The isolated browser probe (watch-diagnostic.log) recorded code 2 immediately followed by a good reading on every one of 12 changes. Clearing the watcher on the error discarded the succeeding callback and aborted uploads. The original implementation also gated draining on both a five-second interval and time since dispatch, so an offset could cost another interval. The final hook uses one dispatch deadline, keeps the watch through transient errors, coalesces to the newest accepted reading, and ignores captures predating shift start. Denial still stops acquisition. No timestamp is regenerated.

| Measurement | Samples | Min | Mean | Median | P95 | Max |
|---|---:|---:|---:|---:|---:|---:|
| Full app dispatch gap, ms |31|4942|5006.06|5005|5069|5076|
| Isolated hook, 1 Hz input, ms |31|5000|5001.42|5001|5005|5007|
| Callback to dispatch, ms |32|7|526.13|910|1011|1048|
| HTTP request to response headers, ms |32|27|58.84|50.5|110|244|
| Bus save inside transaction, ms |32|1.26|3.15|2.67|6.21|16.16|
| Server emit to observed passenger frame, ms |32|2|6.13|3|14|85|
| Dispatch to observed passenger frame, ms |32|23|54.97|45.5|99|243|
| Passenger ETA GET including HTTP, ms |221|7.61|20.68|21.04|29.84|36.15|

The full application sent 32 updates, all HTTP 200, zero rejected. First simulated callback arrived 1 ms after watch registration. This does not measure hardware acquisition. Browser and Node used the same host clock. Save time excludes transaction commit. The final idle event repeats the last capture timestamp and was excluded by matching the first 32 active frames in order. All 32 arrived within 500 ms locally. The passenger DOM observer recorded 19 distinct marker transform changes. Small movements can stay on one pixel. Nearest-frame offsets ranged from -3 to 322 ms, median 1 ms. Browser DOM callbacks can precede Playwright's observation of a frame. This is an approximate observation, not precise paint latency. See timing, cadence, final-timing and metrics.json.

## Recovery and journeys

Three drivers on two routes each disconnected four times for 33 seconds. All 12 retained their shifts, went stale, restored the same coordinates with a new timestamp and matched the database, passenger frame and single fresh marker within 234 to 866 ms (median 530 ms). Each saved fix was under 15 seconds old. Motion resumed and no bus remained after end. Two admins agreed on 0 -> 1 -> 2 -> 1 -> 0 before GPS. See reconnect/results.json. The historical intermittent failure has no proven single cause.

Three consecutive runs in paced1, paced2 and paced3 each used an independent database, API logins, route and driver assignment, a distinct inbound fixture, passenger search, actual shift buttons, live guest label, two maps, skipped stop, stale ETA check, reconnection, both terminals, shift end, reload and restart. Each had nine successful GPS requests. Stationary recovery took 985, 121 and 503 ms respectively. The harness used test-only stored lines, not an external routing service. Initial failures are retained. The alternate port in ride1 was outside the frontend connection policy. Journey1 received a pre-shift 422. Final-ride1 captured a large displacement too quickly for the speed guard. The paced runs wait at least 4.4 seconds between captures, leaving the guard intact.

## ETA comparison

The historical harness was absent. Simulation/results.json contains a replacement set of 221 accepted updates with stops at 0, 2, 4 and 6 km, a 0.5 km northward return detour, rolling speeds, zeroes and omissions. There were 211 exact matches and ten nearest-tenth ties, zero unjustified mismatches. PATCH, passenger GET and the subscribed event agreed on direction, current and next stop, distance, ETA and terminal flag. Database direction, target index and five-reading speed history were checked. The reference uses decimal half-up tenths. Allow either adjacent tenth only within 0.05 minute of the raw estimate and 0.0051 km of road distance. Wrong stops and missing predictions always fail. The historical 14 differences cannot be individually matched without their original inputs.

Baseline-eta and candidate-eta replay the separate equatorial A to D fixture with controlled 29-second previous-fix intervals. At 0.012 the new target C is 0.89 km away, ETA 1.8 min. At 0.0199 D is 1.12 km away, ETA 2.2 min. Both previously returned B with no ETA. D switches once to return. The reverse gap now targets B, then A, ending at zero with terminal reached. Conservative passage requires plausible forward chainage on a nonambiguous leg. A gap over five minutes, accuracy worse than 50 m or ambiguous overlaps can delay recovery. A skipped stop never counts as a confirmed arrival.

FR-21 uses age strictly below 30,000 ms for display. Incoming fix acceptance remains separate. Timers may repaint slightly after the threshold. No physical-device, background tracking, battery or production network claim is made.
