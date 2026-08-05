import { Router } from 'express';
import pool from '../db/connection';
import { GetPolesQuerySchema } from '../validation/schemas';
import 'express-async-errors';

const router = Router();

router.get('/', async (req, res) => {
  const query = GetPolesQuerySchema.parse(req.query);
  
  let sql = `
    SELECT p.*, ps.energized, ps.reason, ps.last_seen_ts, ps.last_event
    FROM poles p
    JOIN pole_state ps ON p.pole_id = ps.pole_id
    WHERE 1=1
  `;
  const params: any[] = [];
  
  if (query.dtId) {
    params.push(query.dtId);
    sql += ` AND p.dt_id = $${params.length}`;
  }
  
  if (query.energized !== undefined) {
    params.push(query.energized === 'true');
    sql += ` AND ps.energized = $${params.length}`;
  }
  
  if (query.bbox) {
    const [minLon, minLat, maxLon, maxLat] = query.bbox.split(',').map(Number);
    if (!isNaN(minLon) && !isNaN(minLat) && !isNaN(maxLon) && !isNaN(maxLat)) {
      params.push(minLat, maxLat, minLon, maxLon);
      sql += ` AND p.lat BETWEEN $${params.length - 3} AND $${params.length - 2}`;
      sql += ` AND p.lon BETWEEN $${params.length - 1} AND $${params.length}`;
    }
  }

  params.push(query.limit);
  sql += ` LIMIT $${params.length}`;
  
  params.push(query.offset);
  sql += ` OFFSET $${params.length}`;

  const result = await pool.query(sql, params);
  res.json(result.rows);
});

router.get('/:id', async (req, res) => {
  const poleId = req.params.id;
  const result = await pool.query(`
    SELECT p.*, ps.energized, ps.reason, ps.last_seen_ts, ps.last_event, ps.state_confidence
    FROM poles p
    JOIN pole_state ps ON p.pole_id = ps.pole_id
    WHERE p.pole_id = $1
  `, [poleId]);

  if (result.rowCount === 0) {
    throw new Error('Pole not found');
  }

  res.json(result.rows[0]);
});

export default router;
