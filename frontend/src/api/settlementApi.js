import apiClient from './client';

export async function listSettlements(params = {}) {
  const { data } = await apiClient.get('/settlements', { params });
  return data;
}

export async function getSettlement(id) {
  const { data } = await apiClient.get(`/settlements/${id}`);
  return data.data;
}

export async function createSettlement(payload) {
  const { data } = await apiClient.post('/settlements', payload);
  return data.data;
}

export async function updateSettlement(id, payload) {
  const { data } = await apiClient.put(`/settlements/${id}`, payload);
  return data.data;
}
