
import { Pool } from 'pg';

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'kspdb',
  password: process.env.DB_PASSWORD || 'postgres',
  port: parseInt(process.env.DB_PORT || '5432', 10),
});

const API_URL = 'http://localhost:4000/telemetry';

async function runBurst() {
  console.log('Starting Burst Load Test (5000 messages)');

  const initialCountRes = await pool.query('SELECT COUNT(*) FROM telemetry_raw');
  const initialCount = parseInt(initialCountRes.rows[0].count, 10);
  console.log(`Initial telemetry rows: ${initialCount}`);

  const start = Date.now();
  
  // Create 5000 requests
  const promises = [];
  const TOTAL = 5000;
  
  // We want to send them over 10s, but we can also just blast them as fast as possible.
  // We'll use a simple loop with no delays, just firing fetch calls.
  // To avoid exhausting local ports/sockets immediately, we use an agent or just batch them.
  const batchSize = 100;
  for (let i = 0; i < TOTAL; i += batchSize) {
    const batch = Array.from({ length: batchSize }).map((_, j) => {
      const idx = i + j;
      return fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          device_id: `test-device-${idx}`,
          pole_id: `test-pole-${idx}`,
          event: 'heartbeat',
          energized: true,
          ts: new Date().toISOString(),
          seq: 1,
          battery_mv: 3300,
          rssi: -70,
          fw: '1.2'
        })
      });
    });
    
    await Promise.all(batch);
    // Add small delay to stretch it out slightly across the 10s window to mimic a real 10s storm
    // 50 batches * 200ms = 10 seconds
    await new Promise(r => setTimeout(r, 180));
  }

  const end = Date.now();
  console.log(`Finished sending 5000 requests in ${((end - start) / 1000).toFixed(2)}s`);

  // Wait a moment for DB async writes to flush if any
  await new Promise(r => setTimeout(r, 2000));

  const finalCountRes = await pool.query('SELECT COUNT(*) FROM telemetry_raw');
  const finalCount = parseInt(finalCountRes.rows[0].count, 10);
  const inserted = finalCount - initialCount;

  console.log(`Final telemetry rows: ${finalCount}`);
  console.log(`Inserted rows: ${inserted} / ${TOTAL}`);
  
  if (inserted === TOTAL) {
    console.log('✅ Burst test PASSED. Zero data loss.');
  } else {
    console.log('❌ Burst test FAILED. Data loss detected.');
  }

  pool.end();
}

runBurst().catch(console.error);
