# Independent university deployment preparation

Nothing has been pushed, deployed or provisioned. Do not connect this copy to the original production database or reuse its secrets. The copied Git remote still identifies the original repository; it is not an approved publishing destination.

## Run locally

1. Use a transaction-capable independent MongoDB replica set or a new Atlas database/user. A standalone MongoDB server cannot run shift and assignment transactions.
2. Copy `backend/.env.example` to `backend/.env`. Supply a newly created `PHASE1_MONGO_URI`, database name `smart_safar_40_percent` (or a suffixed name), and a new random `JWT_SECRET` of at least 32 characters. The app does not read `MONGO_URI` as a fallback.
3. Set `CORS_ORIGINS` to the exact frontend origins, comma separated. Development also permits localhost:3000 and 127.0.0.1:3000.
4. Copy `frontend/.env.example` to `frontend/.env.local`. The API and Socket URL are origin URLs, without `/api`. Local values are `http://localhost:5000`. Public site URL remains empty until a real HTTPS domain exists.
5. In each package run `npm ci`. Start the backend with `npm start`, then the frontend with `npm run dev`.

Optional safe demo seed: set `PHASE1_SEED_CONFIRM=independent-university-database` and optionally `PHASE1_DEMO_PASSWORD` (12+ characters), then run `npm run seed:demo` in backend. It refuses any nonempty database, never drops data, creates the six core collections, and prints a generated demo password only if one was not supplied. It creates no fake live GPS or active shift. A routing-provider failure leaves geometry explicitly unavailable.

## Separate GitHub repository

Suggested repository: `Smart-Safar-40-Percent`. Before any separately authorized push, remove the copied origin and set the **new** repository URL. Do not run a push against the currently configured origin. Review `git remote -v` and `git status` first. Prefer publishing a clean working-tree export with fresh history if the original history has not been audited for secrets; `.gitignore` does not scrub history.

The frontend and root ignore rules exclude real environment files and retain `.env.example`. Demo output, dependencies and build artifacts are not release source. The initial untracked root package lock is unrelated to this conversion and remains untouched.

## Figure 4.7 deployment mapping

| Layer | Independent target | Prepared artifact |
|---|---|---|
| Source | New GitHub repository | This working tree and environment examples |
| Frontend | Separate Amplify application | `amplify.yml` candidate monorepo configuration |
| Backend pipeline | CodePipeline → CodeBuild → manual approval → EB | `buildspec.yml`, `deployment/codepipeline.example.json` |
| Backend runtime | Separate Elastic Beanstalk Node.js environment | `backend/Procfile`, Socket.IO nginx location |
| Secure API/live transport | New CloudFront distribution + validated certificate | `deployment/cloudfront-behaviors.example.json` |
| Database | Separate Atlas user/database, least-privilege access | `PHASE1_MONGO_URI`, `PHASE1_DB_NAME` |

Use one backend instance for this phase's in-process Socket.IO rooms. No Redis adapter, WAF or Phase 2 scaling resources are added. Set EB `PORT=8080` to match the included nginx location. Configure HTTPS on the EB origin (certificate and listener) before choosing CloudFront `https-only` origin access. Set viewer HTTPS, API cache disabled, and forward authorization, origin, query strings and WebSocket handshake headers. Socket.IO polling and upgrade requests must reach the same instance. Keep secrets in backend environment configuration, never `NEXT_PUBLIC_*` variables.

CloudFront supports WebSockets when the required handshake headers are forwarded. EB honors `Procfile` for startup. See [CloudFront WebSockets](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/distribution-working-with.websockets.html) and [EB Node.js platform](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/create_deploy_nodejs.container.html).

## Version compatibility gate

The PDF names Next.js 14 / React 18 and Node.js 20. This copy retains Next.js 16.3.5 / React 19.2.8. No downgrade was performed. Node.js 22 is the candidate build/runtime major in the preparation files; verify it in the chosen hosting platform before deployment.

AWS documentation distinguishes classic Amplify Hosting (Next.js 12–15) from the newer Amplify adapter path supporting Next.js 15.5.15+. Therefore the supplied classic `amplify.yml` is a **candidate**, not proof that this Next.js 16 app can deploy unchanged. Resolve the supported Amplify product/adapter with a staging build while preserving the separate Express/Atlas architecture. Do not silently downgrade Next.js or add an unrelated database/auth backend. See [AWS product comparison](https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html) and [Next.js support](https://docs.aws.amazon.com/amplify/latest/userguide/ssr-amplify-support.html), checked 2026-12-14.

## Release validation still required

- A successful independent staging build and deploy, real HTTPS and WSS connection, correct CORS and Atlas TLS settings.
- Registration/login for all roles; create routes/stops and driver assignments; start GPS on an actual phone; watch passenger and administrator maps; terminal return and shift end.
- PWA install/launch on Android Chrome and iOS Safari; verify `/live-map` launch, original icon, splash and no marketing footer in app pages.
- Measure GPS capture → upload → commit → Socket.IO → marker application on normal mobile networks. Local automated timings are not evidence for the PDF's under-500-ms field target.

FR-30 remains NOT VERIFIED until actual deployment is authorized and validated.

## Reproduce optional browser verification

The backend integration suite requires a disposable replica set listening on localhost port 27028; set `TEST_MONGO_URI` to its URI before `npm test`. Tests reject other hosts/ports and clean only their generated database. The local verification here used MongoDB 7.0.28 because the default downloaded executable did not start on this Windows 10 host. Select a supported current database version for your actual deployment.

Browser scripts require Playwright available on Node's module search path and an installed Chromium. Install this tooling in a separate temporary folder if desired, then set `NODE_PATH` to its `node_modules` and optionally `PLAYWRIGHT_CHROMIUM_PATH` to the browser executable. These are local tooling paths, not application secrets.

- Start the frontend development server on port 3000. Set the guarded `TEST_MONGO_URI`, leave port 5000 free, and run `node scripts/verify-phase1-browser.cjs` from the repository root. It creates its own temporary backend and database, simulates device locations, and cleans up its records.
- Build the frontend and start it on port 3001 (`npm start -- --hostname 127.0.0.1 --port 3001`). Run `node scripts/verify-phase1-pwa.cjs` from the repository root. It uses a dedicated profile in ignored `output/phase1`, since incognito mode cannot test installability.

These scripts do not deploy, seed a real fleet or establish field-device acceptance. Keep browser-test credentials and fixtures out of real environments.
