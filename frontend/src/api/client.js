import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

let csrfTokenCache = null;
let unauthorizedHandler = null;

function readCookie(name) {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export function setCsrfTokenCache(token) {
  csrfTokenCache = token || null;
}

export function registerUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  xsrfCookieName: 'XSRF-TOKEN',
  xsrfHeaderName: 'X-XSRF-TOKEN',
  withXSRFToken: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

const STATE_CHANGING_METHODS = new Set(['post', 'put', 'patch', 'delete']);

apiClient.interceptors.request.use((config) => {
  const method = (config.method || 'get').toLowerCase();
  if (STATE_CHANGING_METHODS.has(method) && config.url !== '/auth/login') {
    const cookieToken = readCookie('XSRF-TOKEN');
    const token = cookieToken || csrfTokenCache;
    if (token && !config.headers['X-XSRF-TOKEN']) {
      config.headers['X-XSRF-TOKEN'] = token;
    }
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const reqUrl = error?.config?.url || '';
    if (
      status === 401 &&
      unauthorizedHandler &&
      !reqUrl.includes('/auth/login') &&
      !reqUrl.includes('/auth/me')
    ) {
      unauthorizedHandler();
    }
    return Promise.reject(error);
  }
);

export function getApiErrorMessage(error, fallback = 'An unexpected error occurred') {
  if (!error) return fallback;
  const apiError = error?.response?.data?.error;
  if (apiError?.message) {
    if (apiError.details?.remainingUnits !== undefined) {
      return `${apiError.message} (Remaining allowed: ${Number(apiError.details.remainingUnits).toFixed(2)} kWh)`;
    }
    return apiError.message;
  }
  if (error.message === 'Network Error') {
    return 'Unable to reach the SolarGrid server. Ensure the backend is running on port 5000.';
  }
  return error?.message || fallback;
}

export default apiClient;
