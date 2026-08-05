import { apiClient } from './client';

export type ComplaintStatus = 'open' | 'investigating' | 'resolved';

export interface Complaint {
  id: number;
  customer_name: string;
  phone: string;
  address_description: string;
  status: ComplaintStatus;
  created_at: string;
}

export const submitComplaint = async (data: Omit<Complaint, 'id' | 'status' | 'created_at'>) => {
  const response = await apiClient.post('/complaints', data);
  return response.data;
};

export const fetchComplaints = async (): Promise<Complaint[]> => {
  const response = await apiClient.get('/complaints');
  return response.data;
};

export const updateComplaintStatus = async (id: number, status: ComplaintStatus): Promise<Complaint> => {
  const response = await apiClient.patch(`/complaints/${id}/status`, { status });
  return response.data;
};
