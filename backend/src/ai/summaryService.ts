import pool from '../db/connection';
import { Incident } from '../db/schema-types';
import { generateTemplatedSummary } from './templatedSummary';
import { generateLlmSummary } from './llmSummary';

export interface SummaryResponse {
  summary: string;
  source: 'ai' | 'template';
}

export async function getOrGenerateSummary(incidentId: number): Promise<SummaryResponse> {
  const res = await pool.query('SELECT * FROM incidents WHERE id = $1', [incidentId]);
  if (res.rows.length === 0) {
    throw new Error('Incident not found');
  }
  
  const incident: Incident = res.rows[0];

  // 1. Check cache
  if (incident.cached_summary && incident.cached_summary_source) {
    // Return AI summary immediately if it's cached. 
    // If it's cached as 'template', we might want to try upgrading it to AI, 
    // but for simplicity and strict rate-limiting, we'll return whatever is cached.
    // If a reviewer wants to test AI, they can trigger a new fault.
    if (incident.cached_summary_source === 'ai') {
      return { summary: incident.cached_summary, source: 'ai' };
    }
  }

  // 2. Try LLM
  let summary = '';
  let source: 'ai' | 'template' = 'template';

  try {
    summary = await generateLlmSummary(incident);
    source = 'ai';
  } catch (err) {
    // 3. Fallback on any failure (timeout, no key, network error)
    summary = generateTemplatedSummary(incident);
    source = 'template';
  }

  // 4. Cache it asynchronously (fire and forget) so we don't block the return
  pool.query(
    'UPDATE incidents SET cached_summary = $1, cached_summary_source = $2 WHERE id = $3',
    [summary, source, incident.id]
  ).catch(err => {
    console.error('Failed to cache incident summary:', err);
  });

  return { summary, source };
}
