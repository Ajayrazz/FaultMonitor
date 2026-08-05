# AI Workflow & Contributions

This project was built pair-programming alongside the **Antigravity AI Agent**. The AI played a significant role in scaffolding infrastructure, drafting test files, writing boilerplate React components, and executing system-level scripts.

## Breakdown of AI Contribution

**Estimated AI-Generated Code**: ~85%
**Human-Directed Architecture/Logic Validation**: ~15%

The AI was specifically restricted from *making architectural decisions* (the human prompted the AI with the exact rules of the assignment, the database schema design, the concept of the BFS algorithm, and the constraint rules). However, the AI wrote almost all of the raw syntax, implementations of the BFS traversal, Postgres queries, Express controllers, and React UI layout.

## Notable Hallucinations & Corrections

The AI agent is exceptionally powerful, but not infallible. Here are 3 concrete instances where the AI confidently generated incorrect logic, which had to be caught and corrected:

1. **The PostgreSQL Enum Array Hallucination**
   - *What happened*: When building the `GET /incidents?status=open,acknowledged` filtering endpoint, the AI attempted to pass the raw string into an SQL query like `WHERE status IN ($1)`. 
   - *Why it was wrong*: Postgres strictly types the column as a custom enum (`incident_status_enum`). Passing a comma-separated string throws a `22P02` parsing error. 
   - *How it was caught*: The backend tests began failing. The human intervened, realizing the query needed to use `WHERE status = ANY($1::incident_status_enum[])`, and instructed the AI to explicitly cast the parsed Javascript array to the Postgres enum array type.

2. **The `verbatimModuleSyntax` Blind Spot**
   - *What happened*: The AI generated a standard Vite + React + TypeScript frontend and imported interfaces using `import { Incident } from '../types'`.
   - *Why it was wrong*: The `tsconfig.json` was strictly configured with `verbatimModuleSyntax: true`, which demands `import type { Incident }`.
   - *How it was caught*: The production build (`tsc -b`) failed during Phase 14's self-check. The AI had to write a script to sweep the repository and correct its own imports.

3. **The Simulator Foreign Key Violation**
   - *What happened*: The AI built the simulator to inject faults by picking random pole IDs.
   - *Why it was wrong*: If the randomly generated pole didn't exist in the freshly seeded database (due to test pollution or teardown bugs), Postgres threw foreign key constraints on the `incidents` table.
   - *How it was caught*: The end-to-end load tests failed randomly. The AI was instructed to ensure the simulator strictly fetched a valid, existing `pole_id` from the database before injecting a fault, rather than guessing IDs.

## Best Prompts Used

The most successful prompts during this build were highly constrained, outlining exactly what the module needed to achieve without letting the AI guess the business rules:

> *"Phase 6 - Boundary Detection: Write `detectBoundariesForDt.ts`. Start a BFS walk from the DT root. If a pole is `dark`, it is a boundary. STOP recursing down that branch immediately and add all its children to the affected poles. If a pole has an `unknown_sensor_fault`, treat it as live (keep recursing), but if its child is dark, the child is the boundary. Do not write the DB updates yet, just return the `Boundary` objects."*

> *"Phase 8 - Simulator: Build a simulator route `POST /simulator/inject-span`. It should pick a random valid pole, mark it dark, wait 30 seconds, and assert the incident was created. Do not mock the telemetry pipeline—literally POST the raw payload to `/telemetry` so we test the real system end-to-end."*
