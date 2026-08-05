import { apiClient } from './client';

export async function triggerFault(faultType: string, targetId: string) {
  const res = await apiClient.post('/simulator/fault', { type: faultType, targetId });
  return res.data;
}

export async function triggerNoise(noiseType: string, targetId: string) {
  const res = await apiClient.post('/simulator/noise', { type: noiseType, targetId });
  return res.data;
}

export async function triggerRepair(targetId: string) {
  const res = await apiClient.post('/simulator/repair', { targetId });
  return res.data;
}
