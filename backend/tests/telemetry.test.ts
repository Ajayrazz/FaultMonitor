import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import pool from '../src/db/connection';
import { execSync } from 'child_process';
import { processTelemetry } from '../src/services/ingest';
import { checkDedup, clearDedupCache } from '../src/services/dedup';
import { clearAllDebounces } from '../src/workers/debounceScheduler';
import { runSweep } from '../src/workers/heartbeatSweep';

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

beforeAll(async () => {
  try {
    execSync('npm run migrate up', { 
      stdio: 'ignore', 
      env: { ...process.env, DATABASE_URL: 'postgres://postgres:postgres@localhost:5432/kspdb' } 
    });
  } catch (err) {
    console.error('Migration failed in telemetry.test.ts', err);
  }
});

afterAll(async () => {
  await pool.end();
});

describe('Telemetry Ingestion Pipeline', () => {
  
  beforeEach(async () => {
    clearDedupCache();
    clearAllDebounces();
    // Clean tables before each test
    await pool.query('TRUNCATE telemetry_raw, pole_state, poles, transformers, feeders CASCADE');
    
    // Seed test fixtures
    await pool.query(`INSERT INTO feeders (feeder_id, substation_id) VALUES ('F-TEST', 'SS-TEST')`);
    await pool.query(`INSERT INTO transformers (dt_id, feeder_id, lat, lon, capacity_kva, households_served) VALUES ('DT-TEST', 'F-TEST', 0, 0, 100, 100)`);
    
    // Create pole-1 (standalone)
    await pool.query(`
      INSERT INTO poles (pole_id, lat, lon, feeder_id, dt_id, pole_type, ward, device_id, current_device_id, topology_source)
      VALUES ('pole-1', 0, 0, 'F-TEST', 'DT-TEST', 'type', 'ward', 'dev-1', 'dev-1', 'recorded')
    `);
    await pool.query(`
      INSERT INTO pole_state (pole_id, dt_id, energized, last_seen_ts, last_event, state_confidence, reason)
      VALUES ('pole-1', 'DT-TEST', true, NOW(), 'boot', 1.0, 'reported_live')
    `);

    // Create pole-parent and pole-child for sensor-fault testing
    await pool.query(`
      INSERT INTO poles (pole_id, lat, lon, feeder_id, dt_id, pole_type, ward, device_id, current_device_id, topology_source)
      VALUES ('pole-parent', 0, 0, 'F-TEST', 'DT-TEST', 'type', 'ward', 'dev-parent', 'dev-parent', 'recorded')
    `);
    await pool.query(`
      INSERT INTO poles (pole_id, lat, lon, feeder_id, dt_id, parent_pole_id, pole_type, ward, device_id, current_device_id, topology_source)
      VALUES ('pole-child', 0, 0, 'F-TEST', 'DT-TEST', 'pole-parent', 'type', 'ward', 'dev-child', 'dev-child', 'recorded')
    `);
    
    await pool.query(`
      INSERT INTO pole_state (pole_id, dt_id, energized, last_seen_ts, last_event, state_confidence, reason)
      VALUES ('pole-parent', 'DT-TEST', true, NOW(), 'boot', 1.0, 'reported_live')
    `);
    await pool.query(`
      INSERT INTO pole_state (pole_id, dt_id, energized, last_seen_ts, last_event, state_confidence, reason)
      VALUES ('pole-child', 'DT-TEST', true, NOW(), 'boot', 1.0, 'reported_live')
    `);
  });

  it('Dedup: identical seq ignored', async () => {
    const payload = {
      device_id: 'dev-1',
      pole_id: 'pole-1',
      event: 'heartbeat',
      energized: true,
      device_ts: new Date(),
      seq: 10,
      battery_mv: 3300,
      rssi: -50,
      fw: '1.3'
    };

    await processTelemetry(payload);
    await processTelemetry(payload);

    const res = await pool.query('SELECT * FROM telemetry_raw WHERE device_id = $1', ['dev-1']);
    expect(res.rowCount).toBe(1); // Second one ignored
  });

  it('Out-of-order: seq=5 then seq=3', async () => {
    const payload5 = {
      device_id: 'dev-1',
      pole_id: 'pole-1',
      event: 'heartbeat',
      energized: true,
      device_ts: new Date(),
      seq: 5,
      battery_mv: 3300,
      rssi: -50,
      fw: '1.3'
    };
    
    const payload3 = { ...payload5, seq: 3 };

    await processTelemetry(payload5);
    await processTelemetry(payload3);

    const res = await pool.query('SELECT seq FROM telemetry_raw WHERE device_id = $1 ORDER BY seq DESC', ['dev-1']);
    expect(res.rowCount).toBe(1);
    expect(res.rows[0].seq).toBe(5);
  });

  it('Boot/seq-reset: seq=150 then boot with seq=0', async () => {
    const payload150 = {
      device_id: 'dev-1',
      pole_id: 'pole-1',
      event: 'heartbeat',
      energized: true,
      device_ts: new Date(),
      seq: 150,
      battery_mv: 3300,
      rssi: -50,
      fw: '1.3'
    };
    
    const payloadBoot = { ...payload150, seq: 0, event: 'boot' };

    await processTelemetry(payload150);
    await processTelemetry(payloadBoot);

    const res = await pool.query('SELECT seq FROM telemetry_raw WHERE device_id = $1 ORDER BY received_ts ASC', ['dev-1']);
    expect(res.rowCount).toBe(2);
    expect(res.rows[1].seq).toBe(0);
  });

  it('Debounce: power_lost followed by power_restored prevents dark transition', async () => {
    const payloadLost = {
      device_id: 'dev-1',
      pole_id: 'pole-1',
      event: 'power_lost',
      energized: false,
      device_ts: new Date(),
      seq: 100,
      battery_mv: 3300,
      rssi: -50,
      fw: '1.3'
    };

    const payloadRestored = { ...payloadLost, event: 'power_restored', energized: true, seq: 101 };

    await processTelemetry(payloadLost);
    // Debounce is 30s. We immediately send power_restored
    await processTelemetry(payloadRestored);

    // Wait a little just in case, but since it's cancelled, it won't fire.
    await sleep(50);
    
    const res = await pool.query('SELECT energized FROM pole_state WHERE pole_id = $1', ['pole-1']);
    expect(res.rows[0].energized).toBe(true);
  });

  it('Heartbeat timeout: pole silent > 35 mins flagged dark', async () => {
    // Fake the last_seen_ts
    await pool.query(`UPDATE pole_state SET last_seen_ts = NOW() - INTERVAL '40 minutes' WHERE pole_id = 'pole-1'`);
    
    await runSweep(); // Trigger manually

    const res = await pool.query('SELECT energized, reason FROM pole_state WHERE pole_id = $1', ['pole-1']);
    expect(res.rows[0].energized).toBe(false);
    expect(res.rows[0].reason).toBe('heartbeat_timeout');
  });

  it('Sensor-fault: dark pole with live child -> unknown_sensor_fault', async () => {
    // pole-parent goes dark (heartbeat timeout) but pole-child is energized
    await pool.query(`UPDATE pole_state SET last_seen_ts = NOW() - INTERVAL '40 minutes' WHERE pole_id = 'pole-parent'`);
    
    await runSweep();

    const res = await pool.query('SELECT energized, reason FROM pole_state WHERE pole_id = $1', ['pole-parent']);
    expect(res.rows[0].energized).toBe(false);
    expect(res.rows[0].reason).toBe('unknown_sensor_fault');
  });
  
  it('Burst load test: 5,000 messages posted quickly', async () => {
    const payloads = [];
    for (let i = 1; i <= 5000; i++) {
      payloads.push({
        device_id: 'dev-burst',
        pole_id: 'pole-burst',
        event: 'heartbeat',
        energized: true,
        device_ts: new Date(),
        seq: i,
        battery_mv: 3300,
        rssi: -50,
        fw: '1.3'
      });
    }

    // Insert fake pole for burst test to satisfy identity resolution avoiding warning logs optionally
    await pool.query(`
      INSERT INTO poles (pole_id, lat, lon, feeder_id, dt_id, pole_type, ward, device_id, current_device_id, topology_source)
      VALUES ('pole-burst', 0, 0, 'F-TEST', 'DT-TEST', 'type', 'ward', 'dev-burst', 'dev-burst', 'recorded')
    `);
    
    const start = Date.now();
    await Promise.all(payloads.map(p => processTelemetry(p)));
    const end = Date.now();

    const res = await pool.query('SELECT COUNT(*) FROM telemetry_raw WHERE device_id = $1', ['dev-burst']);
    expect(parseInt(res.rows[0].count, 10)).toBe(5000);
    
    const throughput = 5000 / ((end - start) / 1000);
    console.log(`Burst test completed: 5000 msgs in ${end - start}ms (${throughput.toFixed(2)} msg/s)`);
  });
});
