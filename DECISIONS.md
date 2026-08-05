# Technical Decisions & Trade-offs

This document outlines the key technical decisions, architectural choices, and explicit trade-offs made during the development of the KSPDB Fault Monitor system.

## 1. Database & Hosting

### Serverless Postgres (Neon) over Local SQLite
**Decision:** We chose to use Neon Serverless Postgres instead of a local SQLite file.
**Rationale:** The brief emphasized building a system capable of handling concurrent reads (operator map polls) and writes (heartbeat worker, customer complaints). SQLite would lock under heavy concurrency. Neon provides excellent developer experience with free-tier serverless PostgreSQL, ensuring the architecture is "production-ready" from day one.
**Trade-off:** Requires a network connection to run the backend, making offline development slightly harder, but significantly improves deployment ease.

### Split-Stack Deployment (Render + Vercel)
**Decision:** Deployed the Node/Express backend to Render as a Web Service and the React/Vite frontend to Vercel.
**Rationale:** The backend requires a long-running process (the simulator's `setInterval` heartbeat worker). Serverless environments (like AWS Lambda or Vercel Functions) would kill this process after 10-60 seconds. Render provides a free environment for continuous Node processes. Vercel is natively built for Vite, providing a blazing-fast global CDN for static assets.
**Trade-off:** Managing two separate deployment platforms instead of a single monorepo deploy, but it correctly matches the structural requirements of each stack.

## 2. System Architecture

### Adjacency List for Grid Topology
**Decision:** Modeled the electrical grid (substations -> feeders -> transformers -> poles) using an Adjacency List pattern with `parent_id` foreign keys in PostgreSQL.
**Rationale:** Electrical grids are inherently hierarchical Directed Acyclic Graphs (DAGs). The adjacency list model allows us to trace downstream faults efficiently. When a transformer goes offline, we can easily identify all child poles.
**Trade-off:** Deep recursive queries (finding all poles 10 levels deep) require Recursive CTEs in SQL, which can be complex. However, for a 4-tier grid, it's highly performant.

### In-Memory Topology Cache
**Decision:** We implemented an in-memory cache (`topology/cache.ts`) to store grid relationships rather than querying the database for every single simulator tick.
**Rationale:** The simulator needs to calculate cascading failures continuously. Querying PostgreSQL every few seconds for the entire grid state would quickly exhaust database connections and I/O limits.
**Trade-off:** If the Node.js server restarts, the cache must be rebuilt on boot (which we implemented). It also means horizontal scaling (multiple backend nodes) would require a distributed cache like Redis to avoid desyncs.

## 3. UI/UX Decisions

### Vanilla CSS over Tailwind
**Decision:** Built the UI using pure Vanilla CSS (with modern CSS variables and BEM-like class structures) rather than Tailwind CSS or component libraries like MUI.
**Rationale:** To demonstrate deep proficiency in CSS fundamentals (flexbox, grid, keyframe animations, glassmorphism) without relying on heavy frameworks. It allows for a deeply custom, highly optimized stylesheet.
**Trade-off:** Slower development speed compared to utility-first frameworks, but yields a leaner dependency tree and a uniquely branded aesthetic.

### Polling over WebSockets
**Decision:** The frontend Operator Console updates via HTTP Polling (`setInterval` fetching `/incidents`) rather than WebSockets.
**Rationale:** While WebSockets provide lower latency, HTTP Polling combined with React's state management is significantly simpler to implement, deploy, and scale for this MVP. We implemented *Adaptive Polling* (slowing down polls when idle) to mitigate server load.
**Trade-off:** Slight delay in real-time updates (1-2 seconds) compared to instantaneous WebSocket pushes.

## 4. Feature Cuts (Scope Management)

- **Detailed Operator Metrics:** We cut detailed historical MTTR (Mean Time to Repair) charts in the frontend in favor of ensuring the core mapping and incident generation engines were perfectly stable.
- **Role-Based Access Control (RBAC):** We implemented a single `admin` role for operators. Adding multiple permission tiers (e.g., View-Only vs. Admin) was deemed out of scope for the MVP timeline.
