import pool from '../db/connection';
import { sendTelemetry, SimulatorEvent } from './telemetrySender';

export async function injectRepair(incidentId: number, realistic: boolean = true) {
  // 1. Fetch incident poles that need repairing
  const res = await pool.query(
    `SELECT p.pole_id, p.device_id, p.fw_version 
     FROM incident_poles ip
     JOIN poles p ON p.pole_id = ip.pole_id
     WHERE ip.incident_id = $1 AND p.device_id IS NOT NULL`,
    [incidentId]
  );
  
  if (res.rowCount === 0) {
    return { repairing: false, poleCount: 0 };
  }
  
  const events: SimulatorEvent[] = [];
  const now = new Date();
  
  for (const row of res.rows) {
    const fw = row.fw_version || '1.3.0';
    
    // Sequence numbers
    const bootSeq = Math.floor(Math.random() * 10000);
    const restoredSeq = bootSeq + 1;
    
    // boot event
    events.push({
      device_id: row.device_id,
      pole_id: row.pole_id,
      event: 'boot',
      energized: true,
      device_ts: new Date(now.getTime() - 1000), // boot happens slightly before power_restored
      seq: bootSeq,
      battery_mv: 4000,
      rssi: -75,
      fw: fw
    });
    
    // power_restored event
    events.push({
      device_id: row.device_id,
      pole_id: row.pole_id,
      event: 'power_restored',
      energized: true,
      device_ts: now,
      seq: restoredSeq,
      battery_mv: 4000,
      rssi: -75,
      fw: fw
    });
  }
  
  // Send through the realistic pipeline in the background so API doesn't timeout
  sendTelemetry(events, realistic).catch(err => {
    console.error('Error sending telemetry in background', err);
  });
  
  return {
    repairing: true,
    poleCount: res.rowCount
  };
}
