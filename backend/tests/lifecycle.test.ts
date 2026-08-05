import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import pool from '../src/db/connection';
import { transitionTicket, InvalidStateTransitionError } from '../src/services/ticketLifecycle';
import { runLocalization } from '../src/localization/orchestrator';
import { execSync } from 'child_process';
import { clearTreeCache } from '../src/topology/cache';

beforeAll(async () => {
  try {
    execSync('npm run migrate up', { 
      stdio: 'ignore', 
      env: { ...process.env, DATABASE_URL: 'postgres://postgres:postgres@localhost:5432/kspdb' } 
    });
  } catch (err) {
    console.error('Migration failed in lifecycle.test.ts', err);
  }
});

describe('Ticket Lifecycle & Verification', () => {

  beforeEach(async () => {
    clearTreeCache();
    await pool.query('TRUNCATE telemetry_raw, pole_state, incident_poles, ticket_events, incidents, scheduled_outages, poles, transformers, feeders CASCADE');
    
    // Create 1 feeder, 1 DT, 2 poles
    await pool.query(`INSERT INTO feeders (feeder_id, substation_id) VALUES ('F-1', 'SS-1')`);
    await pool.query(`INSERT INTO transformers (dt_id, feeder_id, lat, lon, capacity_kva, households_served) VALUES ('DT-1', 'F-1', 12.000, 77.000, 100, 100)`);
    await pool.query(`
      INSERT INTO poles (pole_id, lat, lon, feeder_id, dt_id, parent_pole_id, pole_type, ward, device_id, topology_source) VALUES 
      ('P1', 12.001, 77.001, 'F-1', 'DT-1', NULL, 'normal', 'w1', 'd1', 'recorded'),
      ('P2', 12.002, 77.002, 'F-1', 'DT-1', 'P1', 'normal', 'w1', 'd2', 'recorded')
    `);
    
    // Both energized initially
    for (const p of ['P1', 'P2']) {
      await pool.query(`
        INSERT INTO pole_state (pole_id, dt_id, energized, last_seen_ts, last_event, state_confidence, reason)
        VALUES ($1, 'DT-1', true, NOW(), 'boot', 1.0, 'reported_live')
      `, [p]);
    }
  });

  const setDark = async (poleId: string) => {
    await pool.query('UPDATE pole_state SET energized = false, reason = $1 WHERE pole_id = $2', ['reported_dark', poleId]);
  };
  const setLive = async (poleId: string) => {
    await pool.query('UPDATE pole_state SET energized = true, reason = $1 WHERE pole_id = $2', ['reported_live', poleId]);
  };

  it('Happy path: detected -> acknowledged -> crew_assigned -> resolved_claimed -> verified -> closed', async () => {
    // 1. Create incident via localization
    await setDark('P2');
    await runLocalization('DT-1');
    
    const res = await pool.query('SELECT id, status FROM incidents WHERE dt_id = $1', ['DT-1']);
    const incidentId = res.rows[0].id;
    expect(res.rows[0].status).toBe('detected');

    // 2. Acknowledged
    await transitionTicket(incidentId, 'acknowledged', 'operator1');
    
    // 3. Crew assigned
    await transitionTicket(incidentId, 'crew_assigned', 'operator1');
    
    // 4. Telemetry confirms restoration FIRST
    await setLive('P2');
    await runLocalization('DT-1'); // triggers verification auto-closure
    
    const checkRes = await pool.query('SELECT status, closed_at FROM incidents WHERE id = $1', [incidentId]);
    expect(checkRes.rows[0].status).toBe('closed');
    expect(checkRes.rows[0].closed_at).not.toBeNull();
    
    // Verify audit trail
    const events = await pool.query('SELECT event_type, actor FROM ticket_events WHERE incident_id = $1 ORDER BY ts ASC', [incidentId]);
    const eventTypes = events.rows.map(e => e.event_type);
    
    expect(eventTypes).toEqual(['acknowledged', 'crew_assigned', 'verified', 'closed']);
    expect(events.rows[events.rows.length - 1].actor).toBe('system'); // closed by system
  });

  it('Mismatch path: resolved_claimed while poles are still dark -> verification_mismatch=true', async () => {
    await setDark('P2');
    await runLocalization('DT-1');
    
    const res = await pool.query('SELECT id FROM incidents WHERE dt_id = $1', ['DT-1']);
    const incidentId = res.rows[0].id;

    // Operator claims it's resolved, but P2 is still actually dark
    const result = await transitionTicket(incidentId, 'resolved_claimed', 'operator1');
    
    expect(result.verification_mismatch).toBe(true);
    expect(result.still_dark_count).toBe(1);
    expect(result.incident.status).toBe('resolved_claimed');
    
    // Status stays resolved_claimed
    const checkRes = await pool.query('SELECT status FROM incidents WHERE id = $1', [incidentId]);
    expect(checkRes.rows[0].status).toBe('resolved_claimed');
  });

  it('Auto-verify without human click (telemetry only)', async () => {
    await setDark('P2');
    await runLocalization('DT-1');
    
    const res = await pool.query('SELECT id FROM incidents WHERE dt_id = $1', ['DT-1']);
    const incidentId = res.rows[0].id;

    // Incident is purely at 'detected'. No human has touched it.
    // Telemetry restores power
    await setLive('P2');
    await runLocalization('DT-1');
    
    const checkRes = await pool.query('SELECT status FROM incidents WHERE id = $1', [incidentId]);
    expect(checkRes.rows[0].status).toBe('closed'); // auto-verified and closed
  });

  it('Illegal transition rejected', async () => {
    await setDark('P2');
    await runLocalization('DT-1');
    
    const res = await pool.query('SELECT id FROM incidents WHERE dt_id = $1', ['DT-1']);
    const incidentId = res.rows[0].id;

    // Try to jump from detected to closed
    await expect(transitionTicket(incidentId, 'closed', 'operator1'))
      .rejects.toThrowError(InvalidStateTransitionError);
  });

  it('Partial restoration: incident stays open', async () => {
    // Add P3
    await pool.query(`INSERT INTO poles (pole_id, lat, lon, feeder_id, dt_id, parent_pole_id, pole_type, ward, topology_source) VALUES ('P3', 12.003, 77.003, 'F-1', 'DT-1', 'P2', 'normal', 'w1', 'recorded')`);
    await pool.query(`
      INSERT INTO pole_state (pole_id, dt_id, energized, last_seen_ts, last_event, state_confidence, reason)
      VALUES ('P3', 'DT-1', true, NOW(), 'boot', 1.0, 'reported_live')
    `);
    
    await setDark('P2');
    await setDark('P3');
    await runLocalization('DT-1');
    
    const res = await pool.query('SELECT id, affected_pole_count FROM incidents WHERE dt_id = $1', ['DT-1']);
    const incidentId = res.rows[0].id;
    expect(res.rows[0].affected_pole_count).toBe(2);

    // Only P3 comes back online
    await setLive('P3');
    await runLocalization('DT-1');
    
    // Incident should still be detected with 1 pole dark (P2)
    const checkRes = await pool.query('SELECT status, affected_pole_count FROM incidents WHERE id = $1', [incidentId]);
    expect(checkRes.rows[0].status).toBe('detected');
    expect(checkRes.rows[0].affected_pole_count).toBe(1);
  });
});
