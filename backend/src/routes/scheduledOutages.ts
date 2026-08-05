import { Router } from 'express';
import pool from '../db/connection';
import 'express-async-errors';

const router = Router();

router.get('/', async (req, res) => {
  const result = await pool.query(`SELECT * FROM scheduled_outages WHERE "end" > NOW()`);
  res.json(result.rows);
});

export default router;
