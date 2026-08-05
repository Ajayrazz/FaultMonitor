import { processTelemetry } from '../services/ingest';
import { TelemetryRaw } from '../db/schema-types';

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

  // Send all sequentially, but simulating delays for realistic Mode
  const promises = processedEvents.map(async (event) => {
    if (realistic) {
      // 15% chance to delay by up to 2 seconds
      if (Math.random() < 0.15) {
        const delay = Math.random() * 2000;
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
    await processTelemetry(event);
  });

  // Since simulator is often called in background or we just await it for tests, 
  // we can Promise.all it. The ingestion pipeline uses transactions and row locks.
  await Promise.all(promises);
}
