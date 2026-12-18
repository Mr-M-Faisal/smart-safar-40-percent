<a id="top"></a>
<p align="center">
  <a href="https://main.d6qjwkd8cjbfb.amplifyapp.com/"><img src="./route.svg" width="100%" alt="Smart Safar - Real-time public transit tracking"></a>
</p>

<p align="center">
  <img src="./docs/readme/status/project.svg" alt="Smart Safar · Final Year Project"> <img src="./docs/readme/status/phase.svg" alt="Phase 1 · 40% Milestone"><br>
  <img src="./docs/readme/status/cloud.svg" alt="AWS · JavaScript"> <img src="./docs/readme/status/data.svg" alt="MongoDB · Socket.IO">
</p>

<p align="center">
  <a href="https://main.d6qjwkd8cjbfb.amplifyapp.com/"><img src="./docs/readme/actions/live.svg" alt="Open Live Application"></a>
  <a href="#project-highlights"><img src="./docs/readme/actions/features.svg" alt="Explore Features"></a>
  <a href="#aws-cloud-architecture"><img src="./docs/readme/actions/aws.svg" alt="AWS Architecture"></a>
  <a href="#getting-started"><img src="./docs/readme/actions/install.svg" alt="Installation Guide"></a>
  <a href="#development-team"><img src="./docs/readme/actions/team.svg" alt="Development Team"></a>
</p>

**Quick navigation** · [Modules](#core-system-modules) · [Preview](#application-preview) · [Tracking](#how-smart-safar-works) · [Demo trip](#live-demo-trip) · [Stack](#technology-stack) · [Pipeline](#cicd-deployment-pipeline) · [Configuration](#environment-configuration) · [Testing](#testing-and-quality-assurance) · [Roadmap](#development-roadmap)

## Project overview

**Where is my bus, and when will it reach my stop?** Smart Safar helps passengers in Faisalabad answer both questions. A driver shares GPS readings from a phone during an authorized shift. Passengers can follow the bus without signing in, and administrators manage the routes, vehicles and assignments behind the map.

| Project | Smart Safar – Smart Public Transit Tracking System |
| --- | --- |
| Type | BS Software Engineering Final Year Project |
| University | NUML Faisalabad |
| Phase | Phase 1 · 40% FYP evaluation |
| Status | In development · Initial tracking milestone |
| City | Faisalabad, Pakistan |
| Hosting | AWS Amplify and Elastic Beanstalk |
| Live application | [Open the Phase 1 site](https://main.d6qjwkd8cjbfb.amplifyapp.com/) |

## Project highlights

| Passenger experience | Fleet operations |
| --- | --- |
| ⌖ Find a route or stop before leaving | ◉ Share GPS from a phone without a dedicated tracker |
| ↗ Follow a moving bus via Socket.IO | ⏱ Limit reporting to an active driver shift |
| ◷ Check the next arrival when data permits | ⇄ Switch direction at the terminal |

## Core system modules

<p align="center">
  <img src="./docs/readme/modules/passenger.svg" width="254" alt="Passenger — find routes and stops, track live buses and check arrivals">
  <img src="./docs/readme/modules/driver.svg" width="254" alt="Driver — review assignments, start and end shifts, share GPS">
  <img src="./docs/readme/modules/admin.svg" width="254" alt="Administrator — manage buses and drivers, edit routes and stops, assign drivers">
</p>

## Application preview

<p align="center">
  <a href="./docs/readme/screenshots/about.webp"><img src="./docs/readme/screenshots/about-preview.svg" width="380" alt="About Smart Safar — public introduction and route links"></a>
  <a href="./docs/readme/screenshots/login.webp"><img src="./docs/readme/screenshots/login-preview.svg" width="380" alt="Account sign-in — email and password form with public browsing option"></a>
</p>

Select either view to open the full capture. The [route directory](https://main.d6qjwkd8cjbfb.amplifyapp.com/routes) and [live map](https://main.d6qjwkd8cjbfb.amplifyapp.com/live-map) are public.

## How Smart Safar works

~~~mermaid
flowchart TD
  A[Driver signs in and starts an assigned shift] --> B[Phone captures GPS]
  B --> C{API checks driver, shift and fix}
  C -->|Invalid| D[Reject update]
  C -->|Valid| E[Save latest position in MongoDB]
  E --> F[Socket.IO sends locationUpdate]
  F --> G[Passenger map updates position and ETA when available]
  G -->|Next reading| B
  G -->|Driver ends shift| H[Remove bus from live map]
~~~

<details>
<summary><strong>GPS timing, validation, reconnects and arrival estimates</strong></summary>

- The [driver hook](frontend/src/hooks/useDriverLocation.js) sends the first fresh fix immediately, then targets a **five-second** upload interval. It keeps the newest usable reading while an upload is in flight. Browser permissions and background throttling can interrupt updates.
- The [API](backend/src/controllers/busController.js) checks the assigned driver, active shift and location quality. It rejects readings that predate the shift or an accepted fix. After saving, it sends `locationUpdate` to viewers following the bus.
- The [map](frontend/src/lib/transit/liveTelemetry.js) marks readings older than **30 seconds** as stale. On reconnect the [socket client](frontend/src/lib/socket/socket.js) sends `watchBus` again for each subscription to recover the saved position.
- [OSRM routing](backend/src/services/routeGeometryService.js) computes outbound and return paths separately. One-way streets can change the return journey. Next-stop estimates use remaining road distance and recent speeds. Insufficient geometry or speed data can leave the estimate unavailable.

</details>

## Live demo trip

**Clock Tower → Railway Station** · Bus `DEMO-111` · Route `DEMO-01`

> **An empty map can be normal.** The local demo creates an assigned bus without an active shift or simulated traffic. The public site has separate data. A vehicle needs a reporting driver and a fresh GPS fix to appear.

1. **Prepare a local database.** Follow [Getting started](#getting-started) with an empty development database. Double-check both database settings. Temporarily add `PHASE1_SEED_CONFIRM=independent-university-database` to `backend/.env`.
2. **Create the trip.** From the repository root run `npm run seed:demo --prefix backend` once. The [seed script](backend/scripts/seed-phase1.js) refuses nonempty databases. Save the generated password privately and remove the confirmation setting. It creates two stops, three test accounts and the assigned bus.
3. **Open two sessions.** Find `DEMO-01` in [local routes](http://localhost:3000/routes) and open the [passenger map](http://localhost:3000/live-map). In a separate browser session sign in using the generated driver account.
4. **Start the shift.** Use the browser’s location simulator with the Clock Tower fixture from the seed script. Grant location access, start the shift and wait for the first accepted reading.
5. **Follow the bus.** Move the simulated position along the route toward Railway Station. Watch the marker and next-stop estimate. At the terminal, check that the direction changes automatically.
6. **End the shift.** Confirm the bus disappears from the passenger map without refreshing.

## Technology stack

| Layer | Components |
| --- | --- |
| <img src="https://skillicons.dev/icons?i=react" width="24" alt="React"> Web | Next.js 16, React 19, JavaScript, Tailwind CSS 4 |
| <img src="https://skillicons.dev/icons?i=nodejs" width="24" alt="Node.js"> API | Node.js, Express 5, REST, Socket.IO, JWT |
| <img src="https://skillicons.dev/icons?i=mongodb" width="24" alt="MongoDB"> Data | MongoDB, Mongoose, MongoDB Atlas |
| ⌖ Maps | Browser Geolocation API, GPS, Leaflet, React Leaflet, OpenStreetMap, OSRM |
| <img src="https://skillicons.dev/icons?i=aws" width="24" alt="AWS"> Cloud | AWS Amplify, Elastic Beanstalk, CloudFront |
| <img src="https://skillicons.dev/icons?i=git" width="24" alt="Git"> Delivery | Git, GitHub, npm, CodePipeline, CodeBuild |

## AWS cloud architecture

<img src="./aws.svg" width="100%" alt="Smart Safar AWS Cloud Architecture">

| Service | Role in the documented architecture |
| --- | --- |
| Amplify | Builds and hosts the Next.js frontend. |
| CloudFront | Provides HTTPS access to the API and forwards Socket.IO polling and WebSocket upgrades. |
| Elastic Beanstalk / EC2 | Runs the Node.js service on the application instance. A single instance keeps in-memory socket rooms together. |
| CodePipeline / CodeBuild | Coordinates backend releases and runs the checks that precede packaging. |
| IAM | Service roles grant AWS services the permissions needed to build and deploy. Account policies are managed outside this repository. |
| MongoDB Atlas | Hosts application data separately from AWS-managed database services. |

## CI/CD deployment pipeline

~~~mermaid
flowchart TD
  G[GitHub main] --> A[Amplify frontend build]
  A --> B[Lint, test and build Next.js]
  B --> C[Hosted frontend]
  G --> P[CodePipeline]
  P --> Q[CodeBuild checks and packages backend]
  Q --> R[Manual release approval]
  R --> S[Elastic Beanstalk]
  S --> T[Running Node.js API]
~~~

The diagram follows the repository’s [pipeline example](deployment/codepipeline.example.json). Changes on the connected branch start separate build paths. The example includes **manual backend approval**. Live trigger filters, service roles and approval settings require AWS console access to confirm.

<details>
<summary><strong>Build steps and runtime configuration</strong></summary>

- [amplify.yml](amplify.yml) is a candidate configuration. It runs `npm ci`, lint, frontend tests and a production build under `frontend/`, then publishes `.next`. Verify Next.js 16 support before using this configuration.
- [buildspec.yml](buildspec.yml) specifies Node.js 22, installs backend dependencies, runs unit tests and checks server syntax. It packages the manifests, `Procfile`, `src/` and `.platform/`. Review separate integration evidence before approval.
- Set public frontend origins in Amplify and backend settings in Elastic Beanstalk. The [deployment guide](PHASE_1_DEPLOYMENT.md) specifies port `8080` for the deployed proxy. [CloudFront behaviors](deployment/cloudfront-behaviors.example.json) must preserve authorization and upgrade headers and avoid caching API responses.

</details>

## Project structure

<details>
<summary><strong>Open the repository map</strong></summary>

| Path | Responsibility |
| --- | --- |
| [frontend/src/app](frontend/src/app/) · [components](frontend/src/components/) | Pages, role-specific views and map UI |
| [frontend/src/hooks](frontend/src/hooks/) · [lib](frontend/src/lib/) | GPS capture, telemetry and socket subscriptions |
| [backend/src](backend/src/) | Express, Socket.IO, middleware, models and shift services |
| [backend/scripts](backend/scripts/) | Local seed and migration utilities |
| [deployment](deployment/) | Example CloudFront and CodePipeline configurations |
| [scripts](scripts/) | Browser and PWA verification |
| [docs/readme](docs/readme/) | Module illustrations, previews and navigation assets |

</details>

## Getting started

Use **Node.js 22**, npm, Git and a separate MongoDB Atlas development database or local MongoDB replica set. Shift and assignment changes require transactions.

**1. Clone and install** from a terminal.

~~~bash
git clone https://github.com/Mr-M-Faisal/smart-safar-40-percent.git
cd smart-safar-40-percent
npm ci --prefix backend
npm ci --prefix frontend
~~~

**2. Configure both packages** using the [environment guide](#environment-configuration) below. For the demo, choose an empty database and allow your development machine to connect.

**3. Start the backend** from the repository root.

~~~bash
npm run dev --prefix backend
~~~

**4. Wait for MongoDB to connect**, then start the frontend from the root in a second terminal.

~~~bash
npm run dev --prefix frontend
~~~

Open the [local app](http://localhost:3000) and [API](http://localhost:5000). Follow the [local demo trip](#live-demo-trip) to test movement with simulated GPS.

## Environment configuration

Copy [backend/.env.example](backend/.env.example) to `backend/.env` and [frontend/.env.example](frontend/.env.example) to `frontend/.env.local`. Keep both local files out of Git.

<details>
<summary><strong>Backend settings and safe placeholders</strong></summary>

~~~dotenv
NODE_ENV=development
PORT=5000
PHASE1_MONGO_URI=<development-mongodb-uri>
PHASE1_DB_NAME=smart_safar_40_percent_dev
JWT_SECRET=<replace-with-a-random-secret-of-at-least-32-characters>
CORS_ORIGINS=http://localhost:3000
~~~

Replace both placeholders. `NODE_ENV` selects development behavior and `PORT` sets the local listener. The [database guard](backend/src/config/db.js) requires a MongoDB URI and a name beginning with `smart_safar_40_percent`. Use the example name for local work. `JWT_SECRET` signs tokens. `CORS_ORIGINS` lists permitted browser origins.

</details>

<details>
<summary><strong>Frontend settings</strong></summary>

~~~dotenv
NEXT_PUBLIC_API_URL=http://localhost:5000
NEXT_PUBLIC_SOCKET_URL=http://localhost:5000
NEXT_PUBLIC_SITE_URL=
~~~

Use the backend origin without `/api` for REST and Socket.IO. Leave the public site URL empty locally. Values prefixed with `NEXT_PUBLIC_` are visible to users.

</details>

## Testing and quality assurance

Run from the repository root. Keep development, integration and deployed databases separate.

| Check | Command |
| --- | --- |
| Frontend regression suite | `npm test --prefix frontend` |
| Lint | `npm run lint --prefix frontend` |
| Production build | `npm run build --prefix frontend` |
| Backend unit tests | `npm run test:unit --prefix backend` |
| Full backend suite | `npm test --prefix backend` |

**Before the full suite**, set `TEST_MONGO_URI` in the shell to a disposable local replica set on `localhost:27028` or `127.0.0.1:27028`.

<details>
<summary><strong>Test coverage and evidence</strong></summary>

[Frontend tests](frontend/test/) cover driver displays, GPS timing, searches and stale telemetry. [Backend tests](backend/test/) cover role access, route geometry, ETAs and shift workflows. The [browser check](scripts/verify-phase1-browser.cjs) exercises simulated trips and the [PWA check](scripts/verify-phase1-pwa.cjs) examines installability.

Use the [Phase 1 compliance report](PHASE_1_40_PERCENT_COMPLIANCE.md) for recorded results. The [GPS diagnosis](GPS_LATENCY_DIAGNOSIS_REPORT.md) explains the latest-fix buffer. The [Faisalabad seed report](FAISALABAD_SEED_REPORT.md) describes a separate dataset. [Stage 1](QA_STAGE1_REPORT.md) and [Stage 2](QA_STAGE2_REPORT.md) are historical reports from the source application.

</details>

## Development roadmap

**Phase 1 – 40% FYP Evaluation**

- [x] Public route search, live tracking and next-stop estimates
- [x] Role-based access, fleet assignments and driver shifts
- [ ] Validate GPS cadence and background behavior on moving phones
- [ ] Verify installed PWA launches on Android and iOS
- [ ] Extend browser checks to physical devices, Safari and Firefox

The open items are verification gaps in the compliance report. The [feature inventory](PHASE_1_FEATURE_INVENTORY.md) excludes seat booking from this milestone.

## Development team

**BS Software Engineering** · National University of Modern Languages (NUML), Faisalabad Campus

| Team member | Responsibility |
| --- | --- |
| [<img src="https://github.com/Mr-M-Faisal.png?size=96" width="32" alt="Muhammad Faisal"> Muhammad Faisal](https://github.com/Mr-M-Faisal) | AWS deployment and CI/CD |
| Syed Najaf Turab | Frontend development |
| Hussnain Ali | Full-stack development |

**Supervisor** · Hina Zafar

---

<p align="center"><strong>Smart Safar · Smarter public transportation for Faisalabad</strong><br>
<a href="#top">Back to top ↑</a> · <a href="https://main.d6qjwkd8cjbfb.amplifyapp.com/">Live application</a> · <a href="https://github.com/Mr-M-Faisal/smart-safar-40-percent">GitHub repository</a></p>
