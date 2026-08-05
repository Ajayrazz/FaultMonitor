import pool from '../db/connection';
import { scheduleDebounce, cancelDebounce } from '../workers/debounceScheduler';
import { logger } from '../db/connection';
import { PoleStateReason } from '../db/schema-types';

export async function processStateTransition(
  poleId: string, 
  event: string, 
  receivedTs: Date
) {
  // Always update last_seen_ts and last_event immediately so heartbeat sweep knows the device is alive
  await pool.query(
    `UPDATE pole_state SET last_seen_ts = $1, last_event = $2 WHERE pole_id = $3`,
    [receivedTs, event, poleId]
  );

  if (event === 'power_restored' || event === 'boot') {
    // Immediate flip to energized
    cancelDebounce(poleId);
    await pool.query(
      `UPDATE pole_state 
       SET energized = true, reason = 'reported_live', state_confidence = 1.0 
       WHERE pole_id = $1`,
      [poleId]
    );
    logger.info({ poleId, event }, 'Pole energized immediately');
    
    // Localization hook
    const { rows } = await pool.query('SELECT dt_id FROM poles WHERE pole_id = $1', [poleId]);
    if (rows.length > 0) {
      import('../localization/orchestrator').then(mod => {
        mod.runLocalization(rows[0].dt_id).catch(err => {
          logger.error({ err, poleId }, 'Error running localization hook');
        });
      });
    }
  } else if (event === 'power_lost') {
    // Provisional dark: debounce for 30s
    scheduleDebounce(poleId, 30000, async () => {
      // Perform Sensor-Fault Check: if any child is live, this is a sensor fault
      const childCheck = await pool.query(`
        SELECT 1 
        FROM poles p 
        JOIN pole_state ps ON p.pole_id = ps.pole_id 
        WHERE p.parent_pole_id = $1 AND ps.energized = true AND ps.last_event != 'power_lost'
        LIMIT 1
      `, [poleId]);

      let reason: PoleStateReason = 'reported_dark';
      if (childCheck.rowCount && childCheck.rowCount > 0) {
        reason = 'unknown_sensor_fault';
      }

      await pool.query(
        `UPDATE pole_state 
         SET energized = false, reason = $1, state_confidence = 1.0 
         WHERE pole_id = $2`,
        [reason, poleId]
      );
      
      const { rows } = await pool.query('SELECT dt_id FROM poles WHERE pole_id = $1', [poleId]);
      if (rows.length > 0) {
        import('../localization/orchestrator').then(mod => {
          mod.runLocalization(rows[0].dt_id).catch(err => {
            logger.error({ err, poleId }, 'Error running localization hook');
          });
        });
      }

      logger.info({ poleId, reason }, 'Pole transitioned to dark after debounce');
    });
    logger.info({ poleId }, 'Pole power_lost received, debounce scheduled');
  } else if (event === 'heartbeat') {
    // Normal heartbeat just updates last_seen_ts (already done above)
    // If it was dark, we might want to flip it back? No, heartbeat doesn't mean power restored if it's fw 1.3?
    // Actually, if a device sends heartbeat, it has power. If it was dark, it implies power is back.
    // The spec focuses on power_restored/boot for flipping to true. Heartbeats generally happen when energized.
    // We'll leave it simple: heartbeat updates last_seen_ts.
  }
}
