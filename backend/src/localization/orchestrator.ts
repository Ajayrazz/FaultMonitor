import pool from '../db/connection';
import { detectBoundariesForDt } from './detectBoundaries';
import { processBoundaries } from './groupIncidents';
import { runVerificationCheck } from '../services/verificationCheck';
import pino from 'pino';
const logger = pino();
const _global = global as any;
_global.dtMutexes = _global.dtMutexes || new Map<string, Promise<void>>();
const dtMutexes = _global.dtMutexes;
_global.pendingRuns = _global.pendingRuns || new Map<string, Promise<void>>();
const pendingRuns = _global.pendingRuns;

/**
 * Runs the fault localization algorithm for a single DT, or all DTs if no ID is provided.
 */
export async function runLocalization(dtId?: string): Promise<void> {
  if (dtId) {
    if (pendingRuns.has(dtId)) {
      return pendingRuns.get(dtId);
    }
    
    const promise = new Promise<void>((resolve) => {
      setTimeout(async () => {
        pendingRuns.delete(dtId);
        
        const run = async () => {
      try {
        const boundaries = await detectBoundariesForDt(dtId);
        await processBoundaries(dtId, boundaries);
        await runVerificationCheck(dtId);
      } catch (err: unknown) {
        logger.error(`Localization failed for DT ${dtId}: ${(err as Error).message}`);
      }
    };
    
        const existingPromise = dtMutexes.get(dtId) || Promise.resolve();
        const nextPromise = existingPromise.then(run).catch(() => {});
        dtMutexes.set(dtId, nextPromise);
        await nextPromise;
        resolve();
      }, 500); // 500ms debounce
    });
    
    pendingRuns.set(dtId, promise);
    await promise;
  } else {
    // Run for all DTs
    try {
      const res = await pool.query('SELECT dt_id FROM transformers');
      for (const row of res.rows) {
        const boundaries = await detectBoundariesForDt(row.dt_id);
        await processBoundaries(row.dt_id, boundaries);
      }
      await runVerificationCheck(); // run globally after all are processed
      logger.info(`Localization sweep completed for ${res.rowCount} DTs`);
    } catch (err: unknown) {
      logger.error(`Localization sweep failed: ${(err as Error).message}`);
    }
  }
}
