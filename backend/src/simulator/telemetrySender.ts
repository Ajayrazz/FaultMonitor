import { processTelemetry } from '../services/ingest';

export interface SimulatorEvent {
  device_id: string;
  pole_id: string;
  event: string;
  energized: boolean;
  device_ts: Date;
  seq: number;
  battery_mv: number;
  rssi: number;
  fw: string;
}

/**
 * Sends telemetry directly to the ingestion pipeline, simulating network imperfections if requested.
 */
export async function sendTelemetry(events: SimulatorEvent[], realistic: boolean = true) {
  let processedEvents = [...events];

  if (realistic) {
    // 1. Duplicate some messages (~10% chance)
    const duplicates = events.filter(() => Math.random() < 0.10);
    processedEvents = [...processedEvents, ...duplicates];

    // 2. Shuffle order
    for (let i = processedEvents.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [processedEvents[i], processedEvents[j]] = [processedEvents[j], processedEvents[i]];
    }
  }

  // Process in chunks of 5 to avoid saturating the Postgres connection pool
  // and blocking the whole backend when repairing large incidents.
  const chunkSize = 5;
  for (let i = 0; i < processedEvents.length; i += chunkSize) {
    const chunk = processedEvents.slice(i, i + chunkSize);
    await Promise.all(chunk.map(async (event) => {
      if (realistic) {
        if (Math.random() < 0.15) {
          const delay = Math.random() * 2000;
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
      await processTelemetry(event);
    }));
    // Yield to the event loop and pool so other API requests can squeeze in
    await new Promise(resolve => setTimeout(resolve, 50));
  }
}
