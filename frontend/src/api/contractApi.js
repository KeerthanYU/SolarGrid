import apiClient from './client';

export async function listContracts(params = {}) {
  const { data } = await apiClient.get('/contracts', { params });
  return data;
}

export async function getContract(id) {
  const { data } = await apiClient.get(`/contracts/${id}`);
  return data.data;
}

export async function listEligibleSellers(params = {}) {
  const { data } = await apiClient.get('/contracts/eligible-sellers', { params });
  return data.data;
}

export async function listTradingParticipants(params = {}) {
  const { data } = await apiClient.get('/contracts/participants', { params });
  return data.data;
}

export async function createContract(payload) {
  const { data } = await apiClient.post('/contracts', payload);
  return data.data;
}

export async function updateContract(id, payload) {
  const { data } = await apiClient.put(`/contracts/${id}`, payload);
  return data.data;
}

export async function deleteContract(id) {
  const { data } = await apiClient.delete(`/contracts/${id}`);
  return data;
}
