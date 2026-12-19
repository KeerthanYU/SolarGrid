import apiClient from './client';

export async function listGeneration(params = {}) {
  const { data } = await apiClient.get('/generation', { params });
  return data;
}

export async function createGeneration(payload) {
  const { data } = await apiClient.post('/generation', payload);
  return data.data;
}

export async function listConsumption(params = {}) {
  const { data } = await apiClient.get('/consumption', { params });
  return data;
}

export async function createConsumption(payload) {
  const { data } = await apiClient.post('/consumption', payload);
  return data.data;
}

export async function fetchEnergyBalance(params = {}) {
  const { data } = await apiClient.get('/generation/balance', { params });
  return data.data;
}
