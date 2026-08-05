# KSPDB Fault Localization Architecture

This document describes the core fault localization algorithm implemented in Phase 6.

## Overview

The fault localization engine is an asynchronous, deterministic, and idempotent system. It is triggered by the `stateEngine` whenever a material state change occurs on a pole (i.e. changing from energized to dark, or vice versa).

The algorithm proceeds in three major stages for a given Distribution Transformer (DT):
1. **Tree Construction**: Using the tree built in Phase 5 (either from recorded parents or via MST inference).
2. **Boundary Detection**: Performing a BFS walk over the tree to locate faults.
3. **Incident Grouping**: Merging or superseding existing incidents, and checking for feeder-level escalation.

## 1. Tree Walk & Boundary Detection

We perform a Breadth-First Search (BFS) starting from the DT root node.

**Rules:**
- A **Boundary** is detected at a pole if its parent is considered "live" but the pole itself is "dark" and is NOT an `unknown_sensor_fault`.
- If a pole is an `unknown_sensor_fault`, its state is untrusted. We treat it as effectively "live" for the sake of boundary detection, meaning if its *child* is dark, the child becomes the boundary.
- When a boundary is found, the BFS **stops recursing** down that branch. All downstream descendants (including sensor faults) are automatically included in the boundary's `affected_poles` list.
- **DT Fault**: If the DT root's immediate children are all dark, the algorithm detects a `dt` level fault instead of multiple `span` faults. The boundary pole is `null` and the entire DT's subtree is included.

## 2. Confidence Scoring

Each boundary receives a confidence score $[0, 1]$ computed as follows:

1. **Topology Basis**: `1.0` if the DT's topology is `recorded`, `0.6` if `inferred`, `0.8` if falling back to a DT-level fault.
2. **Boundary Clarity**: If the fault type is `span`, we verify device coverage. If *both* the last live parent and the first dark child have devices, the multiplier is `1.0`. Otherwise (a device gap), the multiplier is `0.5`, and the `boundary_candidate_pole_id` field is populated with the alternative pole to indicate a range.
3. **Corroboration (Additive)**: If the boundary has $\ge 2$ affected dark poles, we add `+0.1` to the score (capped at `1.0`). A single isolated dark pole gets no corroboration bonus.
4. **Scheduled Outages (Multiplicative)**: We query active `scheduled_outages` overlapping the current time and target DT/Feeder. If there is an overlap, the total confidence is multiplied by `0.3`. We intentionally do not suppress the incident entirely.

## 3. Incident Grouping & Feeder Upgrades

Because telemetry events arrive asynchronously and out of order, the localization algorithm might run multiple times as a single physical outage unfolds.

- **Mapping**: Each newly detected boundary is checked against existing open incidents for that DT. A match occurs if the current boundary's affected poles intersect with the existing incident's previously known poles.
- **Updating**: If it matches an existing incident, the incident is updated in place (updating its confidence, pole count, boundary pole, etc.). This ensures that if a boundary "moves upstream" (as a parent device finally reports dark), the incident organically grows.
- **Superseding**: If multiple existing incidents map to a single new boundary (e.g., two downstream branches were faulted, and then their common parent went dark), the oldest incident is kept. The newer incidents are marked `closed` and their `superseded_by_incident_id` points to the kept incident.
- **Feeder Faults**: Finally, the system checks the Feeder. If *every single DT* on a feeder has an active DT-level fault, the orchestrator generates a single `feeder` fault. The individual DT-level incidents are superseded by the new feeder incident.
- **Restoration**: If an existing incident no longer maps to any current boundary (i.e. its poles came back online), its `affected_pole_count` and `incident_poles` join table are cleared. (The actual ticket status transition is deferred to Phase 7).

## Extensibility

This design naturally supports:
- **Multiple simultaneous faults**: The BFS isolates disjoint dark branches into separate boundaries in a single pass.
- **Partial device coverage**: Handled gracefully by the tree inference and the confidence penalty.
- **Out of order events**: Because it always evaluates the *current absolute state* of the tree rather than trying to process a stream of deltas, it is self-healing.

## 4. API Surface

The backend exposes a full suite of REST APIs, documented via OpenAPI (available at `GET /api/openapi.json` on the running instance).

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/incidents` | List incidents with optional status filters. |
| `GET` | `/incidents/:id` | Fetch incident details including affected poles. |
| `PATCH` | `/incidents/:id/status` | Update incident status (e.g. acknowledge, assign crew). |
| `GET` | `/incidents/:id/summary` | Generate an AI summary for the incident. |
| `GET` | `/poles` | Fetch poles and their latest telemetry state. |
| `GET` | `/scheduled-outages` | Fetch currently active scheduled outages. |
| `POST` | `/simulator/:action` | Triggers for testing (inject faults, repair, noise). |

## 5. Performance Under Load

As verified in **Phase 13**, the architecture seamlessly meets the strict performance targets without requiring speculative caching layers or complex read-replicas. 

- **Burst Tolerance**: 5,000 raw concurrent telemetry requests processed with 0 drops (latency < 100ms).
- **Sustained Throughput**: 500 messages/sec over a full 60-second window handled smoothly (30k rows).
- **End-to-End Latency**: Fault detection is intentionally debounced by **30 seconds** (configurable) to prevent spurious incidents. Once the timer expires, the BFS algorithm completes in ~1-5ms. Ticket auto-verification upon repair triggers in **~1s**.
- **UI Load**: A query fetching 5,000 active incidents and rendering the initial dataset completes in **~32ms** (Target: < 2,000ms).
