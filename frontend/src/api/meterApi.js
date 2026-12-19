import apiClient from './client';

export async function listMeters(params = {}) {
  const { data } = await apiClient.get('/meters', { params });
  return data;
}

export async function getMeter(id) {
  const { data } = await apiClient.get(`/meters/${id}`);
  return data.data;
}

export async function createMeter(payload) {
  const { data } = await apiClient.post('/meters', payload);
  return data.data;
}

export async function updateMeter(id, payload) {
  const { data } = await apiClient.put(`/meters/${id}`, payload);
  return data.data;
}

export async function deleteMeter(id) {
  const { data } = await apiClient.delete(`/meters/${id}`);
  return data;
}
