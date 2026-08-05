import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Pool } from 'pg';
import runner from 'node-pg-migrate';
import path from 'path';

let pool: Pool;

// Ensure we have a database connection and migrations are run
beforeAll(async () => {
  pool = new Pool({
    user: process.env.DB_USER || 'postgres',
    host: process.env.DB_HOST || 'localhost',
    database: process.env.DB_NAME || 'kspdb',
    password: process.env.DB_PASSWORD || 'postgres',
    port: parseInt(process.env.DB_PORT || '5432', 10),
  });

  try {
    const client = await pool.connect();
    
    // Run migrations up to ensure schema exists
    await runner({
      dbClient: client,
      dir: path.join(__dirname, '../migrations'),
      direction: 'up',
      migrationsTable: 'pgmigrations',
      log: () => {}, // silence logs during tests
    });
    
    client.release();
  } catch (err) {
    console.error('Test DB setup failed', err);
  }
});

afterAll(async () => {
  await pool.end();
});

describe('Database Schema Constraints', () => {
  it('should have all 9 required tables', async () => {
    const res = await pool.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
    `);
    
    const tables = res.rows.map(row => row.table_name);
    const requiredTables = [
      'feeders', 'transformers', 'poles', 'telemetry_raw', 
      'pole_state', 'scheduled_outages', 'incidents', 
      'incident_poles', 'ticket_events'
    ];
    
    for (const table of requiredTables) {
      expect(tables).toContain(table);
    }
  });

  it('FK constraint: inserting a pole with non-existent dt_id fails', async () => {
    // Attempt to insert a pole directly
    await expect(pool.query(`
      INSERT INTO poles (pole_id, lat, lon, feeder_id, dt_id, pole_type, ward) 
      VALUES ('pole-1', 10.0, 20.0, 'f1', 'non-existent-dt', 'normal', 'w1')
    `)).rejects.toThrow(/violates foreign key constraint "poles_dt_id_fkey"/);
  });

  it('Enum constraint: inserting an invalid status value on incidents fails', async () => {
    // Attempt to insert an incident with invalid status
    await expect(pool.query(`
      INSERT INTO incidents (fault_type, dt_id, feeder_id, lat, lon, affected_pole_count, confidence, topology_basis, status, detected_at) 
      VALUES ('span', 'dt-1', 'f-1', 10.0, 20.0, 5, 0.9, 'recorded', 'invalid_status', now())
    `)).rejects.toThrow(/invalid input value for enum incident_status_enum/);
  });
});
