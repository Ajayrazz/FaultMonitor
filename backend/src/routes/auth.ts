import { Router } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import pool, { logger } from '../db/connection';

const router = Router();

const loginSchema = z.object({
  username: z.string(),
  password: z.string(),
});

router.post('/login', async (req, res) => {
  try {
    const { username, password } = loginSchema.parse(req.body);

    const result = await pool.query('SELECT * FROM operators WHERE username = $1', [username]);
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const operator = result.rows[0];
    const passwordMatch = await bcrypt.compare(password, operator.password_hash);

    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const secret = process.env.JWT_SECRET || 'super_secret_jwt_key_here';
    const token = jwt.sign(
      { operatorId: operator.id, username: operator.username },
      secret,
      { expiresIn: '24h' }
    );

    res.json({ token, username: operator.username });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid input format' });
    }
    logger.error({ err }, 'Error during login');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
