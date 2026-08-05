
import { Pool } from 'pg';

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'kspdb',
  password: process.env.DB_PASSWORD || 'postgres',
  port: parseInt(process.env.DB_PORT || '5432', 10),
});

const API_URL = 'http://localhost:4000';
const DEVICE_ID = 'dev-e2e-test';
const POLE_ID = 'pole-e2e-test';
const DT_ID = 'dt-e2e-test';

async function setupTestData() {
  await pool.query('DELETE FROM telemetry_raw WHERE device_id = $1', [DEVICE_ID]);
  await pool.query('DELETE FROM incident_poles WHERE incident_id IN (SELECT id FROM incidents WHERE boundary_pole_id = $1 OR dt_id = $2)', [POLE_ID, DT_ID]);
  await pool.query('DELETE FROM incidents WHERE boundary_pole_id = $1 OR dt_id = $2', [POLE_ID, DT_ID]);
  await pool.query('DELETE FROM pole_state WHERE pole_id = $1', [POLE_ID]);
  await pool.query('DELETE FROM poles WHERE pole_id = $1', [POLE_ID]);
  await pool.query('DELETE FROM transformers WHERE dt_id = $1', [DT_ID]);
  
  await pool.query(`INSERT INTO feeders (feeder_id, substation_id) VALUES ('f1', 's1') ON CONFLICT DO NOTHING`);
  await pool.query(`INSERT INTO transformers (dt_id, feeder_id, lat, lon, capacity_kva, households_served) VALUES ($1, 'f1', 12.0, 77.0, 100, 50) ON CONFLICT DO NOTHING`, [DT_ID]);
  await pool.query(`INSERT INTO poles (pole_id, dt_id, feeder_id, lat, lon, pole_type, ward, topology_source, device_id) VALUES ($1, $2, 'f1', 12.0, 77.0, 'HT', 'W1', 'recorded', $3) ON CONFLICT DO NOTHING`, [POLE_ID, DT_ID, DEVICE_ID]);
  await pool.query(`INSERT INTO pole_state (pole_id, dt_id, energized, last_seen_ts, last_event, state_confidence, reason) VALUES ($1, $2, true, NOW(), 'heartbeat', 1.0, 'reported_live') ON CONFLICT DO NOTHING`, [POLE_ID, DT_ID]);
}

async function runTiming() {
  console.log('Starting End-to-End Timing Test');
  await setupTestData();
  console.log('Test data seeded.');

  // Send boot to reset dedup cache
  await fetch(`${API_URL}/telemetry`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      device_id: DEVICE_ID,
      pole_id: POLE_ID,
      event: 'boot',
      energized: true,
      ts: new Date().toISOString(),
      seq: 1,
      battery_mv: 3300,
      rssi: -70,
      fw: '1.2'
    })
  });
  
  // wait 1s
  await new Promise(r => setTimeout(r, 1000));

  // 1. Fault Occurrence
  const startFault = Date.now();
  await fetch(`${API_URL}/telemetry`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      device_id: DEVICE_ID,
      pole_id: POLE_ID,
      event: 'power_lost',
      energized: false,
      ts: new Date().toISOString(),
      seq: 2,
      battery_mv: 3300,
      rssi: -70,
      fw: '1.2'
    })
  });

  console.log('power_lost sent. Polling for incident...');

  let incidentId = null;
  let faultLatency = 0;
  
  // Poll GET /incidents
  for (let i = 0; i < 120; i++) {
    const res = await fetch(`${API_URL}/incidents`);
    const data = await res.json();
    const incidents = Array.isArray(data) ? data : data.data || [];
    const incident = incidents.find((inc: any) => inc.dt_id === DT_ID);
    if (incident) {
      faultLatency = Date.now() - startFault;
      incidentId = incident.id;
      console.log(`✅ Fault detected! Latency: ${faultLatency}ms (Target: < 120000ms)`);
      break;
    }
    await new Promise(r => setTimeout(r, 1000));
  }

  if (!incidentId) {
    console.log('❌ Fault not detected within 120s.');
    pool.end();
    return;
  }

  // 2. Restoration
  console.log('Simulating power_restored...');
  const startRestoration = Date.now();
  await fetch(`${API_URL}/telemetry`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      device_id: DEVICE_ID,
      pole_id: POLE_ID,
      event: 'power_restored',
      energized: true,
      ts: new Date().toISOString(),
      seq: 3,
      battery_mv: 3300,
      rssi: -70,
      fw: '1.2'
    })
  });

  let verifiedLatency = 0;
  let verified = false;

  // Poll GET /incidents/:id
  for (let i = 0; i < 120; i++) {
    const res = await fetch(`${API_URL}/incidents/${incidentId}`);
    const data = await res.json();
    if (data.status === 'verified' || data.status === 'closed') {
      verifiedLatency = Date.now() - startRestoration;
      verified = true;
      console.log(`✅ Restoration auto-verified! Latency: ${verifiedLatency}ms (Target: < 120000ms)`);
      break;
    }
    await new Promise(r => setTimeout(r, 1000));
  }

  if (!verified) {
    console.log('❌ Restoration not verified within 120s.');
  }

  pool.end();
}

runTiming().catch(console.error);
