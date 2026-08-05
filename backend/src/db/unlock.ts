import pool from './connection';

const unlock = async () => {
  try {
    await pool.query('SELECT pg_advisory_unlock_all();');
    console.log('Unlocked');
    process.exit(0);
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
};

unlock();
