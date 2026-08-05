
import { Pool } from 'pg';

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'kspdb',
  password: process.env.DB_PASSWORD || 'postgres',
  port: parseInt(process.env.DB_PORT || '5432', 10),
});

const API_URL = 'http://localhost:4000/telemetry';

async function runSustained() {
  console.log('Starting Sustained Throughput Test (500 msg/s for 60s)');
  const initialCountRes = await pool.query('SELECT COUNT(*) FROM telemetry_raw');
  const initialCount = parseInt(initialCountRes.rows[0].count, 10);
  console.log(`Initial telemetry rows: ${initialCount}`);

  let successCount = 0;
  let errorCount = 0;

  const DURATION_SEC = 60;
  const RATE_PER_SEC = 500;
  const BATCH_SIZE = 50; // 10 batches of 50 per second
  const INTERVAL_MS = 100;

  const start = Date.now();
  let batchesSent = 0;
  const totalBatches = DURATION_SEC * (1000 / INTERVAL_MS);

  const timer = setInterval(async () => {
    if (batchesSent >= totalBatches) {
      clearInterval(timer);
      return;
    }
    
    batchesSent++;
    const promises = Array.from({ length: BATCH_SIZE }).map(async (_, idx) => {
      try {
        await fetch(API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            device_id: `sustained-${batchesSent}-${idx}`,
            pole_id: `sustained-pole-${batchesSent}-${idx}`,
            event: 'heartbeat',
            energized: true,
            ts: new Date().toISOString(),
            seq: 1,
            battery_mv: 3300,
            rssi: -70,
            fw: '1.2'
          })
        });
        successCount++;
      } catch (e) {
        errorCount++;
      }
    });

    await Promise.all(promises);
  }, INTERVAL_MS);

  // Wait for exactly DURATION_SEC + 5s buffer
  await new Promise(r => setTimeout(r, (DURATION_SEC * 1000) + 5000));
  
  const end = Date.now();
  console.log(`Finished test in ${((end - start) / 1000).toFixed(2)}s`);

  const finalCountRes = await pool.query('SELECT COUNT(*) FROM telemetry_raw');
  const finalCount = parseInt(finalCountRes.rows[0].count, 10);
  const inserted = finalCount - initialCount;

  console.log(`Total Sent: ${successCount + errorCount} (${successCount} OK, ${errorCount} ERR)`);
  console.log(`Inserted rows in DB: ${inserted}`);
  
  if (successCount >= RATE_PER_SEC * DURATION_SEC && errorCount === 0) {
    console.log('✅ Sustained throughput test PASSED.');
  } else {
    console.log('❌ Sustained throughput test FAILED or dropped packets.');
  }

  pool.end();
}

runSustained().catch(console.error);
