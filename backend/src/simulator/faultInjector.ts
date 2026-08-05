import pool from '../db/connection';
import { buildDtTree } from '../topology/buildTree';
import { DtNode } from '../topology/treeTypes';
import { sendTelemetry, SimulatorEvent } from './telemetrySender';

export async function injectFault(type: 'span' | 'dt' | 'feeder', targetId: string, realistic: boolean = true) {
  let targetDtIds: string[] = [];
  let rootPoleId: string | null = null;
  
  if (type === 'feeder') {
    const res = await pool.query('SELECT dt_id FROM transformers WHERE feeder_id = $1', [targetId]);
    if (res.rowCount === 0) throw new Error(`Feeder ${targetId} not found`);
    targetDtIds = res.rows.map(r => r.dt_id);
  } else if (type === 'dt') {
    const res = await pool.query('SELECT dt_id FROM transformers WHERE dt_id = $1', [targetId]);
    if (res.rowCount === 0) throw new Error(`DT ${targetId} not found`);
    targetDtIds = [targetId];
  } else if (type === 'span') {
    const res = await pool.query('SELECT dt_id FROM poles WHERE pole_id = $1', [targetId]);
    if (res.rowCount === 0) throw new Error(`Pole ${targetId} not found`);
    targetDtIds = [res.rows[0].dt_id];
    rootPoleId = targetId;
  }
  
  const affectedPoles: string[] = [];
  
  for (const dtId of targetDtIds) {
    const tree = await buildDtTree(dtId);
    
    let startNodes: DtNode[] = [];
    if (type === 'dt' || type === 'feeder') {
      startNodes = tree.root.children;
    } else {
      const findNode = (n: DtNode): DtNode | null => {
        if (n.pole_id === rootPoleId) return n;
        for (const c of n.children) {
          const found = findNode(c);
          if (found) return found;
        }
        return null;
      };
      const n = findNode(tree.root);
      if (n) startNodes = [n];
    }
    
    const collectPoles = (n: DtNode) => {
      affectedPoles.push(n.pole_id);
      for (const c of n.children) collectPoles(c);
    };
    
    for (const n of startNodes) collectPoles(n);
  }
  
  if (affectedPoles.length === 0) {
    return { faultId: null, affectedPoleCount: 0, expectedIncidentType: type };
  }
  
  const res = await pool.query(
    'SELECT pole_id, device_id, fw_version FROM poles WHERE pole_id = ANY($1) AND device_id IS NOT NULL',
    [affectedPoles]
  );
  
  const events: SimulatorEvent[] = [];
  const now = new Date();
  
  for (const row of res.rows) {
    const fw = row.fw_version || '1.3.0';
    
    if (fw === '1.2.0') {
      // 1.2.0 devices are silent on power loss
      continue;
    }
    
    if (realistic && Math.random() < 0.3) {
      // Simulate capacitor failure - dying gasp message dropped
      continue;
    }
    
    events.push({
      device_id: row.device_id,
      pole_id: row.pole_id,
      event: 'power_lost',
      energized: false,
      device_ts: now,
      seq: Math.floor(Math.random() * 100000),
      battery_mv: 4000,
      rssi: -75,
      fw: fw
    });
  }
  
  sendTelemetry(events, realistic).catch(err => {
    console.error('Error sending telemetry in background', err);
  });
  
  return {
    faultId: 'fault-' + Date.now(),
    affectedPoleCount: affectedPoles.length,
    expectedIncidentType: type
  };
}
