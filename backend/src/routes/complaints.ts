import { Router } from 'express';
import { z } from 'zod';
import pool, { logger } from '../db/connection';
import { verifyOperator } from '../middleware/auth';

const router = Router();

const createComplaintSchema = z.object({
  customer_name: z.string().min(1),
  phone: z.string().min(1),
  address_description: z.string().min(1),
});

const updateComplaintSchema = z.object({
  status: z.enum(['open', 'investigating', 'resolved']),
});

// PUBLIC: Submit a new complaint
router.post('/', async (req, res) => {
  try {
    const { customer_name, phone, address_description } = createComplaintSchema.parse(req.body);
    
    const result = await pool.query(
      `INSERT INTO customer_complaints (customer_name, phone, address_description, status) 
       VALUES ($1, $2, $3, 'open') RETURNING *`,
      [customer_name, phone, address_description]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid input data' });
    }
    logger.error({ err }, 'Error creating complaint');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PROTECTED: Get all complaints
router.get('/', verifyOperator, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM customer_complaints ORDER BY created_at DESC');
    res.json(result.rows);
  } catch (err) {
    logger.error({ err }, 'Error fetching complaints');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PROTECTED: Update complaint status
router.patch('/:id/status', verifyOperator, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = updateComplaintSchema.parse(req.body);

    const result = await pool.query(
      'UPDATE customer_complaints SET status = $1 WHERE id = $2 RETURNING *',
      [status, parseInt(id, 10)]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Complaint not found' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid input data' });
    }
    logger.error({ err }, 'Error updating complaint status');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
