import pool from '../db/connection';
import { logger } from '../db/connection';
import { PoleStateReason } from '../db/schema-types';

let intervalId: NodeJS.Timeout | null = null;

export function startHeartbeatSweep(intervalMs: number = 30000) {
  if (intervalId) return;

  intervalId = setInterval(async () => {
    try {
      await runSweep();
    } catch (err) {
      logger.error({ err }, 'Error during heartbeat sweep');
    }
  }, intervalMs);
  
  logger.info('Heartbeat sweep worker started');
}

export function stopHeartbeatSweep() {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
}

export async function runSweep() {
  // Find all poles that have timed out
  const res = await pool.query(`
    SELECT pole_id 
    FROM pole_state 
    WHERE energized = true 
    AND last_seen_ts < NOW() - INTERVAL '35 minutes'
  `);

  if (res.rowCount === 0) return;

  for (const row of res.rows) {
    const poleId = row.pole_id;

    // Sensor-fault check
    const childCheck = await pool.query(`
      SELECT 1 
      FROM poles p 
      JOIN pole_state ps ON p.pole_id = ps.pole_id 
      WHERE p.parent_pole_id = $1 AND ps.energized = true 
      AND ps.last_event != 'power_lost'
      AND ps.last_seen_ts >= NOW() - INTERVAL '35 minutes'
      LIMIT 1
    `, [poleId]);

    let reason: PoleStateReason = 'heartbeat_timeout';
    if (childCheck.rowCount && childCheck.rowCount > 0) {
      reason = 'unknown_sensor_fault';
    }

    await pool.query(
      `UPDATE pole_state 
       SET energized = false, reason = $1, state_confidence = 1.0 
       WHERE pole_id = $2 AND energized = true`, // And energized=true to prevent race conditions
      [reason, poleId]
    );

    const dtRes = await pool.query('SELECT dt_id FROM poles WHERE pole_id = $1', [poleId]);
    if (dtRes.rows.length > 0) {
      import('../localization/orchestrator').then(mod => {
        mod.runLocalization(dtRes.rows[0].dt_id).catch(err => {
          logger.error({ err, poleId }, 'Error running localization hook');
        });
      });
    }

    logger.info({ poleId, reason }, 'Pole transitioned to dark due to heartbeat timeout');
  }
}
