# KSPDB Fault Localization System

This repository contains the KSPDB Fault Localization System, built with a dockerized monorepo architecture.

## Architecture

- **Backend**: Node.js + TypeScript + Express
- **Frontend**: React + Vite + TypeScript
- **Database**: PostgreSQL

## Getting Started

### Prerequisites

- Docker and Docker Compose installed.

### Setup

1. Clone the repository.
2. (Optional) Copy `.env.example` to `.env` if you want to override default ports or credentials.
3. Start the application:
   ```bash
   docker compose up --build
   ```

### Verification

Once the containers are running and the database is initialized:
1. Open http://localhost:5173 in your browser.
2. You should see the "KSPDB Fault Localization Console".
3. Check the status badge. It should say "connected" with a green indicator, meaning the frontend successfully communicated with the backend, and the backend successfully connected to the database.
# FaultMonitor
