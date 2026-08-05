import { apiClient } from './client';

export const loginOperator = async (credentials: { username: string; password: string }) => {
  const response = await apiClient.post('/auth/login', credentials);
  return response.data;
};
