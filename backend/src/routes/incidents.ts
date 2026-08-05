import { Router } from 'express';
import pool from '../db/connection';
import { transitionTicket } from '../services/ticketLifecycle';
import { GetIncidentsQuerySchema, PatchIncidentStatusSchema } from '../validation/schemas';
import 'express-async-errors';

const router = Router();

router.get('/', async (req, res) => {
  const query = GetIncidentsQuerySchema.parse(req.query);
  
  let sql = `SELECT * FROM incidents WHERE superseded_by_incident_id IS NULL`;
  const params: any[] = [];
  
  if (query.status) {
    params.push(query.status);
    sql += ` AND status = $${params.length}`;
  }
  if (query.faultType) {
    params.push(query.faultType);
    sql += ` AND fault_type = $${params.length}`;
  }
  
  // Sort by severity (feeder first, then affected_pole_count * confidence DESC)
  sql += ` ORDER BY 
    CASE WHEN fault_type = 'feeder' THEN 1 ELSE 2 END ASC,
    (affected_pole_count * confidence) DESC,
    detected_at DESC`;
    
  params.push(query.limit);
  sql += ` LIMIT $${params.length}`;
  
  params.push(query.offset);
  sql += ` OFFSET $${params.length}`;

  const result = await pool.query(sql, params);
  res.json(result.rows);
});

router.get('/:id', async (req, res) => {
  const incidentId = parseInt(req.params.id, 10);
  if (isNaN(incidentId)) {
    throw new Error('Incident ID must be a number');
  }

  // Get incident
  const incidentRes = await pool.query(`SELECT * FROM incidents WHERE id = $1`, [incidentId]);
  if (incidentRes.rowCount === 0) {
    throw new Error('Incident not found');
  }
  const incident = incidentRes.rows[0];

  // Get poles
  const polesRes = await pool.query(`
    SELECT p.pole_id, p.lat, p.lon, ps.energized, ps.reason
    FROM incident_poles ip
    JOIN poles p ON ip.pole_id = p.pole_id
    JOIN pole_state ps ON p.pole_id = ps.pole_id
    WHERE ip.incident_id = $1
  `, [incidentId]);

  // Get events
  const eventsRes = await pool.query(`
    SELECT * FROM ticket_events WHERE incident_id = $1 ORDER BY ts ASC
  `, [incidentId]);

  res.json({
    ...incident,
    poles: polesRes.rows,
    events: eventsRes.rows,
  });
});

router.patch('/:id/status', async (req, res) => {
  const incidentId = parseInt(req.params.id, 10);
  if (isNaN(incidentId)) {
    throw new Error('Incident ID must be a number');
  }

  const body = PatchIncidentStatusSchema.parse(req.body);
  
  // transitionTicket throws if invalid
  await transitionTicket(incidentId, body.status, 'system', body.note);

  const updatedRes = await pool.query(`SELECT * FROM incidents WHERE id = $1`, [incidentId]);
  res.json(updatedRes.rows[0]);
});

export default router;
