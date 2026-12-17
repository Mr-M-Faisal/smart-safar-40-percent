# Faisalabad Phase 1 demo seed report

17 December 2026

All ten routes and the commuter batch committed to smart_safar_40_percent after a zero-write dry run. MongoDB verification passed for all eleven transactions. The original administrator and commuter were preserved. All admins share the fleet and route data. DNS resolved, but one Atlas node timed out during TLS probing. The seed connected over IPv4 after retrying with longer timeouts. No access rules or certificate checks changed.

| Collection or role | Before | After |
| --- | ---: | ---: |
| Route | 0 | 10 |
| Stop | 0 | 86 |
| RouteStop | 0 | 88 |
| Bus | 0 | 30 |
| Driver | 0 | 30 |
| Commuter | 1 | 11 |
| Admin | 1 | 1 |
| User | 2 | 42 |
| Shift | 0 | 0 |

| Route | Corridor | Stop assignments | OSRM outbound / return | Database result |
| --- | --- | ---: | --- | --- |
| FSD-DEMO-01 | GTS Chowk to Jaranwala | 9 | 35.49 / 35.35 km | Verified |
| FSD-DEMO-02 | Railway Station to Samundri | 9 | 43.95 / 43.46 km | Verified |
| FSD-DEMO-03 | Abdullahpur to Khurrianwala | 8 | 20.36 / 21.08 km | Verified |
| FSD-DEMO-04 | General Bus Stand to Chak Jhumra | 9 | 19.57 / 19.70 km | Verified |
| FSD-DEMO-05 | Clock Tower to Samanabad | 8 | 4.53 / 4.20 km | Verified |
| FSD-DEMO-06 | D Ground to University of Agriculture | 9 | 6.29 / 6.61 km | Verified |
| FSD-DEMO-07 | Millat Chowk to Nishatabad | 9 | 3.97 / 4.71 km | Verified |
| FSD-DEMO-08 | GTS Chowk to Manawala | 9 | 9.10 / 8.90 km | Verified |
| FSD-DEMO-09 | Jhang Bazaar to Faisalabad Airport | 9 | 13.17 / 13.00 km | Verified |
| FSD-DEMO-10 | Abdullahpur to Makkuana | 9 | 11.61 / 12.13 km | Verified |

The dataset contains 86 distinct stop locations and 88 assignments. GTS Chowk and Abdullahpur are each shared by two routes. Three idle buses and three dedicated drivers are assigned to each route. The stop placements are synthetic FYP demonstration points sampled from road lines. They are not public boarding recommendations or a claim of official transit service.

The stop sampler fetches outbound and return lines independently using the FOSSGIS OSRM driving profile. Intermediate stops follow the outbound road sequence. All 88 assignments are within 45 metres of both independently routed road lines. No GPS events or shifts are created by this work. General Bus Stand uses the mapped Lari Adda bus station, and the airport route uses the mapped passenger terminal. Geocoding and a published coordinate table supplied the landmark anchors. Some search results referred to other cities and were discarded. Intermediate positions use descriptive demo labels rather than unverified landmark names.

Sources and attribution: [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [FOSSGIS OSRM](https://routing.openstreetmap.de/about.html), [fix the map](https://www.openstreetmap.org/fixthemap), [Faisalabad coordinate study](https://asianpubs.org/index.php/ajchem/article/download/9684/9671/9715#page=2), [Lari Adda](https://www.openstreetmap.org/node/5273603416), [airport terminal](https://www.openstreetmap.org/way/73077232). Raw routing responses, selected anchors and generated geometry are cached under `output/faisalabad/`.

The seeder accepts only the allowlisted database and cluster from the ignored backend environment file. Unique deterministic IDs and existing-record checks protect reruns. Apply uses one transaction per corridor and one separate transaction for commuters. Existing accounts are excluded from updates. No original database, deployment, git remote, or UI was modified.

- Locally validated 10 Route, 86 Stop, 88 RouteStop, 40 User and 30 Bus documents through the existing Mongoose models.
- MongoDB checks passed for unique keys, stop coordinates and order, both road geometries, reciprocal driver assignments, idle buses and all 40 generated account passwords.
- Chromium rendered the route detail, ordered stop list, and Leaflet road line for all 10 corridors using the cached geographic fixtures. Each view had zero bus markers. The live database browser test confirmed the route list using a temporary authenticated session for the existing admin. Driver and commuter sign-in passed. The driver saw the assigned bus and the commuter saw ordered stops, a route line and no live buses. The admin password was not tested.
- The Git-ignored `output/faisalabad/demo-credentials.json` contains the 40 generated logins only.

To repeat dry run, apply and verify using one connection, run `node backend/scripts/seedFaisalabad.js execute` from the project root. Corresponding npm dry/apply/verify commands remain available under `backend`. To regenerate the road-based dataset from the cached anchor and OSRM files, run `node backend/scripts/sampleFaisalabadStops.js --refresh`.
