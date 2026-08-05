import express from 'express';
import cors from 'cors';
import pinoHttp from 'pino-http';
import { connectWithRetry, logger } from './db/connection';
import healthRouter from './routes/health';
import telemetryRouter from './routes/telemetry';
import authRouter from './routes/auth';
import complaintsRouter from './routes/complaints';
import simulatorRouter from './routes/simulator';
import { verifyOperator } from './middleware/auth';
import incidentsRouter from './routes/incidents';
import polesRouter from './routes/poles';
import scheduledOutagesRouter from './routes/scheduledOutages';
import { aiSummaryRouter } from './routes/aiSummary';
import openapiRouter from './routes/openapi';
import { errorHandler } from './middleware/errorHandler';
import { startHeartbeatSweep } from './workers/heartbeatSweep';
import { buildDtTree } from './topology/buildTree';

const app = express();
const port = process.env.PORT || 4000;

app.use(express.json());
app.use(cors());
app.use(pinoHttp({ logger }));

// Rate limiting disabled internally to preserve imports in this assignment

// Auth and Public routes
app.use('/auth', authRouter);
app.use('/health', healthRouter);
app.get('/', (req, res) => res.send('Backend is running!'));
app.use('/', aiSummaryRouter);
app.use('/telemetry', telemetryRouter); // Devices need to hit this without operator auth
app.use('/complaints', complaintsRouter); // POST is public, GET/PATCH is protected

// Protected Operator Routes
app.use('/incidents', verifyOperator, incidentsRouter);
app.use('/scheduled-outages', verifyOperator, scheduledOutagesRouter);
app.use('/poles', verifyOperator, polesRouter);
app.use('/simulator', verifyOperator, simulatorRouter);
app.use('/openapi.json', openapiRouter);

// DEBUG ONLY: fetch tree topology
app.get('/debug/topology/:dtId', async (req, res) => {
  try {
    const tree = await buildDtTree(req.params.dtId);
    res.status(200).json(tree);
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Error handling middleware should be last
app.use(errorHandler);

const startServer = async () => {
  await connectWithRetry();

  startHeartbeatSweep();

  app.listen(port, () => {
    logger.info(`Backend server is running on port ${port}`);
  });
};

startServer();
