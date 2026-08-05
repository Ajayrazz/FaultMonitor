import pool from './connection';
import { logger } from './connection';
import bcrypt from 'bcrypt';

const run = async () => {
  try {
    // 1. Create Enums and Tables
    await pool.query(`
      DO $$ BEGIN
        CREATE TYPE complaint_status_enum AS ENUM ('open', 'investigating', 'resolved');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS customer_complaints (
        id SERIAL PRIMARY KEY,
        customer_name VARCHAR(255) NOT NULL,
        phone VARCHAR(50) NOT NULL,
        address_description TEXT NOT NULL,
        status complaint_status_enum NOT NULL DEFAULT 'open',
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS operators (
        id SERIAL PRIMARY KEY,
        username VARCHAR(255) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
    `);

    // 2. Insert Admin Operator
    const hash = await bcrypt.hash('password123', 10);
    await pool.query(
      'INSERT INTO operators (username, password_hash) VALUES ($1, $2) ON CONFLICT (username) DO NOTHING',
      ['admin', hash]
    );

    logger.info('Force migration and operator seed completed successfully!');
    process.exit(0);
  } catch (error) {
    logger.error({ err: error }, 'Error during force migration');
    process.exit(1);
  }
};

run();
