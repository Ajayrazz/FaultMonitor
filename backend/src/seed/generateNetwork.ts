import { Random } from './random';
import { randomWalk } from './geo';
import { Feeder, Transformer, Pole, PoleState, TopologySource } from '../db/schema-types';

export function generateNetwork(seed: number) {
  const rng = new Random(seed);
  
  const substations = ['SS-North', 'SS-South', 'SS-East', 'SS-West'];
  const feeders: Feeder[] = [];
  const transformers: Transformer[] = [];
  const poles: Pole[] = [];
  const poleStates: PoleState[] = [];
  
  // Base location (e.g. Bangalore center)
  const baseLat = 12.9716;
  const baseLon = 77.5946;
  
  const numFeeders = rng.int(15, 31); // 15 to 30
  
  for (let i = 0; i < numFeeders; i++) {
    feeders.push({
      feeder_id: `F-${i + 1}`,
      substation_id: rng.choice(substations),
    });
  }
  
  const numDTs = rng.int(100, 201); // 100 to 200
  
  // Assign DTs to feeders
  for (let i = 0; i < numDTs; i++) {
    const dtId = `DT-${i + 1}`;
    const feeder = rng.choice(feeders);
    
    // DT location within roughly ~5km of base
    const lat = baseLat + rng.float(-0.045, 0.045);
    const lon = baseLon + rng.float(-0.045, 0.045);
    
    transformers.push({
      dt_id: dtId,
      feeder_id: feeder.feeder_id,
      lat,
      lon,
      capacity_kva: rng.choice([100, 250, 500]),
      households_served: rng.int(50, 500)
    });
    
    // For each DT, 9 to 240 poles (median ~70).
    const skew = Math.pow(rng.float(0, 1), 1.5); // Bias towards smaller numbers
    const numPoles = Math.floor(9 + skew * (240 - 9));
    
    const isTopologyRecorded = rng.chance(0.40); // 40% fully populated
    
    let currentPoleIndex = 0;
    
    const numBranches = rng.int(1, 6);
    const dtPoles: { pole: Pole, state: PoleState }[] = [];
    
    for (let b = 0; b <= numBranches; b++) {
      if (currentPoleIndex >= numPoles) break;
      
      const branchPoles = b === 0 
        ? rng.int(Math.max(1, Math.floor(numPoles * 0.4)), Math.max(2, Math.floor(numPoles * 0.8))) 
        : rng.int(1, Math.max(2, Math.floor((numPoles - currentPoleIndex) / (numBranches - b + 1)))); 
      
      const polesToGenerate = Math.min(branchPoles, numPoles - currentPoleIndex);
      if (polesToGenerate <= 0) continue;
      
      let startLat = lat;
      let startLon = lon;
      let branchParentId: string | null = null;
      
      if (b > 0 && dtPoles.length > 0) {
        const parentNode = rng.choice(dtPoles).pole;
        startLat = parentNode.lat;
        startLon = parentNode.lon;
        branchParentId = parentNode.pole_id;
      }
      
      const walk = randomWalk(startLat, startLon, polesToGenerate, rng, 30);
      
      let prevPoleId = branchParentId;
      
      for (let w = 0; w < walk.length; w++) {
        currentPoleIndex++;
        const poleId = `${dtId}-P-${currentPoleIndex}`;
        
        const seq = isTopologyRecorded ? currentPoleIndex : null;
        const parent = isTopologyRecorded ? prevPoleId : null;
        const topologySource: TopologySource = isTopologyRecorded ? 'recorded' : 'unknown';
        
        const hasDevice = rng.chance(0.91);
        const deviceId = hasDevice ? `KSPDB-SD${feeder.feeder_id}-${dtId}-${currentPoleIndex}` : null;
        let fwVersion: string | null = null;
        if (hasDevice) {
          fwVersion = rng.chance(0.08) ? '1.2.0' : '1.3.0';
        }
        
        const hasPincode = rng.chance(0.97);
        const pincode = hasPincode ? '560001' : null;
        
        const pole: Pole = {
          pole_id: poleId,
          lat: walk[w].lat,
          lon: walk[w].lon,
          feeder_id: feeder.feeder_id,
          dt_id: dtId,
          seq_on_line: seq,
          parent_pole_id: parent,
          pole_type: rng.choice(['LT-9m-PCC', 'LT-8m-Steel', 'LT-8m-Spun']),
          ward: `Ward-${rng.int(1, 100)}`,
          pincode,
          device_id: deviceId,
          current_device_id: deviceId,
          topology_source: topologySource,
          fw_version: fwVersion
        };
        
        const state: PoleState = {
          pole_id: poleId,
          dt_id: dtId,
          energized: true,
          last_seen_ts: new Date('2026-08-05T00:00:00Z'), // static for determinism
          last_event: 'heartbeat',
          state_confidence: 1.0,
          reason: 'reported_live'
        };
        
        dtPoles.push({ pole, state });
        prevPoleId = poleId;
      }
    }
    
    for (const dp of dtPoles) {
      poles.push(dp.pole);
      poleStates.push(dp.state);
    }
  }
  
  return { feeders, transformers, poles, poleStates };
}
