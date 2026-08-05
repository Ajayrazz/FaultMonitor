import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import pool from '../src/db/connection';
import { execSync } from 'child_process';
import { runLocalization } from '../src/localization/orchestrator';
import { clearTreeCache } from '../src/topology/cache';

beforeAll(async () => {
  try {
    execSync('npm run migrate up', { 
      stdio: 'ignore', 
      env: { ...process.env, DATABASE_URL: 'postgres://postgres:postgres@localhost:5432/kspdb' } 
    });
  } catch (err) {
    console.error('Migration failed in localization.test.ts', err);
  }
});

describe('Fault Localization Engine', () => {
  
  beforeEach(async () => {
    clearTreeCache();
    await pool.query('TRUNCATE telemetry_raw, pole_state, incident_poles, ticket_events, incidents, scheduled_outages, poles, transformers, feeders CASCADE');
    
    // Create 1 feeder, 3 DTs
    await pool.query(`INSERT INTO feeders (feeder_id, substation_id) VALUES ('F-1', 'SS-1')`);
    await pool.query(`
      INSERT INTO transformers (dt_id, feeder_id, lat, lon, capacity_kva, households_served) VALUES 
      ('DT-1', 'F-1', 12.000, 77.000, 100, 100),
      ('DT-2', 'F-1', 12.010, 77.010, 100, 100),
      ('DT-3', 'F-1', 12.020, 77.020, 100, 100)
    `);

    // DT-1: Recorded topology
    // DT-1 -> P1 -> P2 -> P3
    //       -> P4 (separate branch)
    await pool.query(`
      INSERT INTO poles (pole_id, lat, lon, feeder_id, dt_id, parent_pole_id, pole_type, ward, device_id, topology_source) VALUES 
      ('P1', 12.001, 77.001, 'F-1', 'DT-1', NULL, 'normal', 'w1', 'd1', 'recorded'),
      ('P2', 12.002, 77.002, 'F-1', 'DT-1', 'P1', 'normal', 'w1', 'd2', 'recorded'),
      ('P3', 12.003, 77.003, 'F-1', 'DT-1', 'P2', 'normal', 'w1', 'd3', 'recorded'),
      ('P4', 12.001, 77.000, 'F-1', 'DT-1', NULL, 'normal', 'w1', 'd4', 'recorded')
    `);

    // DT-2: Unknown topology (will be inferred)
    // DT-2 -> P5 -> P6
    // We will place P5 close to DT-2, P6 close to P5
    await pool.query(`
      INSERT INTO poles (pole_id, lat, lon, feeder_id, dt_id, parent_pole_id, pole_type, ward, device_id, topology_source) VALUES 
      ('P5', 12.011, 77.011, 'F-1', 'DT-2', NULL, 'normal', 'w1', 'd5', 'unknown'),
      ('P6', 12.012, 77.012, 'F-1', 'DT-2', NULL, 'normal', 'w1', 'd6', 'unknown')
    `);
    
    // DT-3: recorded
    await pool.query(`
      INSERT INTO poles (pole_id, lat, lon, feeder_id, dt_id, parent_pole_id, pole_type, ward, device_id, topology_source) VALUES 
      ('P7', 12.021, 77.021, 'F-1', 'DT-3', NULL, 'normal', 'w1', 'd7', 'recorded')
    `);

    // Initialize all poles as energized
    const allPoles = ['P1','P2','P3','P4','P5','P6','P7'];
    for (const p of allPoles) {
      await pool.query(`
        INSERT INTO pole_state (pole_id, dt_id, energized, last_seen_ts, last_event, state_confidence, reason)
        VALUES ($1, (SELECT dt_id FROM poles WHERE pole_id = $2), true, NOW(), 'boot', 1.0, 'reported_live')
      `, [p, p]);
    }
  });

  const setDark = async (poleId: string, reason: string = 'reported_dark') => {
    await pool.query('UPDATE pole_state SET energized = false, reason = $1 WHERE pole_id = $2', [reason, poleId]);
  };
  
  const setLive = async (poleId: string) => {
    await pool.query('UPDATE pole_state SET energized = true, reason = $1 WHERE pole_id = $2', ['reported_live', poleId]);
  };

  it('Known span fault, recorded topology: exactly one incident', async () => {
    // P2 and P3 go dark. Boundary should be P2 (P1 is live)
    await setDark('P2');
    await setDark('P3');

    await runLocalization('DT-1');

    const res = await pool.query('SELECT * FROM incidents WHERE dt_id = $1', ['DT-1']);
    expect(res.rowCount).toBe(1);
    
    const incident = res.rows[0];
    expect(incident.fault_type).toBe('span');
    expect(incident.boundary_pole_id).toBe('P2');
    expect(incident.boundary_parent_pole_id).toBe('P1');
    expect(incident.topology_basis).toBe('recorded');
    
    const pRes = await pool.query('SELECT pole_id FROM incident_poles WHERE incident_id = $1', [incident.id]);
    const poles = pRes.rows.map(r => r.pole_id).sort();
    expect(poles).toEqual(['P2', 'P3']);
    
    // Confidence: recorded (1.0) * both have devices (1.0) + corroborated (>=2 poles = +0.1) -> cap at 1.0
    expect(incident.confidence).toBe(1.0);
  });

  it('Known span fault, inferred topology: creates incident', async () => {
    await setDark('P6'); // Just P6 goes dark
    
    await runLocalization('DT-2');
    
    const res = await pool.query('SELECT * FROM incidents WHERE dt_id = $1', ['DT-2']);
    expect(res.rowCount).toBe(1);
    
    const incident = res.rows[0];
    expect(incident.fault_type).toBe('span');
    expect(incident.boundary_pole_id).toBe('P6');
    expect(incident.topology_basis).toBe('inferred');
    
    // Base 0.6 + 0.0 (1 pole) = 0.6
    expect(parseFloat(incident.confidence)).toBeCloseTo(0.6, 2);
  });

  it('DT fault: single DT-level incident', async () => {
    // Make root-adjacent poles dark (P1, P4) -> DT fault
    await setDark('P1');
    await setDark('P4');
    await setDark('P2');
    await setDark('P3');

    await runLocalization('DT-1');
    
    const res = await pool.query('SELECT * FROM incidents WHERE dt_id = $1', ['DT-1']);
    expect(res.rowCount).toBe(1);
    
    const incident = res.rows[0];
    expect(incident.fault_type).toBe('dt');
    expect(incident.boundary_pole_id).toBeNull();
    
    const pRes = await pool.query('SELECT pole_id FROM incident_poles WHERE incident_id = $1', [incident.id]);
    expect(pRes.rowCount).toBe(4); // All 4 poles
  });

  it('Feeder fault: single feeder-level incident', async () => {
    // Make all DTs faulted
    await setDark('P1'); await setDark('P4'); await setDark('P2'); await setDark('P3'); // DT-1
    await setDark('P5'); await setDark('P6'); // DT-2
    await setDark('P7'); // DT-3
    
    await runLocalization(); // sweep all
    
    const feederRes = await pool.query('SELECT * FROM incidents WHERE fault_type = $1', ['feeder']);
    expect(feederRes.rowCount).toBe(1);
    
    const feederIncId = feederRes.rows[0].id;
    
    // Underlying DT faults should be marked superseded
    const dtRes = await pool.query('SELECT * FROM incidents WHERE fault_type = $1', ['dt']);
    expect(dtRes.rowCount).toBe(3);
    for (const r of dtRes.rows) {
      expect(r.superseded_by_incident_id).toBe(feederIncId);
    }
  });

  it('Three simultaneous span faults on one DT -> exactly three incidents', async () => {
    // Extend DT-1 to have 3 branches
    await pool.query(`
      INSERT INTO poles (pole_id, lat, lon, feeder_id, dt_id, parent_pole_id, pole_type, ward, topology_source) VALUES 
      ('P10', 12.000, 77.000, 'F-1', 'DT-1', NULL, 'normal', 'w1', 'recorded'),
      ('P11', 12.000, 77.000, 'F-1', 'DT-1', 'P10', 'normal', 'w1', 'recorded'),
      ('P12', 12.000, 77.000, 'F-1', 'DT-1', NULL, 'normal', 'w1', 'recorded')
    `);
    for (const p of ['P10','P11','P12']) {
      await pool.query(`INSERT INTO pole_state (pole_id, dt_id, energized, last_seen_ts, last_event, state_confidence, reason) VALUES ($1, 'DT-1', true, NOW(), 'boot', 1.0, 'reported_live')`, [p]);
    }
    
    // Fault 1: P2
    await setDark('P2');
    // Fault 2: P11
    await setDark('P11');
    // Fault 3: P12
    await setDark('P12');
    
    await runLocalization('DT-1');
    
    const res = await pool.query('SELECT * FROM incidents WHERE dt_id = $1 AND fault_type = $2', ['DT-1', 'span']);
    expect(res.rowCount).toBe(3);
  });

  it('Single dark pole with live child -> zero incidents (sensor fault)', async () => {
    // P1 is dark, P2 is live. This makes P1 a sensor fault.
    await setDark('P1', 'unknown_sensor_fault'); // It would be set by the stateEngine normally
    // P2 is still live
    
    await runLocalization('DT-1');
    
    const res = await pool.query('SELECT * FROM incidents WHERE dt_id = $1', ['DT-1']);
    expect(res.rowCount).toBe(0); // Excluded!
  });

  it('Dark poles overlapping scheduled outage -> reduced confidence', async () => {
    // Add outage for DT-1
    await pool.query(`
      INSERT INTO scheduled_outages (scope, target_id, start, "end", reason, status)
      VALUES ('dt', 'DT-1', NOW() - INTERVAL '1 hour', NOW() + INTERVAL '1 hour', 'maint', 'active')
    `);
    
    await setDark('P2');
    await runLocalization('DT-1');
    
    const res = await pool.query('SELECT confidence FROM incidents WHERE dt_id = $1', ['DT-1']);
    expect(res.rowCount).toBe(1);
    
    // Recorded = 1.0, 1 pole (+0) -> 1.0 * 0.3 = 0.3
    expect(parseFloat(res.rows[0].confidence)).toBeCloseTo(0.3, 2);
  });

  it('Re-running localization updates open incident', async () => {
    // P2 goes dark -> Incident created
    await setDark('P2');
    await runLocalization('DT-1');
    
    const res1 = await pool.query('SELECT * FROM incidents WHERE dt_id = $1', ['DT-1']);
    expect(res1.rowCount).toBe(1);
    expect(res1.rows[0].affected_pole_count).toBe(1);
    
    // P3 goes dark later -> same incident updated
    await setDark('P3');
    await runLocalization('DT-1');
    
    const res2 = await pool.query('SELECT * FROM incidents WHERE dt_id = $1', ['DT-1']);
    expect(res2.rowCount).toBe(1); // STILL 1 INCIDENT
    expect(res2.rows[0].affected_pole_count).toBe(2);
  });

  it('Restoration: poles in open incident come back live', async () => {
    await setDark('P2');
    await runLocalization('DT-1');
    
    const pRes1 = await pool.query('SELECT * FROM incident_poles');
    expect(pRes1.rowCount).toBe(1);
    
    // P2 comes back live
    await setLive('P2');
    await runLocalization('DT-1');
    
    const res2 = await pool.query('SELECT affected_pole_count FROM incidents WHERE dt_id = $1', ['DT-1']);
    expect(res2.rows[0].affected_pole_count).toBe(0);
    
    const pRes2 = await pool.query('SELECT * FROM incident_poles');
    expect(pRes2.rowCount).toBe(0); // Emptied!
  });

});
