import { Pool, types } from 'pg';
import pino from 'pino';

// OID 1114 is for timestamp without time zone.
// By default, pg parses this as local system time.
// Since our Neon DB stores all timestamps in UTC, we force it to parse as UTC by appending 'Z'.
types.setTypeParser(1114, function(stringValue) {
  return new Date(stringValue + 'Z');
});

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
});

const pool = new Pool(
  process.env.DATABASE_URL 
    ? { connectionString: process.env.DATABASE_URL }
    : {
        user: process.env.DB_USER || 'postgres',
        host: process.env.DB_HOST || 'localhost',
        database: process.env.DB_NAME || 'kspdb',
        password: process.env.DB_PASSWORD || 'postgres',
        port: parseInt(process.env.DB_PORT || '5432', 10),
      }
);

export const connectWithRetry = async (retries = 5, delay = 2000): Promise<void> => {
  for (let i = 0; i < retries; i++) {
    try {
      await pool.query('SELECT 1');
      logger.info('Successfully connected to the database');
      return;
    } catch (err) {
      logger.warn(`Failed to connect to database (attempt ${i + 1}/${retries}). Retrying in ${delay}ms...`);
      if (i === retries - 1) {
        logger.error('Could not connect to the database after maximum retries');
        // Do not crash, let the health check report degraded status
        return;
      }
      await new Promise((res) => setTimeout(res, delay));
    }
  }
};

export const checkDbConnection = async (): Promise<boolean> => {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch (error) {
    return false;
  }
};

export default pool;
