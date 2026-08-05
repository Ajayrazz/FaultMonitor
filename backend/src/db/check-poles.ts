import pool from './connection';

const check = async () => {
  const poles = await pool.query('SELECT COUNT(*) FROM poles');
  console.log('Poles:', poles.rows[0].count);
  const ps = await pool.query('SELECT COUNT(*) FROM pole_state');
  console.log('Pole state:', ps.rows[0].count);
  process.exit(0);
};

check();
