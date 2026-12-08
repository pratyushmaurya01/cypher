const rawBaseUrl = import.meta.env.VITE_API_BASE_URL || '';
export const API_BASE_URL = rawBaseUrl.replace(/\/+$/, '');

const TOKEN_KEY = 'cypher_access_token';
const ALT_TOKEN_KEY = 'cypher.access_token';
const EMAIL_KEY = 'cypher_user_email';

export function apiUrl(path) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

export function getAuthToken() {
  return localStorage.getItem(ALT_TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || '';
}

export function getAuthEmail() {
  return localStorage.getItem(EMAIL_KEY) || '';
}

export function setAuthSession(token, email) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(ALT_TOKEN_KEY, token);
  if (email) localStorage.setItem(EMAIL_KEY, email);
}

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(ALT_TOKEN_KEY);
  localStorage.removeItem(EMAIL_KEY);
}

export function authFetch(path, options = {}) {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(apiUrl(path), { ...options, headers });
}
