import pool from '../db/connection';
import { Boundary } from './types';
import { TopologyBasis } from '../db/schema-types';

export async function calculateConfidence(boundary: Boundary): Promise<number> {
  // 1. Topology Basis
  let baseScore = boundary.topology_basis === 'recorded' ? 1.0 : 0.6;
  if (boundary.topology_basis === 'dt_level_fallback') baseScore = 0.8; // Middle ground for DT fallback

  // 2. Boundary Clarity
  let clarityMultiplier = 1.0;
  if (boundary.fault_type === 'span') {
    // Both last-live and first-dark must have devices for perfect clarity
    if (!boundary.lastLiveHasDevice || !boundary.firstDarkHasDevice) {
      clarityMultiplier = 0.5;
    }
  }

  let score = baseScore * clarityMultiplier;

  // 3. Corroboration (additive)
  // +0.1 if >= 2 independent dark poles confirm the boundary
  if (boundary.affected_poles.length >= 2) {
    score += 0.1;
  }
  
  // Cap at 1.0 before outage multiplier
  score = Math.min(1.0, score);

  // 4. Scheduled Outage Overlap (multiplicative penalty)
  const isOverlapping = await checkScheduledOutage(boundary.dt_id, boundary.feeder_id);
  if (isOverlapping) {
    score *= 0.3;
  }

  // Ensure it's at most 1.0 and at least 0
  return Math.max(0, Math.min(1.0, score));
}

async function checkScheduledOutage(dtId: string, feederId: string): Promise<boolean> {
  // Check if there is any active scheduled outage that overlaps with current time
  // scope can be 'dt' or 'feeder'
  const res = await pool.query(`
    SELECT id FROM scheduled_outages 
    WHERE status = 'active'
    AND start <= NOW() AND "end" >= NOW()
    AND (
      (scope = 'dt' AND target_id = $1)
      OR 
      (scope = 'feeder' AND target_id = $2)
    )
    LIMIT 1
  `, [dtId, feederId]);
  
  return res.rowCount > 0;
}
