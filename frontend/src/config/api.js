const rawBaseUrl = import.meta.env.DEV
  ? ''
  : (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
export const API_BASE_URL = rawBaseUrl.replace(/\/api\/v1$/, '');

export const TOKEN_KEY = 'cypher.access_token';
const LEGACY_TOKEN_KEYS = ['cypher_access_token', 'cypher_token'];
const EMAIL_KEY = 'cypher_user_email';

export function apiUrl(path) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function getAuthEmail() {
  return localStorage.getItem(EMAIL_KEY) || '';
}

export function setAuthToken(token) {
  try {
    for (const key of LEGACY_TOKEN_KEYS) localStorage.removeItem(key);
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(EMAIL_KEY);
  } catch {
    // Storage can be disabled by the browser.
  }
}

export function setAuthSession(token, email) {
  setAuthToken(token);
  if (email) localStorage.setItem(EMAIL_KEY, email);
  window.dispatchEvent(new Event('cypher:auth-session'));
}

export function clearAuthSession() {
  setAuthSession(null);
}

export function expireAuthToken(token) {
  if (!token || token !== getAuthToken()) return;
  setAuthToken(null);
  window.dispatchEvent(new Event('cypher:auth-session'));
}

export async function authFetch(path, options = {}) {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const response = await fetch(apiUrl(path), { ...options, headers });
  if (response.status === 401 && headers.get('Authorization') === `Bearer ${token}`) {
    expireAuthToken(token);
  }
  return response;
}
