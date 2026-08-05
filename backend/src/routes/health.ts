import { Router, Request, Response } from 'express';
import { checkDbConnection } from '../db/connection';

const router = Router();

router.get('/', async (_req: Request, res: Response) => {
  const isDbConnected = await checkDbConnection();

  if (isDbConnected) {
    res.status(200).json({
      status: 'ok',
      db: 'connected',
    });
  } else {
    res.status(503).json({
      status: 'degraded',
      db: 'unavailable',
    });
  }
});

export default router;
