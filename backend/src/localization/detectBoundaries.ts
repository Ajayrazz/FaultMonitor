import pool from '../db/connection';
import { buildDtTree } from '../topology/buildTree';
import { DtNode } from '../topology/treeTypes';
import { Boundary } from './types';
import { Pole, PoleState, TopologyBasis } from '../db/schema-types';

export async function detectBoundariesForDt(dtId: string): Promise<Boundary[]> {
  const tree = await buildDtTree(dtId);
  
  // Get all pole states and poles for this DT
  const stateRes = await pool.query('SELECT * FROM pole_state WHERE dt_id = $1', [dtId]);
  const poleRes = await pool.query('SELECT * FROM poles WHERE dt_id = $1', [dtId]);
  
  const states = new Map<string, PoleState>();
  stateRes.rows.forEach(r => states.set(r.pole_id, r));
  
  const poles = new Map<string, Pole>();
  poleRes.rows.forEach(r => poles.set(r.pole_id, r));
  
  // Also get the feeder ID from one of the poles or the DT itself
  const dtRes = await pool.query('SELECT feeder_id FROM transformers WHERE dt_id = $1', [dtId]);
  const feederId = dtRes.rows.length > 0 ? dtRes.rows[0].feeder_id : 'UNKNOWN_FEEDER';

  const boundaries: Boundary[] = [];
  
  // Helper to check if a pole is energized
  const isLive = (poleId: string) => {
    // DT root pseudo-node doesn't have a direct 'pole_state'. We assume it's live unless all its children are dark.
    if (poleId === dtId) return true; // Actually, DT fault detection is handled specially below
    const st = states.get(poleId);
    return st ? st.energized : true; // Assume live if no state
  };
  
  const isSensorFault = (poleId: string) => {
    if (poleId === dtId) return false;
    const st = states.get(poleId);
    return st?.reason === 'unknown_sensor_fault';
  };
  
  const hasDevice = (poleId: string) => {
    if (poleId === dtId) return true; // DT usually has telemetry
    const p = poles.get(poleId);
    return p ? p.device_id !== null : false;
  };

  const getSubtreePoles = (node: DtNode): string[] => {
    const list: string[] = [];
    if (node.pole_id !== dtId) {
      // Only include if it is dark and not a sensor fault
      if (!isLive(node.pole_id) && !isSensorFault(node.pole_id)) {
        list.push(node.pole_id);
      }
    }
    for (const child of node.children) {
      list.push(...getSubtreePoles(child));
    }
    return list;
  };

  // 1. Check for DT-level fault
  // A DT fault occurs if the root's direct children are all dark (and not sensor faults).
  // Or if the tree is completely dark. Let's just say: if ANY child exists, and ALL immediate children are dark, it's a DT fault.
  // Wait, the prompt says: "all/root-adjacent poles dark with no clear single boundary edge, or explicitly if you track DT energization directly".
  const rootChildren = tree.root.children;
  if (rootChildren.length > 0) {
    const allRootChildrenDark = rootChildren.every(c => !isLive(c.pole_id) && !isSensorFault(c.pole_id));
    if (allRootChildrenDark) {
      // It's a DT fault.
      boundaries.push({
        fault_type: 'dt',
        boundary_pole_id: null,
        boundary_parent_pole_id: null,
        boundary_candidate_pole_id: null,
        dt_id: dtId,
        feeder_id: feederId,
        topology_basis: tree.root.topology_source === 'recorded' ? 'recorded' : 'dt_level_fallback', // We'll just use the root's source
        affected_poles: getSubtreePoles(tree.root),
        lastLiveHasDevice: true,
        firstDarkHasDevice: true
      });
      return boundaries; // Do not walk further if DT is out
    }
  }

  // 2. BFS Walk to find span/feeder faults
  const queue = [{ node: tree.root, parentIsLive: true, parentId: dtId }];
  
  while (queue.length > 0) {
    const { node, parentIsLive, parentId } = queue.shift()!;
    const poleId = node.pole_id;
    
    // Check if this is a boundary
    const live = poleId === dtId ? true : isLive(poleId); // we already handled DT fault above
    const sensorFault = isSensorFault(poleId);
    
    if (parentIsLive && !live && !sensorFault) {
      // Found a boundary!
      // Collect all descendants. We do not recurse into this subtree for more boundaries.
      const affected = getSubtreePoles(node);
      
      // Filter out sensor faults from affected? Usually they are just dark.
      // But we will just include all structural descendants as "affected".
      
      const topology_basis: TopologyBasis = node.topology_source === 'recorded' ? 'recorded' : 'inferred';
      
      boundaries.push({
        fault_type: 'span',
        boundary_pole_id: poleId,
        boundary_parent_pole_id: parentId === dtId ? null : parentId,
        boundary_candidate_pole_id: hasDevice(poleId) ? null : (parentId === dtId ? null : parentId), // Simple logic: if no device, the parent might be the actual boundary
        dt_id: dtId,
        feeder_id: feederId,
        topology_basis,
        affected_poles: affected,
        lastLiveHasDevice: hasDevice(parentId),
        firstDarkHasDevice: hasDevice(poleId)
      });
      
      // Do not push children to queue, since this whole subtree is out
      continue;
    }
    
    // If not a boundary, we continue walking down this branch
    // (If it's already dark but NOT a boundary because parent was dark, it wouldn't be in the queue since we break at boundaries. 
    // EXCEPT if it was a sensor fault, it could be dark but not a boundary. So parentIsLive might be false? No, sensor fault poles don't cause faults, but their children might be live or dark. If child is dark, is it a boundary? The parent is technically not live. 
    // The prompt says "if parent is live (or is the DT root, energized) and child is dark -> boundary". 
    // If parent is a sensor fault (so it is dark), and child is dark, is that a boundary?
    // A sensor fault means we DON'T trust the parent's dark state. We should treat the parent as effectively "live" for the sake of boundary detection for its children! 
    const effectiveLive = live || sensorFault;
    
    for (const child of node.children) {
      queue.push({
        node: child,
        parentIsLive: effectiveLive,
        parentId: poleId
      });
    }
  }

  return boundaries;
}
