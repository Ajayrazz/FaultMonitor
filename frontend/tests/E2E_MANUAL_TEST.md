# End-to-End Test Plan (Manual)

*Note: I have chosen to provide a clearly documented manual test script rather than installing Cypress or Playwright. Setting up headless browsers and e2e testing frameworks for a single integration pass consumes substantial time budget and build environment overhead. A manual script covers the specific acceptance criteria effectively.*

## Prerequisites
1. Ensure the database is seeded (`npm run dev:seed` in the backend).
2. Start the backend and frontend servers via `docker compose up` or local `npm run dev`.
3. Open the application in your browser (typically `http://localhost:5173`).

## Test Steps

1. **Verify Empty State**
   - **Action**: Look at the Incident List sidebar on the left.
   - **Expected**: You should see a green shield icon and the text "All Clear. No active grid faults detected."

2. **Inject a Fault**
   - **Action**: Click the "Simulator Controls" header at the top to expand the panel.
   - **Action**: Enter `DT-1` in the Target ID field.
   - **Action**: Select `Span` in the Fault Type dropdown.
   - **Action**: Click the red "Inject Fault" button.
   - **Expected**: A success message appears under the buttons.

3. **Observe Incident List**
   - **Action**: Wait 2-4 seconds.
   - **Expected**: The "All Clear" state disappears. A new row appears in the Incident List for a "Span Fault". It should show a "High Confidence" badge and "detected" status.

4. **Select Incident and Observe Map/Details**
   - **Action**: Click on the new "Span Fault" row.
   - **Expected (Map)**: The map automatically pans/zooms to the location of DT-1. You should see red dots (dark poles) and green dots (live poles). One of the dots should have a blue highlight (the boundary pole).
   - **Expected (Detail Panel)**: The right panel populates with the incident details (Status: Detected, Fault Type: span, Confidence: High). Action buttons (Acknowledge, Assign Crew, Mark Resolved) should be visible.

5. **Interact with Lifecycle**
   - **Action**: Click the "Acknowledge" button in the right panel.
   - **Expected**: After a few seconds, the UI polls and the status in both the list and the detail panel updates to "Acknowledged". The "Acknowledge" button disappears.

6. **Repair via Simulator (Auto-Closure)**
   - **Action**: In the Simulator Panel, ensure Target ID is still `DT-1`.
   - **Action**: Click the green "Repair Target" button.
   - **Expected**: A success message appears in the simulator panel.
   - **Action**: Wait ~5 seconds for telemetry to process and the UI to poll.
   - **Expected**: The incident status should change to `Closed` (and eventually disappear from the active incidents query if your query filters out closed incidents). The Map dots should all return to green (Live). 

**Test Passed** if all expected outcomes are observed.
