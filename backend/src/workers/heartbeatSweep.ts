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
  // Bulk update all poles that have timed out
  const updatedRes = await pool.query(`
    UPDATE pole_state ps
    SET 
      energized = false, 
      state_confidence = 1.0,
      reason = (CASE 
        WHEN EXISTS (
          SELECT 1 FROM poles child_p
          JOIN pole_state child_ps ON child_p.pole_id = child_ps.pole_id
          WHERE child_p.parent_pole_id = ps.pole_id
            AND child_ps.energized = true
            AND child_ps.last_event != 'power_lost'
            AND child_ps.last_seen_ts >= NOW() - INTERVAL '35 minutes'
        ) THEN 'unknown_sensor_fault'
        ELSE 'heartbeat_timeout'
      END)::pole_state_reason_enum
    FROM poles p
    WHERE ps.pole_id = p.pole_id
      AND ps.energized = true 
      AND ps.last_seen_ts < NOW() - INTERVAL '35 minutes'
    RETURNING p.dt_id, p.pole_id, ps.reason;
  `);

  if (updatedRes.rowCount === 0) return;

  const dtIds = new Set<string>();
  
  for (const row of updatedRes.rows) {
    dtIds.add(row.dt_id);
    // Log sparingly to avoid flooding the console if thousands of poles timeout at once
  }
  
  logger.info({ count: updatedRes.rowCount }, 'Poles transitioned to dark due to heartbeat timeout or sensor fault');

  // Run localization once per affected DT
  if (dtIds.size > 0) {
    import('../localization/orchestrator').then(async (mod) => {
      for (const dtId of dtIds) {
        try {
          await mod.runLocalization(dtId);
        } catch (err) {
          logger.error({ err, dtId }, 'Error running localization hook');
        }
      }
    });
  }
}
