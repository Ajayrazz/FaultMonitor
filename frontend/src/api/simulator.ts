import axios from 'axios';

const API_BASE = 'http://localhost:4000';

export async function triggerFault(faultType: string, targetId: string) {
  const res = await axios.post(`${API_BASE}/simulator/fault`, { faultType, targetId });
  return res.data;
}

export async function triggerNoise(noiseType: string, targetId: string) {
  const res = await axios.post(`${API_BASE}/simulator/noise`, { noiseType, targetId });
  return res.data;
}

export async function triggerRepair(targetId: string) {
  const res = await axios.post(`${API_BASE}/simulator/repair`, { targetId });
  return res.data;
}
