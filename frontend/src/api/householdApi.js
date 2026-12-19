import apiClient from './client';

export async function listHouseholds(params = {}) {
  const { data } = await apiClient.get('/households', { params });
  return data;
}

export async function getHousehold(id) {
  const { data } = await apiClient.get(`/households/${id}`);
  return data.data;
}

export async function createHousehold(payload) {
  const { data } = await apiClient.post('/households', payload);
  return data.data;
}

export async function updateHousehold(id, payload) {
  const { data } = await apiClient.put(`/households/${id}`, payload);
  return data.data;
}

export async function deleteHousehold(id) {
  const { data } = await apiClient.delete(`/households/${id}`);
  return data;
}
