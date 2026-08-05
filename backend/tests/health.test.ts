import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import healthRouter from '../src/routes/health';
import * as dbConnection from '../src/db/connection';

const app = express();
app.use('/health', healthRouter);

describe('GET /health', () => {
  it('should return 200 and db: connected when DB is reachable', async () => {
    vi.spyOn(dbConnection, 'checkDbConnection').mockResolvedValueOnce(true);

    const response = await request(app).get('/health');
    
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ok',
      db: 'connected',
    });
  });

  it('should return 503 and db: unavailable when DB is unreachable', async () => {
    vi.spyOn(dbConnection, 'checkDbConnection').mockResolvedValueOnce(false);

    const response = await request(app).get('/health');
    
    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: 'degraded',
      db: 'unavailable',
    });
  });
});
