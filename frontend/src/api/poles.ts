import { apiClient } from './client';
import type { Pole, PoleState } from '../types/schema';

export async function fetchPoles(params?: { dtId?: string; feederId?: string; energized?: boolean }): Promise<Array<Pole & { state?: PoleState }>> {
  const res = await apiClient.get('/poles', { params });
  return res.data;
}
