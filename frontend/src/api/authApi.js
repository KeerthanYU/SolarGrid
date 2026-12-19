import apiClient, { setCsrfTokenCache } from './client';

export async function fetchCsrfToken() {
  const { data } = await apiClient.get('/auth/csrf-token');
  if (data?.data?.csrfToken) {
    setCsrfTokenCache(data.data.csrfToken);
  }
  return data.data;
}

export async function loginRequest(credentials) {
  const { data } = await apiClient.post('/auth/login', credentials);
  if (data?.data?.csrfToken) {
    setCsrfTokenCache(data.data.csrfToken);
  }
  return data.data;
}

export async function logoutRequest() {
  await fetchCsrfToken().catch(() => {});
  const { data } = await apiClient.post('/auth/logout');
  setCsrfTokenCache(null);
  return data;
}

export async function fetchCurrentUser() {
  const { data } = await apiClient.get('/auth/me');
  return data.data;
}

export async function listUsers(params = {}) {
  const { data } = await apiClient.get('/auth/users', { params });
  return data;
}

export async function createUser(payload) {
  const { data } = await apiClient.post('/auth/users', payload);
  return data.data;
}

export async function updateUserStatus(userId, accountStatus) {
  const { data } = await apiClient.patch(`/auth/users/${userId}/status`, { accountStatus });
  return data.data;
}
