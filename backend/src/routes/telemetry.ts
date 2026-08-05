import { Router, Request, Response } from 'express';
import { processTelemetry } from '../services/ingest';

const router = Router();

router.post('/', (req: Request, res: Response) => {
  const { device_id, pole_id, event, energized, ts, seq, battery_mv, rssi, fw } = req.body;

  // Basic structural validation
  if (
    typeof device_id !== 'string' ||
    typeof pole_id !== 'string' ||
    typeof event !== 'string' ||
    typeof energized !== 'boolean' ||
    typeof ts !== 'string' ||
    typeof seq !== 'number' ||
    typeof battery_mv !== 'number' ||
    typeof rssi !== 'number' ||
    typeof fw !== 'string'
  ) {
    return res.status(400).json({ error: 'Malformed JSON or missing required fields' });
  }

  const device_ts = new Date(ts);
  if (isNaN(device_ts.getTime())) {
    return res.status(400).json({ error: 'Invalid timestamp format' });
  }

  // Acknowledge receipt immediately (202 Accepted)
  res.status(202).json({ accepted: true });

  // Process asynchronously
  processTelemetry({
    device_id,
    pole_id,
    event,
    energized,
    device_ts,
    seq,
    battery_mv,
    rssi,
    fw
  }).catch(err => {
    // Already logged in service, but catch just in case
    console.error('Unhandled error in processTelemetry:', err);
  });
});

export default router;
