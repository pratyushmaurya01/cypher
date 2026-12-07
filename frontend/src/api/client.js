const API_BASE = '/api/v1';

export function getToken() {
  return localStorage.getItem('cypher_token');
}

export function setToken(token) {
  if (token) {
    localStorage.setItem('cypher_token', token);
  } else {
    localStorage.removeItem('cypher_token');
  }
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    ...(options.headers || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let errMsg = `HTTP ${res.status}`;
    const raw = await res.text();
    try {
      const data = JSON.parse(raw);
      const detail = data.detail || data.message;
      errMsg = typeof detail === 'string' ? detail : detail ? JSON.stringify(detail) : raw || errMsg;
    } catch {
      errMsg = raw || errMsg;
    }
    throw new Error(errMsg);
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return res.json();
  }
  return res.text();
}

export const api = {
  // Health
  health: () => request('/health'),

  // Auth
  register: (email, password) =>
    request('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  login: (email, password) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  me: () => request('/auth/me'),

  // Repositories
  listRepos: () => request('/repository/my-repositories'),
  uploadRepo: (file, name) => {
    const form = new FormData();
    form.append('file', file);
    if (name) form.append('name', name);
    return request('/repository/upload-and-analyze', {
      method: 'POST',
      body: form,
    });
  },
  uploadGithubRepo: (githubUrl) =>
    request('/repository/upload-github', {
      method: 'POST',
      body: JSON.stringify({ github_url: githubUrl }),
    }),
  deleteRepo: (repoId) =>
    request(`/repository/${encodeURIComponent(repoId)}`, {
      method: 'DELETE',
    }),

  // Graph Exploration
  getGraphOverview: (repoId) =>
    request(`/graph/overview?repository_id=${encodeURIComponent(repoId)}`),
  getCircularDeps: (repoId) =>
    request(`/graph/file/dependencies?repository_id=${encodeURIComponent(repoId)}`),
  getDeadCode: (repoId) =>
    request(`/graph/dead-code?repository_id=${encodeURIComponent(repoId)}`),
  getRoutes: (repoId) =>
    request(`/graph/routes?repository_id=${encodeURIComponent(repoId)}`),
  getCallers: (repoId, symbol) =>
    request(`/graph/function/${encodeURIComponent(symbol)}/callers?repository_id=${encodeURIComponent(repoId)}`),
  getCallees: (repoId, symbol) =>
    request(`/graph/function/${encodeURIComponent(symbol)}/dependencies?repository_id=${encodeURIComponent(repoId)}`),

  // Source Code
  listFiles: (repoId) =>
    request(`/graph/entities?repository_id=${encodeURIComponent(repoId)}&limit=500`),
  getFileContent: (repoId, filePath) =>
    request(`/source/${encodeURIComponent(repoId)}/file?path=${encodeURIComponent(filePath)}`),

  // RAG Chat
  chat: (repoId, query, history = []) =>
    request(`/chat/${encodeURIComponent(repoId)}`, {
      method: 'POST',
      body: JSON.stringify({ question: query, history }),
    }),
};
