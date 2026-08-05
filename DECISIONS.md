# Architecture & Design Decisions

This document logs the major technical decisions made during the construction of the KSPDB Fault Localization System, ordered from newest to oldest.

## 4. Real-Time Strategy: Adaptive Polling over WebSockets
**Context:** The operator console (Phase 10) needed real-time updates for incident lists and the map.
**Decision:** We implemented "Adaptive Polling" (2s interval when active/focused, 5s when backgrounded) rather than WebSockets.
**Rationale:** The assignment brief explicitly calls out WebSockets breaking behind deployment proxies as a classic failure mode. Polling over HTTP guarantees 100% compatibility across any basic host, avoids complex reconnect logic in the UI, and easily scales to our load targets without stateful connection tracking on the backend.

## 3. The 30-Second Debounce Window for Fault Generation
**Context:** Smart meters frequently experience transient drops or "flickers" that resolve themselves in seconds.
**Decision:** We implemented a 30-second debounce timer triggered by a `power_lost` event. The fault localization engine is only triggered if the pole remains dark for the full 30 seconds.
**Rationale:** This explicitly handles the "flickering" constraint in the assignment requirements, preventing the system from spamming the database with spurious boundary detections for momentary blips. Conversely, `power_restored` events are processed immediately to verify resolution.

## 2. MST Inference for Missing Topology
**Context:** Some Distribution Transformers (DTs) lack explicitly recorded parent/child pole relationships, yet the fault localization algorithm fundamentally requires a tree structure to walk.
**Decision:** We implemented Kruskal's Minimum Spanning Tree (MST) algorithm, weighted by the Haversine geographic distance between poles.
**Rationale:** A star topology (all poles connected to the DT directly) would defeat the purpose of "boundary localization" since every fault would appear as a leaf. A geometric MST logically infers the most likely physical wire paths (closest poles wire to closest poles), constructing a queryable tree that seamlessly plugs into the identical BFS algorithm used for recorded topologies. We applied a confidence penalty (0.6 instead of 1.0) to boundaries localized on inferred topologies.

## 1. Single Idempotent Localization Pass
**Context:** Telemetry events can arrive out-of-order or simultaneously for many poles on the same branch. Processing them as a stream of isolated deltas leads to race conditions.
**Decision:** We made the localization engine stateless and idempotent. Any state change marks the DT as "dirty", which triggers a full BFS walk of the DT's current absolute state, identifying all boundaries from scratch.
**Rationale:** This ensures self-healing. If a child reports dark before its parent, the child is temporarily marked as the boundary. When the parent finally reports dark milliseconds later, the next BFS sweep correctly identifies the parent as the new boundary and groups/supersedes the incident organically. 

---

## Known Fragile Items
- **In-Memory Dedup Cache**: The sequence deduplication cache (`dedup.ts`) currently uses an in-memory Map. If the Node backend restarts, the sequence numbers reset. This is perfectly acceptable for the assignment constraints, but in a true production environment, this should be moved to Redis to support horizontal scaling of the API pods.

## What I'd Do With Two More Weeks
1. **Event Streaming (Kafka/RabbitMQ)**: Replace the direct HTTP `/telemetry` endpoint with a Kafka ingestion pipeline. This would allow perfect replayability, extreme burst tolerance, and true event-driven architecture decoupled from the Postgres write path.
2. **PostGIS**: Implement true spatial queries using PostGIS (e.g. `ST_Distance`) rather than calculating Haversine distances in Node.js during tree construction.
3. **Partitioned Historical Tables**: The `telemetry_raw` table will grow infinitely. I would partition it by date and set up an archival job to move old telemetry to a data warehouse (like BigQuery or Snowflake).
