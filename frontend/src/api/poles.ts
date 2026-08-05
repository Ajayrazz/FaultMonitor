import axios from 'axios';
import type { Pole, PoleState } from '../types/schema';

const API_BASE = 'http://localhost:4000';

export async function fetchPoles(params?: { dtId?: string; feederId?: string; energized?: boolean }): Promise<Array<Pole & { state?: PoleState }>> {
  const res = await axios.get(`${API_BASE}/poles`, { params });
  return res.data;
}
