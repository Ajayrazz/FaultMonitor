import { Router } from 'express';
import { getOrGenerateSummary } from '../ai/summaryService';
import { z } from 'zod';

export const aiSummaryRouter = Router();

aiSummaryRouter.get('/incidents/:id/summary', async (req, res) => {
  const id = z.coerce.number().parse(req.params.id);
  const result = await getOrGenerateSummary(id);
  res.json(result);
});
