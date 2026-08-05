import pool from '../db/connection';
import { logger } from '../db/connection';
import { checkDedup } from './dedup';
import { processStateTransition } from './stateEngine';
import { TelemetryRaw } from '../db/schema-types';

export async function processTelemetry(payload: Omit<TelemetryRaw, 'id' | 'received_ts'>) {
  const { device_id, pole_id, event, energized, device_ts, seq, battery_mv, rssi, fw } = payload;
  const receivedTs = new Date(); // Server-assigned received time

  // 1. Identity Resolution & Check if pole exists
  const poleCheck = await pool.query(`SELECT current_device_id FROM poles WHERE pole_id = $1`, [pole_id]);
  
  if (poleCheck.rowCount === 0) {
    logger.warn({ device_id, pole_id }, 'Received telemetry for unknown pole_id. Storing in raw but skipping state engine.');
    // We can still store it in telemetry_raw
  } else {
    const currentDeviceId = poleCheck.rows[0].current_device_id;
    if (currentDeviceId !== device_id) {
      logger.info({ pole_id, old_device_id: currentDeviceId, new_device_id: device_id }, 'Device swap detected. Updating current_device_id.');
      await pool.query(`UPDATE poles SET current_device_id = $1 WHERE pole_id = $2`, [device_id, pole_id]);
    }
  }

  // 2. Dedup Check
  const isAccepted = await checkDedup(device_id, seq, event);
  
  if (!isAccepted) {
    logger.debug({ device_id, seq }, 'Payload rejected as stale or duplicate.');
    return; // Don't write to DB or change state
  }

  // 3. Write to telemetry_raw
  await pool.query(
    `INSERT INTO telemetry_raw 
     (device_id, pole_id, event, energized, device_ts, received_ts, seq, battery_mv, rssi, fw)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [device_id, pole_id, event, energized, device_ts, receivedTs, seq, battery_mv, rssi, fw]
  );
  
  logger.debug({ device_id, seq }, 'Payload accepted and stored.');

  // 4. Handoff to State Engine (only if pole exists)
  if (poleCheck.rowCount && poleCheck.rowCount > 0) {
    // Process state transitions asynchronously (we await it here so if there's a test it blocks, 
    // but in express handler we won't wait for this to finish before returning 202)
    processStateTransition(pole_id, event, receivedTs).catch(err => {
      logger.error({ err, pole_id }, 'Error processing state transition');
    });
  }
}
