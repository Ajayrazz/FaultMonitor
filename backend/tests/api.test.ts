import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import pool from '../src/db/connection';
import request from 'supertest';
import express from 'express';
import incidentsRouter from '../src/routes/incidents';
import polesRouter from '../src/routes/poles';
import scheduledOutagesRouter from '../src/routes/scheduledOutages';
import openapiRouter from '../src/routes/openapi';
import { errorHandler } from '../src/middleware/errorHandler';
import { execSync } from 'child_process';

const app = express();
app.use(express.json());
app.use('/incidents', incidentsRouter);
app.use('/poles', polesRouter);
app.use('/scheduled-outages', scheduledOutagesRouter);
app.use('/openapi.json', openapiRouter);
app.use(errorHandler);

beforeAll(async () => {
  try {
    execSync('npm run migrate up', { 
      stdio: 'ignore', 
      env: { ...process.env, DATABASE_URL: 'postgres://postgres:postgres@localhost:5432/kspdb' } 
    });
  } catch (err) {}
});

describe('REST APIs (Phase 9)', () => {
  
  beforeEach(async () => {
    await pool.query('TRUNCATE telemetry_raw, pole_state, incident_poles, ticket_events, incidents, scheduled_outages, poles, transformers, feeders CASCADE');
    
    // Seed test data
    await pool.query(`INSERT INTO feeders (feeder_id, substation_id) VALUES ('F-1', 'SS-1')`);
    await pool.query(`INSERT INTO transformers (dt_id, lat, lon, feeder_id, capacity_kva, households_served) VALUES ('DT-1', 12.0, 77.0, 'F-1', 100, 100)`);
    await pool.query(`
      INSERT INTO poles (pole_id, lat, lon, feeder_id, dt_id, pole_type, ward, device_id, current_device_id, topology_source, fw_version) VALUES 
      ('P1', 12.001, 77.001, 'F-1', 'DT-1', 'normal', 'w1', 'd1', 'd1', 'recorded', '1.3.0'),
      ('P2', 12.002, 77.002, 'F-1', 'DT-1', 'normal', 'w1', 'd2', 'd2', 'recorded', '1.3.0')
    `);
    
    await pool.query(`
      INSERT INTO pole_state (pole_id, dt_id, energized, last_seen_ts, last_event, state_confidence, reason) VALUES
      ('P1', 'DT-1', false, NOW(), 'power_lost', 1.0, 'reported_dark'),
      ('P2', 'DT-1', true, NOW(), 'boot', 1.0, 'reported_live')
    `);

    // Insert an incident
    const incRes = await pool.query(`
      INSERT INTO incidents (dt_id, feeder_id, fault_type, boundary_pole_id, affected_pole_count, confidence, status, topology_basis, lat, lon, detected_at)
      VALUES ('DT-1', 'F-1', 'span', 'P1', 1, 0.9, 'detected', 'recorded', 12.001, 77.001, NOW())
      RETURNING id
    `);
    const incId = incRes.rows[0].id;

    await pool.query(`INSERT INTO incident_poles (incident_id, pole_id) VALUES ($1, 'P1')`, [incId]);
    await pool.query(`INSERT INTO ticket_events (incident_id, event_type, actor, note) VALUES ($1, 'created', 'system', 'detected')`, [incId]);

    // Insert scheduled outage
    await pool.query(`
      INSERT INTO scheduled_outages (scope, target_id, "start", "end", reason, status)
      VALUES ('feeder', 'F-1', NOW() - INTERVAL '1 hour', NOW() + INTERVAL '2 hours', 'maintenance', 'active')
    `);
  });

  describe('GET /incidents', () => {
    it('returns filterable, paginated list sorted by severity', async () => {
      const res = await request(app).get('/incidents?status=detected&limit=10');
      expect(res.status).toBe(200);
      expect(res.body.length).toBe(1);
      expect(res.body[0].fault_type).toBe('span');
    });

    it('returns 400 for invalid query parameters', async () => {
      const res = await request(app).get('/incidents?limit=invalid');
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET /incidents/:id', () => {
    it('returns full detail including poles and events', async () => {
      // Find the ID
      const list = await request(app).get('/incidents');
      const id = list.body[0].id;

      const res = await request(app).get(`/incidents/${id}`);
      expect(res.status).toBe(200);
      expect(res.body.id).toBe(id);
      expect(res.body.poles.length).toBe(1);
      expect(res.body.poles[0].pole_id).toBe('P1');
      expect(res.body.events.length).toBe(1);
      expect(res.body.events[0].event_type).toBe('created');
    });

    it('returns 404 for not found', async () => {
      const res = await request(app).get('/incidents/999999');
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });
  });

  describe('PATCH /incidents/:id/status', () => {
    it('updates incident status successfully', async () => {
      const list = await request(app).get('/incidents');
      const id = list.body[0].id;

      const res = await request(app)
        .patch(`/incidents/${id}/status`)
        .send({ status: 'acknowledged', note: 'Looking into it' });
      
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('acknowledged');
    });

    it('returns 409 for illegal state transition', async () => {
      const list = await request(app).get('/incidents');
      const id = list.body[0].id;

      const res = await request(app)
        .patch(`/incidents/${id}/status`)
        .send({ status: 'closed' }); // Cannot jump from detected directly to closed
      
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('ILLEGAL_STATE_TRANSITION');
    });
  });

  describe('GET /poles', () => {
    it('returns poles matching filters', async () => {
      const res = await request(app).get('/poles?dtId=DT-1&energized=true');
      expect(res.status).toBe(200);
      expect(res.body.length).toBe(1); // Only P2 is energized
      expect(res.body[0].pole_id).toBe('P2');
      expect(res.body[0].energized).toBe(true);
    });
  });

  describe('GET /poles/:id', () => {
    it('returns single pole detail with pole_state', async () => {
      const res = await request(app).get('/poles/P1');
      expect(res.status).toBe(200);
      expect(res.body.pole_id).toBe('P1');
      expect(res.body.energized).toBe(false);
      expect(res.body.reason).toBe('reported_dark');
    });
  });

  describe('GET /scheduled-outages', () => {
    it('returns active scheduled outages', async () => {
      const res = await request(app).get('/scheduled-outages');
      expect(res.status).toBe(200);
      expect(res.body.length).toBe(1);
      expect(res.body[0].reason).toBe('maintenance');
    });
  });

  describe('GET /openapi.json', () => {
    it('returns a valid OpenAPI spec', async () => {
      const res = await request(app).get('/openapi.json');
      expect(res.status).toBe(200);
      expect(res.body.openapi).toBe('3.0.0');
      expect(res.body.paths).toHaveProperty('/incidents');
    });
  });
});
