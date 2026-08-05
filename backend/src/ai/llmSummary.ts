import { Incident } from '../db/schema-types';

/**
 * Calls the Gemini REST API to generate a richer summary.
 * If the API key is missing, or the call takes >3000ms, or any other error occurs,
 * this function throws an error, which the summaryService will catch to use the fallback.
 */
export async function generateLlmSummary(incident: Incident): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('No GEMINI_API_KEY provided');
  }

  const prompt = `
You are an expert power grid operator. Write a concise, 2-sentence incident summary for the following grid fault. Do not invent any facts, use only the provided structured data. Keep the tone professional, objective, and urgent.

Data:
Fault Type: ${incident.fault_type}
Affected Poles: ${incident.affected_pole_count}
Confidence: ${Math.round(incident.confidence * 100)}%
Topology Basis: ${incident.topology_basis}
DT ID: ${incident.dt_id}
Feeder ID: ${incident.feeder_id}
Boundary Pole: ${incident.boundary_pole_id || 'N/A'}
Pincode: ${incident.pincode || 'Unknown'}
  `.trim();

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3000); // Strict 3 second timeout

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{
          parts: [{ text: prompt }]
        }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 100,
        }
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Gemini API returned ${response.status}`);
    }

    const data = await response.json();
    const summary = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    
    if (!summary) {
      throw new Error('Invalid response structure from Gemini');
    }

    return summary.trim();
  } finally {
    clearTimeout(timeoutId);
  }
}
