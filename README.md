# Smart Safar — University Phase 1

This independent university copy retains authentication, routes and stops, fleet and driver management, shift-controlled GPS, live maps, polyline ETA and basic PWA support. Booking, payments, seats, safety links, reports, alerts, Google sign-in, analytics and offline synchronization are excluded.

This is a scope reduction of the existing Smart Safar application. Branding, themes, maps and responsive components are retained. The repository name suggested for this copy is `Smart-Safar-40-Percent`.

## Start locally

Use a maintained Node.js release compatible with Next.js 16. The local verification environment used Node 24; the AWS candidate build targets Node 22.

1. Run `npm ci` in `backend` and `frontend`.
2. Copy `backend/.env.example` to `backend/.env`. Set a **new**, independent `PHASE1_MONGO_URI`, `PHASE1_DB_NAME=smart_safar_40_percent`, a randomly generated JWT secret of at least 32 characters, and the explicit frontend CORS origin. MongoDB must support transactions (Atlas or a local replica set).
3. Copy `frontend/.env.example` to `frontend/.env.local`. Use the local backend API and Socket.IO URLs shown there.
4. Optionally run the guarded demo seed described in [deployment instructions](PHASE_1_DEPLOYMENT.md). It refuses a nonempty database.
5. Run `npm run dev` in the backend, then in the frontend. Open `http://localhost:3000`.

The backend deliberately does not read the old `MONGO_URI` setting. Never use the original project's database or credentials. No new remote has been configured and nothing has been pushed or deployed.

## Architecture and live GPS

Next.js / React / Leaflet / PWA -> Express REST + Socket.IO -> Mongoose / independent MongoDB.

Drivers submit `PATCH /api/buses/:id/location` with a signed JWT during an active assigned shift. The client sends fresh fixes on a five-second cadence. The server validates coordinates, accuracy and capture order, commits the position, computes ETA along the route polyline using smoothed speed, and emits `locationUpdate` to `bus:<id>`. Clients join using `watchBus`, leave using `unwatchBus`, and rejoin after reconnect to recover the latest location. Terminal arrival switches the outbound trip to return automatically. Ending the shift removes the bus from active-service maps.

The six collections are User, Route, Stop, RouteStop, Bus and Shift. Existing field names are retained where they represent the required data; `commuter` is the passenger role.

## Verification

```text
frontend: npm test
frontend: npm run lint
frontend: npm run build
backend:  npm run test:unit
backend:  npm test
```

The full backend suite requires `TEST_MONGO_URI` pointing to a disposable MongoDB replica set on `localhost:27028`. Integration tests reject other hosts/ports and use isolated databases. They must never target a production database.

See [compliance and evidence](PHASE_1_40_PERCENT_COMPLIANCE.md), [feature inventory](PHASE_1_FEATURE_INVENTORY.md) and [independent deployment preparation](PHASE_1_DEPLOYMENT.md). Screenshots and local verification artifacts are in `output/phase1` and are intentionally ignored by Git. Real-device installation, road GPS and deployed HTTPS/WSS need separate verification; local simulations do not establish field performance.

## Team

Hussnain Ali — Full-stack development; Syed Najaf Turab — Frontend development; Muhammad Faisal — Cloud engineering. Supervisor: Miss Hina Zafar. National University of Modern Languages, Faisalabad Campus.
