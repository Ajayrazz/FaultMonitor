# KSPDB Fault Localization System (FaultMonitor)

This repository contains the completed KSPDB Fault Localization System, a real-time smart grid monitoring tool built for the Propel assignment.

## Links

- **Public URL**: [Replace with deployed URL]
- **5-Minute Demo Video**: [Replace with YouTube/Loom link]

*(Note: Ensure the public URL is reachable with no login required, as per the assignment constraints. The video demonstrates fault injection, detection, localization, ticketing, repair, and auto-verification.)*

## Architecture

- **Backend**: Node.js + TypeScript + Express
- **Frontend**: React + Vite + TypeScript
- **Database**: PostgreSQL
- **AI**: Gemini API for Incident Summarization

## Getting Started

### Prerequisites

- Docker and Docker Compose installed.

### Setup (0-Configuration)

1. Clone the repository:
   ```bash
   git clone <repo-url>
   cd kspdb-fault-localization
   ```
2. Make sure you don't have conflicting services running on ports `3000`, `5173`, or `5432`.
3. (Optional) Copy `.env.example` to `.env` to supply an `OPENAI_API_KEY` for the AI feature. The system degrades gracefully if no key is present.
4. Start the application:
   ```bash
   docker compose up --build
   ```

The application will spin up the database, automatically seed 5 realistic Distribution Transformers (DTs) and 109 smart poles, initialize the topology, and boot up both the API and Frontend.

### Verification

Once the containers are running and the database is initialized:
1. Open http://localhost:5173 in your browser.
2. You should see the "KSPDB Fault Localization Console".
3. Use the Simulator Panel on the left to inject faults and verify the system works!

## Required Documentation

As per the assignment brief, please review the following files:
- [ARCHITECTURE.md](./ARCHITECTURE.md) - Algorithm, performance, and API details.
- [DEPLOYMENT.md](./DEPLOYMENT.md) - Hosting setup and troubleshooting.
- [DECISIONS.md](./DECISIONS.md) - Technical trade-offs (MST topology, debounce timers).
- [AI-WORKFLOW.md](./AI-WORKFLOW.md) - Use of AI in this project.
