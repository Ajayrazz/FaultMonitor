import { Transformer, Pole } from '../db/schema-types';
import { DtNode } from './treeTypes';
import { haversineDistance, distanceToLineSegment } from '../seed/geo';

// Candidate limit for edge consideration (keep it O(n log n) instead of O(n^2))
const MAX_CANDIDATE_EDGES_PER_POLE = 10;
const EDGE_CROSSING_PENALTY_MULTIPLIER = 10; 
const CROSSING_THRESHOLD_METERS = 5; // if another pole is within 5m of the line segment, penalize

export function buildMst(dt: Transformer, poles: Pole[]): DtNode {
  // If there are no poles, the DT is isolated
  if (poles.length === 0) {
    return { pole_id: dt.dt_id, children: [], topology_source: 'inferred' };
  }

  // Create a fast lookup for poles by ID
  const poleMap = new Map<string, Pole>();
  poles.forEach(p => poleMap.set(p.pole_id, p));

  // Also represent the DT as a pseudo-pole for distance calculations
  const dtPoint = { pole_id: dt.dt_id, lat: dt.lat, lon: dt.lon };
  
  const allNodes = [dtPoint, ...poles];
  
  // Calculate distances between all pairs, but limit to nearest N for each node
  // This is a naive approach, but with N=240 poles max, computing all pairs and sorting is (240^2 = 57600), which is very fast.
  const adjacency = new Map<string, Array<{ target: string, weight: number }>>();
  
  allNodes.forEach(node => {
    let neighbors: Array<{ target: string, weight: number, lat: number, lon: number }> = [];
    allNodes.forEach(other => {
      if (node.pole_id === other.pole_id) return;
      const dist = haversineDistance(node.lat, node.lon, other.lat, other.lon);
      neighbors.push({ target: other.pole_id, weight: dist, lat: other.lat, lon: other.lon });
    });
    
    // Sort by distance and take top MAX_CANDIDATE_EDGES_PER_POLE
    neighbors.sort((a, b) => a.weight - b.weight);
    neighbors = neighbors.slice(0, MAX_CANDIDATE_EDGES_PER_POLE);

    // Apply edge crossing heuristic penalty
    for (const neighbor of neighbors) {
      let isCrossed = false;
      for (const thirdPole of allNodes) {
        if (thirdPole.pole_id === node.pole_id || thirdPole.pole_id === neighbor.target) continue;
        
        // Skip penalty if the candidate itself is far away to optimize
        // But for 240 poles this inner loop is (10 * 240) = 2400 per pole -> 600,000 ops, well under 1ms
        const distToLine = distanceToLineSegment(
          thirdPole.lat, thirdPole.lon,
          node.lat, node.lon,
          neighbor.lat, neighbor.lon
        );

        if (distToLine < CROSSING_THRESHOLD_METERS) {
          // ensure the third pole is actually *between* the two endpoints, not just on the infinite line
          const dist1 = haversineDistance(node.lat, node.lon, thirdPole.lat, thirdPole.lon);
          const dist2 = haversineDistance(neighbor.lat, neighbor.lon, thirdPole.lat, thirdPole.lon);
          if (dist1 < neighbor.weight && dist2 < neighbor.weight) {
            isCrossed = true;
            break;
          }
        }
      }

      if (isCrossed) {
        neighbor.weight *= EDGE_CROSSING_PENALTY_MULTIPLIER;
      }
    }

    adjacency.set(node.pole_id, neighbors.map(n => ({ target: n.target, weight: n.weight })));
  });

  // Prim's algorithm
  // Start from DT
  const mstEdges: Array<{ from: string, to: string }> = [];
  const inMst = new Set<string>();
  inMst.add(dt.dt_id);

  // We need to connect all nodes. 
  const numNodesToConnect = poles.length;
  
  while (inMst.size < numNodesToConnect + 1) { // +1 for DT
    let minEdge = { from: '', to: '', weight: Infinity };
    
    for (const u of inMst) {
      const edges = adjacency.get(u) || [];
      for (const edge of edges) {
        if (!inMst.has(edge.target) && edge.weight < minEdge.weight) {
          minEdge = { from: u, to: edge.target, weight: edge.weight };
        }
      }
    }
    
    // If no edge found but we haven't connected all nodes, it means the graph is disconnected.
    // Given the full connectivity logic, this shouldn't happen unless N was too small.
    // If it happens, fallback to connecting to the closest node overall.
    if (minEdge.weight === Infinity) {
       // Fallback: find any unconnected node and connect it to the closest node in MST
       let closestEdge = { from: '', to: '', weight: Infinity };
       const unconnectedNodes = poles.filter(p => !inMst.has(p.pole_id));
       for (const u of inMst) {
         const uLat = u === dt.dt_id ? dt.lat : poleMap.get(u)!.lat;
         const uLon = u === dt.dt_id ? dt.lon : poleMap.get(u)!.lon;
         for (const v of unconnectedNodes) {
           const dist = haversineDistance(uLat, uLon, v.lat, v.lon);
           if (dist < closestEdge.weight) {
             closestEdge = { from: u, to: v.pole_id, weight: dist };
           }
         }
       }
       if (closestEdge.weight !== Infinity) {
         minEdge = closestEdge;
       } else {
         break; // impossible
       }
    }

    inMst.add(minEdge.to);
    mstEdges.push(minEdge);
  }

  // Convert edge list into tree structure starting at DT
  const buildSubtree = (nodeId: string): DtNode => {
    const childrenIds = mstEdges.filter(e => e.from === nodeId).map(e => e.to);
    return {
      pole_id: nodeId,
      topology_source: 'inferred',
      children: childrenIds.map(childId => buildSubtree(childId))
    };
  };

  return buildSubtree(dt.dt_id);
}
