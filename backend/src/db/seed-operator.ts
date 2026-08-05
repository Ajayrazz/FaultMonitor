import { logger } from './connection';
import bcrypt from 'bcrypt';
import pool from './connection';

const seedOperator = async () => {
  try {
    const hash = await bcrypt.hash('password123', 10);
    await pool.query(
      'INSERT INTO operators (username, password_hash) VALUES ($1, $2) ON CONFLICT (username) DO NOTHING',
      ['admin', hash]
    );
    logger.info('Operator seeded successfully.');
    process.exit(0);
  } catch (error) {
    logger.error({ err: error }, 'Error during operator seeding');
    process.exit(1);
  }
};

seedOperator();
