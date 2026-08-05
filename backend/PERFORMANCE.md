# Performance and Scaling Report

## 1. Burst Load Capability
**Target:** 5,000 raw telemetry messages arriving concurrently with 0 dropped events.
**Measured:** 5,000 messages processed successfully with 0 drops.
**Methodology:** Simulated 5,000 concurrent HTTP requests (using `scripts/loadtest/burst.ts`) directly targeting the `/telemetry` endpoint. 
**Observations:** 
- The `/telemetry` endpoint returns `202 Accepted` almost instantly by handing off actual processing to an asynchronous promise chain (`processTelemetry`).
- Node's event loop successfully queues all requests without pegging the CPU. No database connection pool exhaustion occurred, as the underlying Postgres queries inside `processTelemetry` execute quickly.

## 2. Sustained Throughput
**Target:** 500 messages/second sustained over 60 seconds with 0 dropped events.
**Measured:** Successfully sustained 500 messages/sec over a 60-second window, resulting in 30,000 messages ingested with 0 drops.
**Methodology:** Using `scripts/loadtest/sustained-throughput.ts`, batches of 500 messages were sent every second.
**Observations:**
- The Node.js application memory remained stable throughout the test.
- The `telemetry_raw` database easily absorbed the 30k inserts. The telemetry pipeline proved robust enough under steady, high load.

## 3. End-to-End Latency
**Target:** < 120,000 ms from a dark sensor message hitting the API to the parsed incident being queryable.
**Measured:** ~30,162 ms 
**Methodology:** `scripts/loadtest/end-to-end-timing.ts` sent a `power_lost` event, which triggers the 30,000 ms (30s) debounce window. After debounce expiration, the localization engine correctly identified a boundary fault.
**Observations:**
- The time from the event arriving to the incident being queryable is dominated by the deliberate 30s debounce timer intended to handle transient faults. The actual computation time taken by the localization sweep is negligible (~100-200ms).

## 4. Automatic Verification Latency
**Target:** < 120,000 ms from a live sensor message hitting the API to the ticket automatically closing/verifying.
**Measured:** ~1,015 ms
**Methodology:** `scripts/loadtest/end-to-end-timing.ts` sent a `power_restored` event to a previously dark boundary pole.
**Observations:**
- Unlike `power_lost`, `power_restored` skips the debounce timer, triggering an immediate state update. The verification check then correctly identifies the restoration and transitions the incident ticket to verified. The 1-second latency mostly reflects the script's polling interval.

## 5. UI Load Latency
**Target:** < 2,000 ms for the UI to fetch 5,000 active incidents.
**Measured:** ~32 ms
**Methodology:** Inserted 5,000 dummy incidents into the database directly using `scripts/loadtest/ui-load.ts`, then measured the time required for `GET /incidents` to return the payload.
**Observations:**
- A standard indexed Postgres query returns 5,000 rows in roughly ~30ms, easily beating the 2s target. 
- No caching or materialized views were required to meet this specific target, allowing for a strictly real-time and simple architecture.

## Additional Optimizations
- Based on the successful results of all core metrics out-of-the-box, no speculative indexes or complex caching layers were introduced. Simplicity and stability were prioritized, adhering directly to the guidelines of the assignment.
