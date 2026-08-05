import pool from '../db/connection';
import { transitionTicket } from './ticketLifecycle';
import { logger } from '../db/connection';

export async function runVerificationCheck(dtId?: string): Promise<void> {
  // Fetch any incident that has 0 affected poles but is not yet verified or closed
  // Also only run for the specific dtId if provided, to keep it scoped if possible.
  // Actually, Feeder faults can span DTs. It's safer to just query by affected_pole_count = 0.
  
  let query = `
    SELECT id, status, fault_type 
    FROM incidents 
    WHERE affected_pole_count = 0 
    AND status IN ('detected', 'acknowledged', 'crew_assigned', 'resolved_claimed')
  `;
  const params: string[] = [];
  
  if (dtId) {
    query += ` AND dt_id = $1`;
    params.push(dtId);
  }

  const res = await pool.query(query, params);
  
  for (const row of res.rows) {
    try {
      // 1. Transition to verified
      await transitionTicket(
        row.id, 
        'verified', 
        'system', 
        'auto-verified: all affected poles confirmed live via telemetry'
      );
      
      // 2. Immediately transition to closed (auto-closure policy)
      await transitionTicket(
        row.id,
        'closed',
        'system',
        'auto-closed following verification'
      );
      
      logger.info({ incidentId: row.id }, 'Incident auto-verified and closed via telemetry');
    } catch (err: unknown) {
      logger.error({ incidentId: row.id, err }, 'Failed to auto-verify incident');
    }
  }
}
