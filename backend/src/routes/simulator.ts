import { Router, Request, Response } from 'express';
import { injectFault } from '../simulator/faultInjector';
import { injectNoise } from '../simulator/noiseInjector';
import { injectRepair } from '../simulator/repairInjector';
import { logger } from '../db/connection';

const router = Router();

router.post('/fault', async (req: Request, res: Response) => {
  try {
    const { type, targetId, realistic } = req.body;
    if (!type || !targetId) {
      return res.status(400).json({ error: 'type and targetId are required' });
    }
    
    if (!['span', 'dt', 'feeder'].includes(type)) {
      return res.status(400).json({ error: 'invalid type' });
    }
    
    const isRealistic = realistic !== undefined ? !!realistic : true;
    
    const result = await injectFault(type, targetId, isRealistic);
    return res.status(202).json(result);
  } catch (err: unknown) {
    logger.error({ err }, 'Error in POST /simulator/fault');
    if (err.message && err.message.includes('not found')) {
      return res.status(404).json({ error: err.message });
    }
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/noise', async (req: Request, res: Response) => {
  try {
    const { type, targetId } = req.body;
    if (!type || !targetId) {
      return res.status(400).json({ error: 'type and targetId are required' });
    }
    
    if (!['dead_sensor', 'scheduled_outage'].includes(type)) {
      return res.status(400).json({ error: 'invalid type' });
    }
    
    const result = await injectNoise(type, targetId);
    return res.status(202).json(result);
  } catch (err: unknown) {
    logger.error({ err }, 'Error in POST /simulator/noise');
    if (err.message && err.message.includes('not found')) {
      return res.status(404).json({ error: err.message });
    }
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/repair', async (req: Request, res: Response) => {
  try {
    const { faultId, targetId, realistic } = req.body;
    const id = faultId || targetId;
    if (!id) {
      return res.status(400).json({ error: 'faultId or targetId is required' });
    }
    
    const isRealistic = realistic !== undefined ? !!realistic : true;
    
    const result = await injectRepair(parseInt(id, 10), isRealistic);
    if (!result.repairing) {
      return res.status(404).json({ error: 'Incident not found or has no active poles' });
    }
    
    return res.status(202).json(result);
  } catch (err: unknown) {
    logger.error({ err }, 'Error in POST /simulator/repair');
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
