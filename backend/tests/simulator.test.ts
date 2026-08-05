import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import pool from '../src/db/connection';
import request from 'supertest';
import express from 'express';
import simulatorRouter from '../src/routes/simulator';
import { execSync } from 'child_process';
import { clearTreeCache } from '../src/topology/cache';
import { clearAllDebounces, triggerAllDebounces } from '../src/workers/debounceScheduler';
import { runLocalization } from '../src/localization/orchestrator';
import { clearDedupCache } from '../src/services/dedup';

const app = express();
app.use(express.json());
app.use('/simulator', simulatorRouter);

beforeAll(async () => {
  try {
    execSync('npm run migrate up', { 
      stdio: 'ignore', 
      env: { ...process.env, DATABASE_URL: 'postgres://postgres:postgres@localhost:5432/kspdb' } 
    });
  } catch (err) {
    console.error('Migration failed in simulator.test.ts', err);
  }
});

describe('Simulator & Fault Injection', () => {

  beforeEach(async () => {
    clearTreeCache();
    clearDedupCache();
    await pool.query('TRUNCATE telemetry_raw, pole_state, incident_poles, ticket_events, incidents, scheduled_outages, poles, transformers, feeders CASCADE');
    
    // Create 1 feeder, 1 DT, 4 poles (tree)
    await pool.query(`INSERT INTO feeders (feeder_id, substation_id) VALUES ('F-1', 'SS-1')`);
    await pool.query(`INSERT INTO transformers (dt_id, lat, lon, feeder_id, capacity_kva, households_served) VALUES 
      ('DT-1', 12.000, 77.000, 'F-1', 100, 100),
      ('DT-2', 12.010, 77.010, 'F-1', 100, 100)
    `);
    await pool.query(`
      INSERT INTO poles (pole_id, lat, lon, feeder_id, dt_id, parent_pole_id, pole_type, ward, device_id, current_device_id, topology_source, fw_version) VALUES 
      ('P1', 12.001, 77.001, 'F-1', 'DT-1', NULL, 'normal', 'w1', 'd1', 'd1', 'recorded', '1.3.0'),
      ('P2', 12.002, 77.002, 'F-1', 'DT-1', 'P1', 'normal', 'w1', 'd2', 'd2', 'recorded', '1.3.0'),
      ('P3', 12.003, 77.003, 'F-1', 'DT-1', 'P2', 'normal', 'w1', 'd3', 'd3', 'recorded', '1.3.0'),
      ('P4', 12.004, 77.004, 'F-1', 'DT-1', 'P1', 'normal', 'w1', 'd4', 'd4', 'recorded', '1.3.0'),
      ('P5', 12.011, 77.011, 'F-1', 'DT-2', NULL, 'normal', 'w1', 'd5', 'd5', 'recorded', '1.3.0')
    `);
    
    // Both energized initially
    for (const p of ['P1', 'P2', 'P3', 'P4', 'P5']) {
      await pool.query(`
        INSERT INTO pole_state (pole_id, dt_id, energized, last_seen_ts, last_event, state_confidence, reason)
        VALUES ($1, $2, true, NOW(), 'boot', 1.0, 'reported_live')
      `, [p, p === 'P5' ? 'DT-2' : 'DT-1']);
    }
  });

  const getIncidents = async () => {
    const res = await pool.query('SELECT * FROM incidents ORDER BY id ASC');
    return res.rows;
  };

  it('Span fault via simulator -> exactly one incident appears', async () => {
    const res = await request(app)
      .post('/simulator/fault')
      .send({ type: 'span', targetId: 'P2', realistic: false });
      
    expect(res.status).toBe(202);
    expect(res.body.affectedPoleCount).toBe(2);
    
    // Check DB
    // wait a tiny bit for async orchestrator hook to finish
    await triggerAllDebounces();
    await new Promise(r => setTimeout(r, 100)); // allow async localization to finish
    await runLocalization('DT-1');
    const allIncidents = await getIncidents();
    const incidents = allIncidents.filter(i => i.status !== 'closed');
    expect(incidents.length).toBe(1);
    expect(incidents[0].fault_type).toBe('span');
    expect(incidents[0].boundary_pole_id).toBe('P2');
    expect(incidents[0].affected_pole_count).toBe(2);
  });

  it('DT fault via simulator -> one DT-level incident', async () => {
    const res = await request(app)
      .post('/simulator/fault')
      .send({ type: 'dt', targetId: 'DT-1', realistic: false });
      
    expect(res.status).toBe(202);
    expect(res.body.affectedPoleCount).toBe(4);
    
    await triggerAllDebounces();
    await new Promise(r => setTimeout(r, 100)); // allow async localization to finish
    await runLocalization('DT-1');
    const allIncidents = await getIncidents();
    const incidents = allIncidents.filter(i => i.status !== 'closed');
    expect(incidents.length).toBe(1);
    expect(incidents[0].fault_type).toBe('dt');
  });

  it('dead_sensor noise -> zero incidents produced', async () => {
    // If P1 stops heartbeating, it has a live child (P2, P3, P4 are live).
    // So it should become an unknown_sensor_fault and NOT an incident.
    const res = await request(app)
      .post('/simulator/noise')
      .send({ type: 'dead_sensor', targetId: 'P1' });
      
    expect(res.status).toBe(202);
    
    await triggerAllDebounces();
    await new Promise(r => setTimeout(r, 100)); // allow async localization to finish
    await runLocalization('DT-1');
    
    const poleStateRes = await pool.query('SELECT energized, reason FROM pole_state WHERE pole_id = $1', ['P1']);
    expect(poleStateRes.rows[0].energized).toBe(false);
    expect(poleStateRes.rows[0].reason).toBe('unknown_sensor_fault');
    
    const allIncidents = await getIncidents();
    const incidents = allIncidents.filter(i => i.status !== 'closed');
    expect(incidents.length).toBe(0);
  });
  
  it('repair after a span fault -> incident transitions to closed', async () => {
    const resFault = await request(app)
      .post('/simulator/fault')
      .send({ type: 'span', targetId: 'P2', realistic: false });
      
    expect(resFault.status).toBe(202);
    await triggerAllDebounces();
    await new Promise(r => setTimeout(r, 100)); // allow async localization to finish
    await runLocalization('DT-1');
    
    let allIncidents = await getIncidents();
    let incidents = allIncidents.filter(i => i.status !== 'closed');
    expect(incidents.length).toBe(1);
    expect(incidents[0].status).toBe('detected');
    
    const resRepair = await request(app)
      .post('/simulator/repair')
      .send({ faultId: incidents[0].id, realistic: false });
      
    expect(resRepair.status).toBe(202);
    expect(resRepair.body.poleCount).toBe(2);
    
    await triggerAllDebounces();
    await new Promise(r => setTimeout(r, 100)); // allow async localization to finish
    await runLocalization('DT-1'); // ensure settled state
    
    allIncidents = await getIncidents();
    const finalIncident = allIncidents.find(i => i.id === incidents[0].id);
    expect(finalIncident).toBeDefined();
    expect(finalIncident!.status).toBe('closed');
  });

});
