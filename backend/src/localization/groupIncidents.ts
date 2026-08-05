import pool from '../db/connection';
import { Boundary, IncidentInput } from './types';
import { calculateConfidence } from './confidence';
import { Incident } from '../db/schema-types';

export async function processBoundaries(dtId: string, currentBoundaries: Boundary[]) {
  // 1. Fetch existing open incidents for this DT
  const existingRes = await pool.query(`
    SELECT * FROM incidents 
    WHERE dt_id = $1 AND status IN ('detected', 'acknowledged', 'crew_assigned')
  `, [dtId]);
  
  const existingIncidents: Incident[] = existingRes.rows;
  
  // Also fetch their poles
  const incidentPolesMap = new Map<number, Set<string>>();
  if (existingIncidents.length > 0) {
    const ids = existingIncidents.map(i => i.id);
    const polesRes = await pool.query(`SELECT incident_id, pole_id FROM incident_poles WHERE incident_id = ANY($1)`, [ids]);
    for (const row of polesRes.rows) {
      if (!incidentPolesMap.has(row.incident_id)) incidentPolesMap.set(row.incident_id, new Set());
      incidentPolesMap.get(row.incident_id)!.add(row.pole_id);
    }
  }

  // 2. Map current boundaries to existing incidents based on overlap
  // A current boundary is disjoint from others. An existing incident's poles will overlap with at most 1 current boundary.
  const boundaryToExisting = new Map<Boundary, Incident[]>();
  currentBoundaries.forEach(b => boundaryToExisting.set(b, []));
  
  const unmatchedExisting = new Set<Incident>(existingIncidents);

  for (const boundary of currentBoundaries) {
    const boundaryPoles = new Set(boundary.affected_poles);
    for (const inc of existingIncidents) {
      const incPoles = incidentPolesMap.get(inc.id) || new Set();
      // Check for intersection
      let overlaps = false;
      for (const p of incPoles) {
        if (boundaryPoles.has(p)) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) {
        boundaryToExisting.get(boundary)!.push(inc);
        unmatchedExisting.delete(inc);
      }
    }
  }

  // 3. Process unmatched existing incidents (Restoration / Emptied)
  // They no longer overlap with any active boundary, meaning they are resolved.
  // "this phase's job is just to keep incident_poles accurate as state changes"
  for (const inc of unmatchedExisting) {
    // Empty its incident_poles
    await pool.query('DELETE FROM incident_poles WHERE incident_id = $1', [inc.id]);
    await pool.query('UPDATE incidents SET affected_pole_count = 0 WHERE id = $1', [inc.id]);
  }

  // 4. Process each current boundary
  for (const boundary of currentBoundaries) {
    const matched = boundaryToExisting.get(boundary)!;
    const confidence = await calculateConfidence(boundary);
    
    // Get lat/lon for the incident (use boundary pole or DT if null)
    let lat = 0, lon = 0;
    const locId = boundary.boundary_pole_id || boundary.dt_id;
    const locRes = await pool.query('SELECT lat, lon FROM poles WHERE pole_id = $1 UNION SELECT lat, lon FROM transformers WHERE dt_id = $1', [locId]);
    if ((locRes.rowCount ?? 0) > 0) {
      lat = locRes.rows[0].lat;
      lon = locRes.rows[0].lon;
    }

    if (matched.length === 0) {
      // Create new incident
      const insertRes = await pool.query(`
        INSERT INTO incidents (
          fault_type, boundary_pole_id, boundary_parent_pole_id, dt_id, feeder_id, 
          lat, lon, affected_pole_count, confidence, topology_basis, status, detected_at, boundary_candidate_pole_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'detected', NOW(), $11) RETURNING id
      `, [
        boundary.fault_type, boundary.boundary_pole_id, boundary.boundary_parent_pole_id,
        boundary.dt_id, boundary.feeder_id, lat, lon, boundary.affected_poles.length,
        confidence, boundary.topology_basis, boundary.boundary_candidate_pole_id
      ]);
      const newId = insertRes.rows[0].id;
      
      // Insert poles
      await insertIncidentPoles(newId, boundary.affected_poles);
    } else {
      // Update existing. If multiple, keep the oldest, supersede others.
      matched.sort((a, b) => a.detected_at.getTime() - b.detected_at.getTime());
      const primary = matched[0];
      
      // Update primary
      await pool.query(`
        UPDATE incidents SET
          fault_type = $1, boundary_pole_id = $2, boundary_parent_pole_id = $3,
          affected_pole_count = $4, confidence = $5, topology_basis = $6,
          boundary_candidate_pole_id = $7
        WHERE id = $8
      `, [
        boundary.fault_type, boundary.boundary_pole_id, boundary.boundary_parent_pole_id,
        boundary.affected_poles.length, confidence, boundary.topology_basis,
        boundary.boundary_candidate_pole_id, primary.id
      ]);
      
      // Replace poles
      await pool.query('DELETE FROM incident_poles WHERE incident_id = $1', [primary.id]);
      await insertIncidentPoles(primary.id, boundary.affected_poles);

      // Supersede others
      for (let i = 1; i < matched.length; i++) {
        const other = matched[i];
        await pool.query(`
          UPDATE incidents SET superseded_by_incident_id = $1, status = 'closed', affected_pole_count = 0
          WHERE id = $2
        `, [primary.id, other.id]);
        await pool.query('DELETE FROM incident_poles WHERE incident_id = $1', [other.id]);
      }
    }
  }

  // 5. Check for Feeder-level fault upgrades
  if (currentBoundaries.length > 0) {
    const feederId = currentBoundaries[0].feeder_id;
    await checkFeederFault(feederId);
  } else if (existingIncidents.length > 0) {
    // Even if no current boundaries, we might have just resolved a DT fault, so recheck feeder
    await checkFeederFault(existingIncidents[0].feeder_id);
  }
}

async function insertIncidentPoles(incidentId: number, poleIds: string[]) {
  if (poleIds.length === 0) return;
  const values: unknown[] = [];
  const placeholders = poleIds.map((pid, idx) => {
    values.push(incidentId, pid);
    return `($${idx * 2 + 1}, $${idx * 2 + 2})`;
  });
  
  // Chunking would be needed for > 32k poles, but max DT size is 240, so this is fine.
  await pool.query(`
    INSERT INTO incident_poles (incident_id, pole_id) VALUES ${placeholders.join(', ')}
  `, values);
}

async function checkFeederFault(feederId: string) {
  // A feeder is faulted if ALL of its DTs have an active DT-level fault.
  // 1. Get all DTs for this feeder
  const dtRes = await pool.query('SELECT dt_id FROM transformers WHERE feeder_id = $1', [feederId]);
  const allDts = dtRes.rows.map(r => r.dt_id);
  if (allDts.length === 0) return;

  // 2. Get all open DT-level faults for this feeder
  const incRes = await pool.query(`
    SELECT * FROM incidents 
    WHERE feeder_id = $1 AND fault_type = 'dt' AND status IN ('detected', 'acknowledged', 'crew_assigned')
  `, [feederId]);
  
  const dtFaults = incRes.rows;
  const faultedDtIds = new Set(dtFaults.map(i => i.dt_id));

  const isFeederFault = allDts.every(dtId => faultedDtIds.has(dtId));

  if (isFeederFault) {
    // Check if a feeder fault already exists
    const existingFeederRes = await pool.query(`
      SELECT * FROM incidents 
      WHERE feeder_id = $1 AND fault_type = 'feeder' AND status IN ('detected', 'acknowledged', 'crew_assigned')
    `, [feederId]);

    let feederIncidentId: number;

    if ((existingFeederRes.rowCount ?? 0) === 0) {
      // Create new feeder incident
      const feederDt = allDts[0]; // just use first DT for location
      const locRes = await pool.query('SELECT lat, lon FROM transformers WHERE dt_id = $1', [feederDt]);
      const lat = (locRes.rowCount ?? 0) > 0 ? locRes.rows[0].lat : 0;
      const lon = (locRes.rowCount ?? 0) > 0 ? locRes.rows[0].lon : 0;
      
      const insertRes = await pool.query(`
        INSERT INTO incidents (
          fault_type, dt_id, feeder_id, lat, lon, affected_pole_count, confidence, topology_basis, status, detected_at
        ) VALUES ('feeder', $1, $2, $3, $4, 0, 1.0, 'recorded', 'detected', NOW()) RETURNING id
      `, [feederDt, feederId, lat, lon]);
      feederIncidentId = insertRes.rows[0].id;
    } else {
      feederIncidentId = existingFeederRes.rows[0].id;
    }

    // Absorb the DT faults
    const totalPoles = 0;
    const allPoleIds = new Set<string>();
    
    for (const dtFault of dtFaults) {
      // mark superseded
      await pool.query(`UPDATE incidents SET superseded_by_incident_id = $1 WHERE id = $2`, [feederIncidentId, dtFault.id]);
      
      // collect poles
      const pRes = await pool.query('SELECT pole_id FROM incident_poles WHERE incident_id = $1', [dtFault.id]);
      pRes.rows.forEach(r => allPoleIds.add(r.pole_id));
    }
    
    // Update feeder incident poles
    await pool.query('DELETE FROM incident_poles WHERE incident_id = $1', [feederIncidentId]);
    await insertIncidentPoles(feederIncidentId, Array.from(allPoleIds));
    await pool.query('UPDATE incidents SET affected_pole_count = $1 WHERE id = $2', [allPoleIds.size, feederIncidentId]);
    
  } else {
    // If there is an active feeder fault but not all DTs are out, it means the feeder fault is resolved (or was a false positive).
    // The individual DT faults would naturally come back if they are still open (but wait, they were marked superseded).
    // The prompt says "Restoration: poles in an open incident come back live... this phase's job is just to keep incident_poles accurate".
    // If the feeder fault is active, but not all DTs are faulted, we should empty the feeder fault's incident_poles.
    const existingFeederRes = await pool.query(`
      SELECT * FROM incidents 
      WHERE feeder_id = $1 AND fault_type = 'feeder' AND status IN ('detected', 'acknowledged', 'crew_assigned')
    `, [feederId]);
    
    if ((existingFeederRes.rowCount ?? 0) > 0) {
      const feederIncId = existingFeederRes.rows[0].id;
      // We don't close it, Phase 7 handles closure, we just empty it.
      await pool.query('DELETE FROM incident_poles WHERE incident_id = $1', [feederIncId]);
      await pool.query('UPDATE incidents SET affected_pole_count = 0 WHERE id = $1', [feederIncId]);
    }
  }
}
