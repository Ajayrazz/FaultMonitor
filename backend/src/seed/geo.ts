import { Random } from './random';

// Standard geographic helpers for generating synthetic networks

// Calculate a new coordinate given a starting lat/lon, distance in meters, and bearing in degrees
export function destinationPoint(lat: number, lon: number, distanceMeters: number, bearingDegrees: number) {
  const R = 6371e3; // Earth radius in meters
  const δ = distanceMeters / R;
  const θ = (bearingDegrees * Math.PI) / 180;
  
  const φ1 = (lat * Math.PI) / 180;
  const λ1 = (lon * Math.PI) / 180;

  const φ2 = Math.asin(
    Math.sin(φ1) * Math.cos(δ) +
    Math.cos(φ1) * Math.sin(δ) * Math.cos(θ)
  );
  
  const λ2 = λ1 + Math.atan2(
    Math.sin(θ) * Math.sin(δ) * Math.cos(φ1),
    Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2)
  );

  return {
    lat: (φ2 * 180) / Math.PI,
    lon: (λ2 * 180) / Math.PI
  };
}

// Generate a realistic random walk for poles starting from a given point
export function randomWalk(
  startLat: number,
  startLon: number,
  steps: number,
  rng: Random,
  stepDistanceMeters = 30 // Approx distance between distribution poles
) {
  const path = [{ lat: startLat, lon: startLon }];
  
  // Pick an initial bearing for this line
  let currentBearing = rng.float(0, 360);
  
  for (let i = 1; i < steps; i++) {
    // Wander slightly from current bearing (e.g., +/- 15 degrees)
    currentBearing += rng.float(-15, 15);
    
    // Calculate next point
    const nextPoint = destinationPoint(path[i-1].lat, path[i-1].lon, stepDistanceMeters, currentBearing);
    path.push(nextPoint);
  }
  
  return path;
}

// Haversine distance between two points in meters
export function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // Earth radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

// Distance from a point (pLat, pLon) to a line segment defined by (aLat, aLon) and (bLat, bLon)
// This is an approximation using equirectangular projection, sufficient for small distances (< 1km)
export function distanceToLineSegment(
  pLat: number, pLon: number,
  aLat: number, aLon: number,
  bLat: number, bLon: number
): number {
  const R = 6371e3;
  // Convert to radians
  const lat1 = (aLat * Math.PI) / 180;
  const lon1 = (aLon * Math.PI) / 180;
  const lat2 = (bLat * Math.PI) / 180;
  const lon2 = (bLon * Math.PI) / 180;
  const lat3 = (pLat * Math.PI) / 180;
  const lon3 = (pLon * Math.PI) / 180;

  // Approximate flat-earth distances (x, y) around the segment
  // scale longitude by cosine of average latitude
  const avgLat = (lat1 + lat2 + lat3) / 3;
  const x1 = lon1 * Math.cos(avgLat) * R;
  const y1 = lat1 * R;
  const x2 = lon2 * Math.cos(avgLat) * R;
  const y2 = lat2 * R;
  const x3 = lon3 * Math.cos(avgLat) * R;
  const y3 = lat3 * R;

  // Vector AB and AP
  const dx = x2 - x1;
  const dy = y2 - y1;
  
  if (dx === 0 && dy === 0) {
    // Segment is a point, return distance to that point
    return haversineDistance(pLat, pLon, aLat, aLon);
  }

  // Calculate projection of AP onto AB (t is the scalar parameter along AB)
  const t = ((x3 - x1) * dx + (y3 - y1) * dy) / (dx * dx + dy * dy);

  // Find the closest point on the segment
  let closestX, closestY;
  if (t < 0) {
    closestX = x1;
    closestY = y1;
  } else if (t > 1) {
    closestX = x2;
    closestY = y2;
  } else {
    closestX = x1 + t * dx;
    closestY = y1 + t * dy;
  }

  // Distance from P to closest point
  const dist = Math.sqrt((x3 - closestX) ** 2 + (y3 - closestY) ** 2);
  return dist;
}
