<a id="top"></a>

<p align="center">
  <a href="https://main.d6qjwkd8cjbfb.amplifyapp.com/">
    <img src="docs/smart-safar/route.svg" width="100%" alt="Smart Safar • Real-time bus tracking for Faisalabad. Demo route 01 connects Clock Tower and Railway Station.">
  </a>
</p>

<p align="center">
  <a href="https://main.d6qjwkd8cjbfb.amplifyapp.com/"><img src="https://img.shields.io/badge/OPEN%20APP-0759B5?style=for-the-badge&amp;logo=googlechrome&amp;logoColor=white" alt="Open Smart Safar"></a>
  <a href="https://main.d6qjwkd8cjbfb.amplifyapp.com/routes"><img src="https://img.shields.io/badge/ROUTES-0A345A?style=for-the-badge&amp;logo=openstreetmap&amp;logoColor=white" alt="Find a route"></a>
  <a href="https://main.d6qjwkd8cjbfb.amplifyapp.com/live-map"><img src="https://img.shields.io/badge/LIVE%20MAP-E57010?style=for-the-badge&amp;logo=leaflet&amp;logoColor=white" alt="Live bus map"></a>
</p>

<p align="center">
  <a href="#demo-trip">Demo trip</a> &nbsp;·&nbsp;
  <a href="#aws-architecture">AWS</a> &nbsp;·&nbsp;
  <a href="#developer-guide">Setup</a> &nbsp;·&nbsp;
  <a href="#team">Team</a>
</p>

**Where’s my bus?** Smart Safar shows passengers where a bus is and when it should reach the next stop. Drivers share GPS from their phones during a shift, so each bus can run without a dedicated tracker.

<table>
  <tr>
    <td width="33%" valign="top">
      <img src="frontend/public/images/cards/transit-stop.webp" width="100%" alt="Roadside bus shelter">
      <br><strong>Passengers</strong><br>
      Find stops and follow a bus without signing in.
    </td>
    <td width="33%" valign="top">
      <img src="frontend/public/images/cards/transit-live.webp" width="100%" alt="City bus on the road">
      <br><strong>Drivers</strong><br>
      Start a shift and share GPS from your phone.
    </td>
    <td width="33%" valign="top">
      <img src="frontend/public/images/cards/transit-fleet.webp" width="100%" alt="A bus in the city fleet">
      <br><strong>Admins</strong><br>
      Plan routes, assign drivers and track the fleet.
    </td>
  </tr>
</table>

## Demo trip

**Clock Tower → Railway Station**

Follow bus `DEMO-111` on route `DEMO-01` in the local demo. Open the passenger map in one browser and the driver dashboard in another.

| During the trip | What passengers see |
| :--- | :--- |
| **Shift starts** | The bus appears after the driver shares the first valid GPS reading. |
| **Bus moves** | The marker moves as updates arrive. The next-stop estimate uses the remaining road distance and recent speeds. |
| **At the terminal** | The bus switches to the return route automatically. One-way streets can change the path back. |
| **Shift ends** | The bus disappears from the live map without a page refresh. |

> **Looking for a live bus?** A bus appears when its driver starts a shift and shares a fresh location. The sample trip runs locally, so the public map can be empty between demonstrations.

<details>
<summary><strong>GPS quality and connection recovery</strong></summary>

- The [driver app](frontend/src/hooks/useDriverLocation.js) uploads a fresh reading up to once every **5 seconds**. It keeps the newest usable reading while an upload is in progress.
- The [API](backend/src/controllers/busController.js) checks the assigned driver, active shift and capture time before saving a position. Socket.IO then delivers the update to viewers following that bus.
- The [live map](frontend/src/lib/transit/liveTelemetry.js) treats positions older than **30 seconds** as stale. On reconnect, the [client](frontend/src/lib/socket/socket.js) resubscribes and retrieves the last saved position.
- The [routing service](backend/src/services/routeGeometryService.js) requests separate outbound and return paths from OSRM. Arrival estimates can be unavailable when the road path or speed data is insufficient.

</details>

## AWS architecture

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-141D2B?style=flat-square&amp;logo=nextdotjs&amp;logoColor=white" alt="Next.js">
  <img src="https://img.shields.io/badge/React-103B5F?style=flat-square&amp;logo=react&amp;logoColor=61DAFB" alt="React">
  <img src="https://img.shields.io/badge/Node.js-176443?style=flat-square&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js">
  <img src="https://img.shields.io/badge/Socket.IO-212B38?style=flat-square&amp;logo=socketdotio&amp;logoColor=white" alt="Socket.IO">
  <img src="https://img.shields.io/badge/MongoDB-076647?style=flat-square&amp;logo=mongodb&amp;logoColor=white" alt="MongoDB">
  <img src="https://img.shields.io/badge/Leaflet-176663?style=flat-square&amp;logo=leaflet&amp;logoColor=white" alt="Leaflet">
  <img src="https://img.shields.io/badge/AWS-232F3E?style=flat-square&amp;logo=amazonwebservices&amp;logoColor=FF9900" alt="AWS">
</p>

**Amplify** builds the web app from GitHub. **CodePipeline** sends the backend to **CodeBuild** for unit tests and packaging, then deploys it to **Elastic Beanstalk**. The browser uses **CloudFront** for API calls and live Socket.IO updates.

<p align="center">
  <img src="docs/smart-safar/aws.svg" width="100%" alt="GitHub sends frontend changes to Amplify and backend changes through CodePipeline and CodeBuild to Elastic Beanstalk. The browser receives the app from Amplify and connects through CloudFront to the backend, which reads and writes data in MongoDB Atlas.">
</p>

<p align="center">
  <a href="amplify.yml">Amplify</a> &nbsp;·&nbsp;
  <a href="buildspec.yml">CodeBuild</a> &nbsp;·&nbsp;
  <a href="https://d9qdafijxy97z.cloudfront.net/">API status</a>
</p>

<details>
<summary><strong>Explore the codebase</strong></summary>

| Component | Where to start |
| --- | --- |
| Web app | [Next.js pages](frontend/src/app/) and [React components](frontend/src/components/) use Tailwind CSS. The [installable app](frontend/src/app/manifest.js) opens on the live map. |
| Mapping | [Live bus map](frontend/src/components/live-map/) uses Leaflet and OpenStreetMap. [Route geometry](backend/src/services/routeGeometryService.js) comes from OSRM. |
| Backend | [Express and Socket.IO](backend/src/server.js) serve REST requests and live events. [JWT middleware](backend/src/middleware/auth.js) checks access to protected actions. |
| Storage | [Mongoose models](backend/src/models/) represent users, buses, routes, stops, stop order and shifts. |

</details>

## Developer guide

Use **Node.js 22**, npm and a separate MongoDB Atlas database or local replica set. Shift and assignment changes use transactions.

<details>
<summary><strong>01 &nbsp; Install and run locally</strong></summary>

```bash
git clone https://github.com/Mr-M-Faisal/smart-safar-40-percent.git
cd smart-safar-40-percent
npm ci --prefix backend
npm ci --prefix frontend
```

**Configure the environment**

Copy [backend/.env.example](backend/.env.example) to `backend/.env` and [frontend/.env.example](frontend/.env.example) to `frontend/.env.local`. Keep both local files out of Git.

For `backend/.env`, replace the two placeholders before starting the server.

```dotenv
NODE_ENV=development
PORT=5000
PHASE1_MONGO_URI=<your-development-connection-string>
PHASE1_DB_NAME=smart_safar_40_percent_dev
JWT_SECRET=<a-new-random-secret-at-least-32-characters>
CORS_ORIGINS=http://localhost:3000
```

For `frontend/.env.local`, use the backend origin without an `/api` suffix. Keep secrets on the backend.

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:5000
NEXT_PUBLIC_SOCKET_URL=http://localhost:5000
```

**Start both servers**

Open two terminals at the repository root. In the first, start the API.

```bash
npm run dev --prefix backend
```

Once MongoDB connects, start the frontend in the second terminal.

```bash
npm run dev --prefix frontend
```

Open [the local app](http://localhost:3000) and [the local API](http://localhost:5000).

</details>

<details>
<summary><strong>02 &nbsp; Run the Clock Tower demo</strong></summary>

Use an empty development database. Check `PHASE1_MONGO_URI` and `PHASE1_DB_NAME` before running the [demo seed](backend/scripts/seed-phase1.js). It refuses to run if the database already contains records.

1. Temporarily add `PHASE1_SEED_CONFIRM=independent-university-database` to `backend/.env`.
2. From the repository root, run `npm run seed:demo --prefix backend`. Save the generated password privately and remove the confirmation setting.
3. Open [local routes](http://localhost:3000/routes) and look for `DEMO-01`. The script creates two stops, three test accounts and an assigned bus, `DEMO-111`.
4. Sign in with the driver account printed by the script. To try the demo without sharing your own location, set the browser’s simulated location to Clock Tower (`31.4187, 73.0791`) before starting the shift.
5. Start the shift and grant location access. Watch [the passenger map](http://localhost:3000/live-map) in a different browser session. Move the simulated location to Railway Station (`31.4210, 73.0880`), check the return direction, then end the shift.

</details>

<details>
<summary><strong>03 &nbsp; Run tests and verify the build</strong></summary>

Run these commands from the repository root.

| Check | Command |
| --- | --- |
| Frontend tests | `npm test --prefix frontend` |
| Lint and production build | `npm run lint --prefix frontend` and `npm run build --prefix frontend` |
| Backend unit tests | `npm run test:unit --prefix backend` |
| Full backend suite | `npm test --prefix backend` |

The full backend suite requires `TEST_MONGO_URI` in your shell, pointing to a **disposable local replica set** on `localhost:27028` or `127.0.0.1:27028`. Keep this separate from the development and deployed databases.

The [browser workflow test](scripts/verify-phase1-browser.cjs) uses simulated GPS to check driver shifts, map updates, return trips and shift completion. The [PWA test](scripts/verify-phase1-pwa.cjs) checks browser installability.

</details>

## Team

**BS Software Engineering · Final Year Project · Phase 1 (40%)**  
National University of Modern Languages, Faisalabad Campus

| Hussnain Ali | Syed Najaf Turab | Muhammad Faisal |
| :--- | :--- | :--- |
| Full-stack development | Frontend development | AWS deployment and CI/CD |

**Supervisor** &nbsp; Hina Zafar

---

<p align="center">
  <a href="https://main.d6qjwkd8cjbfb.amplifyapp.com/"><strong>Open Smart Safar</strong></a> &nbsp;·&nbsp;
  <a href="#top">Back to top ↑</a>
</p>
