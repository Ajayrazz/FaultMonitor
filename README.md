# KSPDB Fault Monitor

An autonomous, full-stack fault monitoring system for the Karnataka State Power Distribution Board (KSPDB), capable of detecting cascading failures, isolating root causes, and managing customer outage complaints securely.

## Features

- **Real-Time Fault Simulation**: Generates cascading network failures simulating broken transformers and disconnected poles.
- **Topological Analysis API**: Traces grid topology dynamically to detect root-cause transformers for individual broken poles.
- **Autonomous Recovery Logs**: Maintains an event history and calculates Mean Time to Repair (MTTR).
- **Secure Operator Console**: A JWT-protected dashboard for grid operators to visualize failures on a live Leaflet.js map.
- **Customer Complaint Portal**: A public-facing web app allowing customers to submit outage reports which are triaged by the operator.
- **AI-Powered Incident Summarization**: Generates plain-english post-mortem reports for incidents (graceful degradation without an API key).

## Tech Stack
- **Database**: PostgreSQL (hosted on Neon)
- **Backend**: Node.js, Express, TypeScript (deployed on Render)
- **Frontend**: React, Vite, TypeScript, Vanilla CSS (deployed on Vercel)
- **Libraries**: Leaflet.js (mapping), Axios, node-pg-migrate

## Repository Structure

```
.
├── backend/
│   ├── src/
│   │   ├── api/          # Express route handlers
│   │   ├── db/           # Database connection & seed scripts
│   │   ├── services/     # Business logic (AI summary, topology)
│   │   ├── simulator/    # Grid fault simulation engine
│   │   └── types/        # TypeScript interfaces
│   └── migrations/       # SQL schema migrations
├── frontend/
│   ├── src/
│   │   ├── api/          # Axios API clients
│   │   ├── components/   # React components (Layout, Map, List)
│   │   ├── pages/        # Views (Login, Console, Portal)
│   │   └── index.css     # Custom UI styling (Glassmorphism)
```

## Getting Started (Local Development)

### Prerequisites
- Node.js (v18+)
- PostgreSQL Database (e.g. Neon)

### 1. Database Setup
Create a `.env` file in the root directory based on `.env.example`.
Run migrations and seed the grid data:
```bash
cd backend
npm install
npm run migrate up
npm run seed
```

### 2. Run Backend
```bash
cd backend
npm run dev
```

### 3. Run Frontend
```bash
cd frontend
npm install
npm run dev
```

Visit `http://localhost:5173/` for the Customer Portal, and `http://localhost:5173/login` for the Operator Console.
**Default Operator Login**: `admin` / `password123`

## Documentation

The project includes 5 comprehensive Markdown documents detailing system design, architecture, decisions, and operations:
1. `README.md` (This file) - Project overview and quick start.
2. `ARCHITECTURE.md` - Deep dive into database schemas and network topology.
3. `API.md` - Complete REST API contract documentation.
4. `DECISIONS.md` - Technical trade-offs, scope cuts, and rationale.
5. `DEPLOYMENT.md` - Production deployment plan for Render/Vercel.
