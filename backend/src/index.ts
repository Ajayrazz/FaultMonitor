import express from 'express';
import cors from 'cors';
import pinoHttp from 'pino-http';
import { connectWithRetry, logger } from './db/connection';
import healthRouter from './routes/health';

const app = express();
const port = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());
app.use(pinoHttp({ logger }));

app.use('/health', healthRouter);

const startServer = async () => {
  await connectWithRetry();

  app.listen(port, () => {
    logger.info(`Backend server is running on port ${port}`);
  });
};

startServer();
