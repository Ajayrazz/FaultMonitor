# Deployment & Configuration

This document outlines how to deploy the KSPDB Fault Localization System, configuring it for a production-like environment, and the troubleshooting lessons learned during the build.

## Topology

For a typical production deployment (e.g. on Render, Railway, or Heroku):

1. **Database**: A standard PostgreSQL 16 instance. No special extensions (like PostGIS) were strictly required, keeping the database footprint lightweight.
2. **Backend**: A Node.js service running `npm run start` (or `node dist/index.js`).
3. **Frontend**: A static Single Page Application (SPA) built via Vite, which can be hosted for free on Vercel, Netlify, or similar CDNs.

## Environment Variables

See `.env.example` for the full list of supported environment variables. 

**Key Configuration:**
- `DATABASE_URL`: The full connection string to your PostgreSQL instance. (Required, no default).
- `PORT` (Backend): Defaults to `3000`.
- `VITE_API_URL` (Frontend): The public URL of the backend (e.g. `https://kspdb-api.onrender.com`). Defaults to `http://localhost:3000`.
- `OPENAI_API_KEY`: Required *only* if you want the "AI Summary" feature in the incident panel to function. If omitted, the system gracefully degrades and presents a deterministic, templated string fallback instead, without throwing errors.

## Troubleshooting & Real Issues Hit

During development and deployment preparation, we encountered and solved the following real issues:

### 1. PostgreSQL Enum Constraints vs API Parameters
**The Issue:** When fetching `GET /incidents?status=open,acknowledged`, passing a comma-separated string to a parameterized SQL query bound to an `enum` column (like `incident_status_enum`) threw a `22P02: invalid input value for enum` error. Postgres expects a native array type, not a comma-separated string.
**The Fix:** We parsed the string into an array in the Express controller, and used `pool.query('SELECT ... WHERE status = ANY($1::incident_status_enum[])', [statusArray])` to correctly cast the array to the custom enum type.

### 2. TypeScript `verbatimModuleSyntax` Errors
**The Issue:** When building the frontend for production via `tsc -b`, TypeScript threw dozens of `TS1484` errors because `verbatimModuleSyntax` was enabled in `tsconfig.json`. This strictly requires that any imported type must use the `import type { ... }` syntax.
**The Fix:** A sweeping script was used to convert all bare imports like `import { Incident }` to `import type { Incident }` where only the type was used, ensuring the production build succeeded.

### 3. Simulator Foreign Key Violations
**The Issue:** During the End-to-End Load test, injecting random faults occasionally failed with foreign key violations (`incidents_boundary_pole_id_fkey`).
**The Fix:** We ensured the simulator strictly adheres to the data model: any fault injected *must* reference a valid pole already seeded in the database. When resetting the database between tests, we ensure a clean `DELETE FROM ... CASCADE` is performed so stale incident boundaries don't point to deleted poles.

### 4. Avoiding WebSocket Proxy Failures
**The Issue:** Deploying WebSockets on platforms like Heroku/Render often requires specific proxy configurations to prevent silent connection dropping or excessive timeout configurations.
**The Fix:** As explicitly noted in the assignment brief as a known failure mode, we opted for **Adaptive Polling** (Phase 11) instead of WebSockets. The React frontend polls every 2 seconds when an incident is actively selected, and backs off to 5 seconds when idle. This guarantees real-time responsiveness without the deployment fragility of persistent WebSocket connections.
