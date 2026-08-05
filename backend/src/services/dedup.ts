import pool from '../db/connection';

// In-memory cache for device_id -> highest seq seen
// This avoids hitting the DB for every deduplication check under high burst load.
const seqCache = new Map<string, number>();

/**
 * Checks if a message is a duplicate or stale.
 * A message is accepted if:
 * 1. It's a 'boot' event (seq resets)
 * 2. It has a seq > last seen seq for that device
 * 3. We have no prior seq recorded
 * 
 * If accepted, it updates the cache to the new seq.
 */
export async function checkDedup(deviceId: string, seq: number, event: string): Promise<boolean> {
  const isBoot = event === 'boot';
  
  if (isBoot) {
    // Boot events reset the sequence number
    seqCache.set(deviceId, seq);
    return true;
  }

  // Check in-memory cache first
  let highestSeq = seqCache.get(deviceId);

  if (highestSeq === undefined) {
    // Cache miss, look up in database
    const res = await pool.query(
      'SELECT seq FROM telemetry_raw WHERE device_id = $1 ORDER BY seq DESC LIMIT 1',
      [deviceId]
    );
    if (res.rowCount && res.rowCount > 0) {
      highestSeq = res.rows[0].seq;
      seqCache.set(deviceId, highestSeq as number);
    } else {
      // No prior messages
      highestSeq = -1;
    }
  }

  if (seq <= highestSeq!) {
    return false; // Stale or duplicate
  }

  // Accept and update cache
  seqCache.set(deviceId, seq);
  return true;
}

// For testing purposes
export function clearDedupCache() {
  seqCache.clear();
}
