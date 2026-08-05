
import { Pool } from 'pg';

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'kspdb',
  password: process.env.DB_PASSWORD || 'postgres',
  port: parseInt(process.env.DB_PORT || '5432', 10),
});

const API_URL = 'http://localhost:4000/incidents';

async function runUiLoad() {
  console.log('Starting UI Load Test');

  console.log('Seeding 5000 active incidents...');
  // Ensure we have at least 1 pole to link these to
  await pool.query(`INSERT INTO feeders (feeder_id, substation_id) VALUES ('f-ui', 's1') ON CONFLICT DO NOTHING`);
  await pool.query(`INSERT INTO transformers (dt_id, feeder_id, lat, lon, capacity_kva, households_served) VALUES ('dt-ui', 'f-ui', 12.0, 77.0, 100, 50) ON CONFLICT DO NOTHING`);
  await pool.query(`INSERT INTO poles (pole_id, dt_id, feeder_id, topology_source, lat, lon, pole_type, ward) VALUES ('pole-ui', 'dt-ui', 'f-ui', 'recorded', 12.0, 77.0, 'HT', 'W1') ON CONFLICT DO NOTHING`);

  // Bulk insert 5000 incidents using raw query to bypass any API logic
  const values = [];
  for (let i = 0; i < 5000; i++) {
    values.push(`('pole-ui', 'dt-ui', 'f-ui', 'detected', 'span', 0.9, 1, 'recorded', 12.0, 77.0, NOW())`);
  }
  
  // We chunk them slightly if it's too large, but 5000 in one VALUES clause is fine in PG
  await pool.query(`INSERT INTO incidents (boundary_pole_id, dt_id, feeder_id, status, fault_type, confidence, affected_pole_count, topology_basis, lat, lon, detected_at) VALUES ${values.join(',')}`);

  console.log('Seed complete. Measuring API load time...');

  // Measure GET /incidents (page 1)
  const start = Date.now();
  const res = await fetch(`${API_URL}`);
  await res.json();
  const latency = Date.now() - start;

  console.log(`GET /incidents took ${latency}ms (Target: < 2000ms)`);
  if (latency < 2000) {
    console.log('✅ UI load test PASSED.');
  } else {
    console.log('❌ UI load test FAILED.');
  }

  // Cleanup seeded incidents
  console.log('Cleaning up seeded data...');
  await pool.query(`DELETE FROM incidents WHERE dt_id = 'dt-ui'`);
  await pool.query(`DELETE FROM poles WHERE pole_id = 'pole-ui'`);
  await pool.query(`DELETE FROM transformers WHERE dt_id = 'dt-ui'`);
  
  pool.end();
}

runUiLoad().catch(console.error);
