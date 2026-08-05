import { apiClient } from './client';
import type { Incident } from '../types/schema';
import type { IncidentDetail, PatchIncidentStatusRequest } from '../types/api';

export async function fetchIncidents(status?: string): Promise<Incident[]> {
  const params = status ? { status } : {};
  const res = await apiClient.get('/incidents', { params });
  return res.data;
}

export async function fetchIncidentById(id: number): Promise<IncidentDetail> {
  const res = await apiClient.get(`/incidents/${id}`);
  return res.data;
}

export async function updateIncidentStatus(id: number, req: PatchIncidentStatusRequest): Promise<IncidentDetail> {
  const res = await apiClient.patch(`/incidents/${id}/status`, req);
  return res.data;
}
