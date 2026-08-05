import { describe, it, expect } from 'vitest';
import { generateNetwork } from '../src/seed/generateNetwork';

// Haversine distance in meters
function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3;
  const p1 = lat1 * Math.PI/180;
  const p2 = lat2 * Math.PI/180;
  const dp = (lat2-lat1) * Math.PI/180;
  const dl = (lon2-lon1) * Math.PI/180;

  const a = Math.sin(dp/2) * Math.sin(dp/2) +
            Math.cos(p1) * Math.cos(p2) *
            Math.sin(dl/2) * Math.sin(dl/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

describe('Synthetic Network Generator', () => {
  const SEED = 12345;
  const network = generateNetwork(SEED);

  it('Determinism test: calling generator twice yields same output', () => {
    const network2 = generateNetwork(SEED);
    expect(network.feeders).toEqual(network2.feeders);
    expect(network.transformers).toEqual(network2.transformers);
    // Deep equal on big arrays can be slow, but it's important for this test
    expect(network.poles.length).toBe(network2.poles.length);
    expect(network.poles[0]).toEqual(network2.poles[0]);
    expect(network.poles[network.poles.length - 1]).toEqual(network2.poles[network2.poles.length - 1]);
  });

  it('Proportions test: device coverage, topology missing, pincode missing', () => {
    const totalPoles = network.poles.length;
    const totalDTs = network.transformers.length;
    
    let deviceCount = 0;
    let missingPincodeCount = 0;
    
    network.poles.forEach(p => {
      if (p.device_id) deviceCount++;
      if (!p.pincode) missingPincodeCount++;
    });

    const deviceCoverage = deviceCount / totalPoles;
    const pincodeMissing = missingPincodeCount / totalPoles;

    expect(deviceCoverage).toBeGreaterThan(0.88);
    expect(deviceCoverage).toBeLessThan(0.94);
    
    expect(pincodeMissing).toBeGreaterThan(0.01);
    expect(pincodeMissing).toBeLessThan(0.05);

    // Check unknown topology DTs (every pole for that DT should have unknown source)
    const dtMap = new Map<string, boolean>(); // dt_id -> is unknown?
    network.poles.forEach(p => {
      if (!dtMap.has(p.dt_id)) {
        dtMap.set(p.dt_id, p.topology_source === 'unknown');
      }
    });

    let unknownDTCount = 0;
    for (const isUnknown of dtMap.values()) {
      if (isUnknown) unknownDTCount++;
    }

    const missingTopologyRatio = unknownDTCount / totalDTs;
    expect(missingTopologyRatio).toBeGreaterThan(0.50);
    expect(missingTopologyRatio).toBeLessThan(0.70);
  });

  it('Tree validity test: walk from pole to root', () => {
    const poleMap = new Map();
    network.poles.forEach(p => poleMap.set(p.pole_id, p));

    // Only test DTs with recorded topology
    const recordedPoles = network.poles.filter(p => p.topology_source === 'recorded');

    for (const pole of recordedPoles) {
      let current = pole;
      let hops = 0;
      const maxHops = 300; // Unlikely to exceed max poles per DT (240)
      const visited = new Set();
      
      while (current.parent_pole_id) {
        if (visited.has(current.pole_id)) {
          throw new Error(`Cycle detected at pole ${current.pole_id}`);
        }
        visited.add(current.pole_id);
        hops++;
        if (hops > maxHops) {
          throw new Error(`Path too long for ${pole.pole_id}`);
        }
        
        current = poleMap.get(current.parent_pole_id);
        expect(current).toBeDefined();
      }
    }
  });

  it('Geographic sanity test: poles are within plausible radius', () => {
    const dtMap = new Map();
    network.transformers.forEach(dt => dtMap.set(dt.dt_id, dt));

    network.poles.forEach(pole => {
      const dt = dtMap.get(pole.dt_id);
      const dist = distanceMeters(pole.lat, pole.lon, dt.lat, dt.lon);
      
      // Should be within ~15km max. Given 30m steps and max 240 poles (which is a tree, not straight line),
      // max theoretical straight distance is 240 * 30 = 7.2km.
      expect(dist).toBeLessThan(15000); 
    });
  });
});
