import axios from 'axios';
import type { Incident } from '../types/schema';
import type { IncidentDetail, PatchIncidentStatusRequest } from '../types/api';

const API_BASE = 'http://localhost:4000';

export async function fetchIncidents(status?: string): Promise<Incident[]> {
  const params = status ? { status } : {};
  const res = await axios.get(`${API_BASE}/incidents`, { params });
  return res.data;
}

export async function fetchIncidentById(id: number): Promise<IncidentDetail> {
  const res = await axios.get(`${API_BASE}/incidents/${id}`);
  return res.data;
}

export async function updateIncidentStatus(id: number, req: PatchIncidentStatusRequest): Promise<IncidentDetail> {
  const res = await axios.patch(`${API_BASE}/incidents/${id}/status`, req);
  return res.data;
}
