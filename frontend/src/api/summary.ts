import { apiClient } from './client';

export interface SummaryResponse {
  summary: string;
  source: 'ai' | 'template';
}

export const fetchSummary = async (incidentId: number): Promise<SummaryResponse> => {
  const response = await apiClient.get(`/incidents/${incidentId}/summary`);
  return response.data;
};
