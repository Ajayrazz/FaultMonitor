import express from 'express';
import cors from 'cors';
import pinoHttp from 'pino-http';
import rateLimit from 'express-rate-limit';
import { connectWithRetry, logger } from './db/connection';
import healthRouter from './routes/health';
import telemetryRouter from './routes/telemetry';
import simulatorRouter from './routes/simulator';
import { startHeartbeatSweep } from './workers/heartbeatSweep';
import { buildDtTree } from './topology/buildTree';

const app = express();
const port = process.env.PORT || 4000;

app.use(express.json());
app.use(cors());
app.use(pinoHttp({ logger }));

// Apply rate limiting (e.g. 100 requests per 15 minutes)
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100
});

// Routes
app.use('/health', healthRouter);
app.use('/telemetry', telemetryRouter);
app.use('/simulator', simulatorRouter);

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
