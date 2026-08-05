import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import { aiSummaryRouter } from '../src/routes/aiSummary';
import pool from '../src/db/connection';
import { generateTemplatedSummary } from '../src/ai/templatedSummary';

const app = express();
app.use(express.json());
app.use('/', aiSummaryRouter);

describe('Phase 12 — AI Summary', () => {
  const dummyIncident = {
    id: 1,
    fault_type: 'span',
    boundary_pole_id: 'P-123',
    boundary_parent_pole_id: 'P-124',
    dt_id: 'DT-1',
    feeder_id: 'F-1',
    affected_pole_count: 5,
    confidence: 0.9,
    topology_basis: 'recorded',
    pincode: '560078',
    status: 'detected',
  };

  beforeEach(() => {
    vi.spyOn(pool, 'query').mockImplementation(async (query: any, values?: any[]) => {
      if (query.includes('SELECT * FROM incidents')) {
        return { rows: [dummyIncident], rowCount: 1 } as any;
      }
      if (query.includes('UPDATE incidents')) {
        return { rowCount: 1 } as any;
      }
      return { rows: [], rowCount: 0 } as any;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Templated Summary', () => {
    it('generates correct string for span fault', () => {
      const summary = generateTemplatedSummary(dummyIncident as any);
      expect(summary).toBe('Span fault near pole P-123 and P-124. 5 poles affected in pincode 560078. High confidence — recorded topology.');
    });
  });

  describe('GET /incidents/:id/summary', () => {
    it('gracefully falls back to template when no GEMINI_API_KEY is present', async () => {
      const originalKey = process.env.GEMINI_API_KEY;
      delete process.env.GEMINI_API_KEY;

      const res = await request(app).get('/incidents/1/summary');
      expect(res.status).toBe(200);
      expect(res.body.source).toBe('template');
      expect(res.body.summary).toContain('Span fault near pole P-123 and P-124');

      if (originalKey) {
        process.env.GEMINI_API_KEY = originalKey;
      }
    });

    it('uses cached summary if available', async () => {
      vi.spyOn(pool, 'query').mockImplementation(async (query: any, values?: any[]) => {
        if (query.includes('SELECT * FROM incidents')) {
          return { rows: [{ ...dummyIncident, cached_summary: 'AI says hi', cached_summary_source: 'ai' }], rowCount: 1 } as any;
        }
        return { rows: [], rowCount: 0 } as any;
      });

      const res = await request(app).get('/incidents/1/summary');
      expect(res.status).toBe(200);
      expect(res.body.source).toBe('ai');
      expect(res.body.summary).toBe('AI says hi');
    });

    it('falls back to template on fetch error / timeout', async () => {
      process.env.GEMINI_API_KEY = 'dummy-key';
      
      // Mock global fetch to throw
      global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));

      const res = await request(app).get('/incidents/1/summary');
      expect(res.status).toBe(200); // Does NOT fail
      expect(res.body.source).toBe('template');

      delete process.env.GEMINI_API_KEY;
      // @ts-ignore
      delete global.fetch;
    });
  });
});
