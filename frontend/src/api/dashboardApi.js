import apiClient from './client';

export async function fetchDashboardSummary(params = {}) {
  const { data } = await apiClient.get('/dashboard/summary', { params });
  return data.data;
}

export async function fetchDashboardGeneration(params = {}) {
  const { data } = await apiClient.get('/dashboard/generation', { params });
  return data.data;
}

export async function fetchDashboardConsumption(params = {}) {
  const { data } = await apiClient.get('/dashboard/consumption', { params });
  return data.data;
}

export async function fetchDashboardTrading(params = {}) {
  const { data } = await apiClient.get('/dashboard/trading', { params });
  return data.data;
}

export async function fetchRecentActivity(params = {}) {
  const { data } = await apiClient.get('/dashboard/recent-activity', { params });
  return data.data;
}

export async function fetchDashboardEnergyBalance(params = {}) {
  const { data } = await apiClient.get('/dashboard/energy-balance', { params });
  return data.data;
}
