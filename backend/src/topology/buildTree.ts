import pool from '../db/connection';
import { Transformer, Pole } from '../db/schema-types';
import { DtNode, DtTree } from './treeTypes';
import { buildMst } from './mstInference';
import { getCachedTree, setCachedTree } from './cache';
import pino from 'pino';

const logger = pino();

function buildRecordedTree(dtId: string, poles: Pole[]): DtNode {
  // Validate that it forms a valid tree with 'dt' or dt_id as root parent
  // We represent DT as root node
  const nodeMap = new Map<string, DtNode>();
  
  // Initialize nodes
  poles.forEach(p => {
    nodeMap.set(p.pole_id, {
      pole_id: p.pole_id,
      children: [],
      topology_source: 'recorded'
    });
  });

  const rootNode: DtNode = {
    pole_id: dtId,
    children: [],
    topology_source: 'recorded'
  };

  const hasParentMap = new Map<string, boolean>();

  for (const pole of poles) {
    const parentId = pole.parent_pole_id;
    if (!parentId || parentId === dtId) {
      rootNode.children.push(nodeMap.get(pole.pole_id)!);
      hasParentMap.set(pole.pole_id, true);
    } else {
      const parentNode = nodeMap.get(parentId);
      if (parentNode) {
        parentNode.children.push(nodeMap.get(pole.pole_id)!);
        hasParentMap.set(pole.pole_id, true);
      } else {
        // Missing parent! Corrupt data.
        throw new Error(`Corrupt topology: parent ${parentId} not found for pole ${pole.pole_id}`);
      }
    }
  }

  // Cycle detection / Unreachable poles check
  // A valid tree with N poles should have N edges and every pole reachable from root
  const reachableCount = (node: DtNode): number => {
    let count = 0; // Don't count root (dt) towards poles
    if (node.pole_id !== dtId) {
      count = 1;
    }
    for (const child of node.children) {
      count += reachableCount(child);
    }
    return count;
  };

  const totalReachable = reachableCount(rootNode);
  if (totalReachable !== poles.length) {
    throw new Error(`Corrupt topology: cycles detected or unreachable poles (expected ${poles.length}, got ${totalReachable})`);
  }

  return rootNode;
}

export async function buildDtTree(dtId: string, forceRebuild = false): Promise<DtTree> {
  if (!forceRebuild) {
    const cached = getCachedTree(dtId);
    if (cached) return cached;
  }

  // Fetch DT
  const dtRes = await pool.query('SELECT * FROM transformers WHERE dt_id = $1', [dtId]);
  if (dtRes.rowCount === 0) {
    throw new Error(`Transformer ${dtId} not found`);
  }
  const dt: Transformer = dtRes.rows[0];

  // Fetch Poles
  const polesRes = await pool.query('SELECT * FROM poles WHERE dt_id = $1', [dtId]);
  const poles: Pole[] = polesRes.rows;

  let root: DtNode;
  const isRecorded = poles.length > 0 && poles[0].topology_source === 'recorded';

  if (isRecorded) {
    try {
      root = buildRecordedTree(dtId, poles);
    } catch (err: unknown) {
      logger.warn(`DT ${dtId} recorded topology validation failed: ${(err as Error).message}. Falling back to inference.`);
      root = buildMst(dt, poles);
    }
  } else {
    root = buildMst(dt, poles);
  }

  const tree = { dt_id: dtId, root };
  setCachedTree(dtId, tree);

  // If we inferred it, write back 'inferred' to poles.topology_source
  // We only do this if it wasn't recorded, or if recorded failed validation (which means it's now inferred)
  if (root.topology_source === 'inferred') {
    // Only update if they were 'unknown' or 'recorded' but failed
    // Wait, the MST assigns 'inferred' source, so the poles should be updated.
    const poleIdsToUpdate = poles.filter(p => p.topology_source !== 'inferred').map(p => p.pole_id);
    if (poleIdsToUpdate.length > 0) {
      await pool.query(
        'UPDATE poles SET topology_source = $1 WHERE pole_id = ANY($2)',
        ['inferred', poleIdsToUpdate]
      );
    }
  }

  return tree;
}

export async function buildAllTrees(): Promise<Map<string, DtTree>> {
  const dtRes = await pool.query('SELECT dt_id FROM transformers');
  const trees = new Map<string, DtTree>();
  
  for (const row of dtRes.rows) {
    const tree = await buildDtTree(row.dt_id);
    trees.set(row.dt_id, tree);
  }
  
  return trees;
}
