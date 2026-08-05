import express from 'express';
import cors from 'cors';
import pinoHttp from 'pino-http';
import { connectWithRetry, logger } from './db/connection';
import healthRouter from './routes/health';
import telemetryRouter from './routes/telemetry';
import { startHeartbeatSweep } from './workers/heartbeatSweep';
import { buildDtTree } from './topology/buildTree';

const app = express();
const port = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());
app.use(pinoHttp({ logger }));

app.use('/health', healthRouter);
app.use('/telemetry', telemetryRouter);

// DEBUG ONLY: fetch tree topology
app.get('/debug/topology/:dtId', async (req, res) => {
  try {
    const tree = await buildDtTree(req.params.dtId);
    res.status(200).json(tree);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

const startServer = async () => {
  await connectWithRetry();

  startHeartbeatSweep();

  app.listen(port, () => {
    logger.info(`Backend server is running on port ${port}`);
  });
};

startServer();
