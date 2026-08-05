# Final Submission Note

**What Works**
The complete pipeline is operational end-to-end. Realistic telemetry ingest handles 5k concurrent burst loads effortlessly. The localization engine automatically infers Kruskal Minimum Spanning Trees (MST) for missing topology, runs a deterministic BFS to map faults, groups incidents dynamically, handles feeder upgrades, degrades gracefully under missing sensor data, and auto-verifies restorations. The 30s debounce logic completely eliminates noise from flickering smart meters. The React UI maps incidents in real-time using an adaptive polling strategy, pulling AI-summarized incident briefs from the Gemini integration.

**What Doesn't / Limitations**
The in-memory dedup cache (`seqCache`) drops sequence validation if the backend pod restarts. This is fine for this assignment's scale but unacceptable for horizontal scaling. 
Additionally, the UI polling is adaptive (fast when an incident is selected, slow when idle) but it’s still polling.

**What Was Cut and Why**
- **WebSockets / Server-Sent Events**: Dropped in Phase 11. Given the deployment proxies required for the assignment constraints, standard polling was far more reliable and easily met performance targets without adding connection-state complexity.
- **PostGIS Extension**: We didn't use `ST_Distance`. Simple node-side Haversine maths were faster to set up and didn't complicate the Docker image or deployment footprint.

**The One Thing I’d Fix First**
I would extract the `/telemetry` ingestion endpoint into a dedicated Kafka/RabbitMQ queue worker. Writing directly to Postgres via Express under load worked for the strict 5k burst target, but real IoT scale demands an event-streaming architecture to prevent backpressure from ever hitting the ingestion HTTP layer. 
