import pool from '../db/connection';
import { runSweep } from '../workers/heartbeatSweep';
import { runLocalization } from '../localization/orchestrator';

export async function injectNoise(type: 'dead_sensor' | 'scheduled_outage', targetId: string) {
  if (type === 'dead_sensor') {
    // Force a heartbeat timeout by pushing last_seen_ts 40 mins into the past
    // This will cause the sweep to pick it up and trigger a sensor fault
    // (Wait, only if it has a live child. If it doesn't have a live child, it will just become heartbeat_timeout, which IS a boundary fault!)
    // Wait, the prompt says "pick a random live pole, simply stop its heartbeats... this must NOT produce an incident".
    // If it's a leaf node, and it stops heartbeating, it *would* normally produce an incident (as a span fault), unless we specify it has a live child.
    // Actually, "pick a random live pole, simply stop its heartbeats... this must NOT produce an incident". The assignment says:
    // "pick a random live pole... this must NOT produce an incident... pole flagged as sensor fault only".
    // To guarantee it becomes a sensor fault, we must pick a pole that has a live child.
    
    let targetPoleId = targetId;
    if (targetId === 'random') {
      const res = await pool.query(`
        SELECT p.pole_id 
        FROM poles p 
        JOIN poles c ON c.parent_pole_id = p.pole_id 
        JOIN pole_state ps_c ON ps_c.pole_id = c.pole_id 
        WHERE ps_c.energized = true 
        LIMIT 1
      `);
      if (res.rowCount === 0) throw new Error('No valid pole with live child found for dead sensor test');
      targetPoleId = res.rows[0].pole_id;
    }
    
    // Set its last_seen_ts to old
    await pool.query(
      `UPDATE pole_state SET last_seen_ts = NOW() - INTERVAL '40 minutes' WHERE pole_id = $1`,
      [targetPoleId]
    );
    
    // Force the sweep to run immediately
    await runSweep();
    
    return { applied: true, targetPoleId };
  } else if (type === 'scheduled_outage') {
    // Insert a scheduled outage covering the current time
    // scope = 'feeder' or 'dt'
    
    // Check if target is feeder or DT
    const feederCheck = await pool.query('SELECT feeder_id FROM feeders WHERE feeder_id = $1', [targetId]);
    let scope = 'feeder';
    if (feederCheck.rowCount === 0) {
      scope = 'dt';
    }
    
    await pool.query(`
      INSERT INTO scheduled_outages (scope, target_id, start, "end", reason, status)
      VALUES ($1, $2, NOW() - INTERVAL '1 hour', NOW() + INTERVAL '2 hours', 'Tree trimming', 'active')
    `, [scope, targetId]);
    
    return { applied: true };
  }
  
  throw new Error(`Unknown noise type: ${type}`);
}
