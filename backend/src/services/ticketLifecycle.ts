import pool from '../db/connection';
import { IncidentStatus, Incident } from '../db/schema-types';

export class InvalidStateTransitionError extends Error {
  constructor(from: IncidentStatus, to: IncidentStatus) {
    super(`Invalid status transition from ${from} to ${to}`);
    this.name = 'InvalidStateTransitionError';
  }
}

const LEGAL_TRANSITIONS: Record<IncidentStatus, Set<IncidentStatus>> = {
  'detected': new Set(['acknowledged', 'crew_assigned', 'resolved_claimed', 'verified']),
  'acknowledged': new Set(['crew_assigned', 'resolved_claimed', 'verified']),
  'crew_assigned': new Set(['resolved_claimed', 'verified']),
  'resolved_claimed': new Set(['verified']), // Can only go to verified
  'verified': new Set(['closed']),
  'closed': new Set()
};

export interface TransitionResult {
  incident: Incident;
  verification_mismatch: boolean;
  still_dark_count: number;
}

export async function transitionTicket(
  incidentId: number, 
  newStatus: IncidentStatus, 
  actor: string, 
  note?: string
): Promise<TransitionResult> {
  // 1. Fetch current incident
  const res = await pool.query('SELECT * FROM incidents WHERE id = $1', [incidentId]);
  if (res.rowCount === 0) {
    throw new Error(`Incident ${incidentId} not found`);
  }
  
  const incident: Incident = res.rows[0];
  const currentStatus = incident.status;

  // 2. Validate transition
  if (!LEGAL_TRANSITIONS[currentStatus].has(newStatus)) {
    throw new InvalidStateTransitionError(currentStatus, newStatus);
  }

  // 3. Perform transition (update status and timestamp)
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    let updateQuery = `UPDATE incidents SET status = $1`;
    const updateParams: any[] = [newStatus, incidentId];
    
    if (newStatus === 'resolved_claimed') {
      updateQuery += `, resolved_claimed_at = NOW()`;
    } else if (newStatus === 'verified') {
      updateQuery += `, verified_at = NOW()`;
    } else if (newStatus === 'closed') {
      updateQuery += `, closed_at = NOW()`;
    }
    
    updateQuery += ` WHERE id = $2 RETURNING *`;
    
    const updateRes = await client.query(updateQuery, updateParams);
    const updatedIncident = updateRes.rows[0];

    // 4. Record the event
    await client.query(`
      INSERT INTO ticket_events (incident_id, event_type, actor, ts, note)
      VALUES ($1, $2, $3, NOW(), $4)
    `, [incidentId, newStatus, actor, note || null]);

    await client.query('COMMIT');

    // 5. Compute verification mismatch if applicable
    let verification_mismatch = false;
    let still_dark_count = 0;
    
    if (newStatus === 'resolved_claimed') {
      still_dark_count = updatedIncident.affected_pole_count;
      if (still_dark_count > 0) {
        verification_mismatch = true;
      }
    }

    return {
      incident: updatedIncident,
      verification_mismatch,
      still_dark_count
    };
    
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
