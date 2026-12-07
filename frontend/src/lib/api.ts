import axios, { AxiosError } from 'axios'
import type {
  AnalysisReport,
  AnalysisResponse,
  ChatResponse,
  CircularDependencies,
  ClassHierarchy,
  CodeRange,
  EntityDetail,
  EntityItem,
  FileContent,
  FileDependencies,
  FunctionCaller,
  FunctionDependency,
  GraphVisualization,
  HealthResponse,
  ModuleDependencies,
  OpenApiSpec,
  Repository,
  RepositoryFilesResponse,
  RepositoryOverview,
  RouteItem,
  DeadCodeCandidate,
  SnapshotListResponse,
  SymbolSource,
  TokenResponse,
  User,
} from '@/types'

export const TOKEN_KEY = 'cypher.access_token'
const RAW_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api/v1'
export const API_BASE_URL = RAW_BASE.replace(/\/$/, '')

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* storage unavailable */
  }
}

export const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60_000,
  headers: { Accept: 'application/json' },
})

http.interceptors.request.use((config) => {
  const token = getToken()
  if (token) {
    config.headers = config.headers ?? {}
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

http.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401 && getToken()) {
      setToken(null)
      window.dispatchEvent(new CustomEvent('cypher:unauthorized'))
    }
    return Promise.reject(error)
  },
)

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as unknown
    if (data && typeof data === 'object') {
      const detail = (data as { detail?: unknown }).detail
      if (typeof detail === 'string' && detail.trim()) return detail
      if (Array.isArray(detail)) {
        const parts = detail
          .map((item) => {
            if (item && typeof item === 'object') {
              const msg = (item as { msg?: unknown }).msg
              const loc = (item as { loc?: unknown }).loc
              if (typeof msg === 'string') {
                return Array.isArray(loc)
                  ? `${loc.filter((l) => l !== 'body').join('.')}: ${msg}`
                  : msg
              }
            }
            return null
          })
          .filter(Boolean)
        if (parts.length) return parts.join('\n')
      }
      const message = (data as { message?: unknown }).message
      if (typeof message === 'string' && message.trim()) return message
    }
    if (error.code === 'ECONNABORTED') return 'The request timed out. Please try again.'
    if (!error.response) {
      return 'Cannot reach the CYPHER API. Check that the backend is running and VITE_API_BASE_URL is correct.'
    }
    if (error.response.status === 401) return 'Your session has expired. Please sign in again.'
    if (error.response.status === 403) return 'You do not have access to this resource.'
    if (error.response.status === 404) return 'The requested resource was not found.'
    if (error.response.status >= 500) {
      return error.response.status === 503
        ? 'This service is currently unavailable. Check the server configuration.'
        : 'The server encountered an error. Please try again.'
    }
    return error.message || 'Something went wrong.'
  }
  if (error instanceof Error) return error.message
  return 'Something went wrong.'
}

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

export const authApi = {
  signup: (email: string, password: string) =>
    http.post<User>('/auth/signup', { email, password }).then((r) => r.data),
  login: (email: string, password: string) =>
    http.post<TokenResponse>('/auth/login', { email, password }).then((r) => r.data),
  me: () => http.get<User>('/auth/me').then((r) => r.data),
  updateProfile: (email: string) =>
    http.patch<User>('/auth/me', { email }).then((r) => r.data),
  changePassword: (currentPassword: string, newPassword: string) =>
    http
      .post<{ message: string }>('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      })
      .then((r) => r.data),
}

/* ------------------------------------------------------------------ */
/* Repositories                                                        */
/* ------------------------------------------------------------------ */

export const repositoryApi = {
  list: () =>
    http.get<Repository[]>('/repository/my-repositories').then((r) => r.data),
  get: (repositoryId: string) =>
    http.get<Repository>(`/repository/${repositoryId}`).then((r) => r.data),
  upload: (
    file: File,
    name?: string,
    onProgress?: (percent: number) => void,
  ) => {
    const form = new FormData()
    form.append('file', file)
    if (name?.trim()) form.append('name', name.trim())
    return http
      .post<AnalysisResponse>('/repository/upload-and-analyze', form, {
        timeout: 900_000,
        onUploadProgress: (event) => {
          if (!onProgress) return
          const total = event.total ?? 0
          if (total > 0) onProgress(Math.round((event.loaded / total) * 100))
        },
      })
      .then((r) => r.data)
  },
  importGithub: (githubUrl: string) =>
    http
      .post<AnalysisResponse>(
        '/repository/upload-github',
        { github_url: githubUrl },
        { timeout: 900_000 },
      )
      .then((r) => r.data),
  remove: (repositoryId: string) =>
    http
      .delete<{ status: string; repository_id: string; message: string }>(
        `/repository/${repositoryId}`,
      )
      .then((r) => r.data),
  reanalyze: (repositoryId: string) =>
    http
      .post<AnalysisResponse>(`/repository/${repositoryId}/reanalyze`, null, {
        timeout: 900_000,
      })
      .then((r) => r.data),
  files: (repositoryId: string) =>
    http
      .get<RepositoryFilesResponse>(`/repository/${repositoryId}/files`)
      .then((r) => r.data),
  snapshots: (repositoryId: string) =>
    http
      .get<SnapshotListResponse>(`/repository/${repositoryId}/snapshots`)
      .then((r) => r.data),
  report: (repositoryId: string) =>
    http
      .get<AnalysisReport>(`/repository/${repositoryId}/report`, {
        timeout: 120_000,
      })
      .then((r) => r.data),
}

/* ------------------------------------------------------------------ */
/* Graph                                                               */
/* ------------------------------------------------------------------ */

export const graphApi = {
  overview: (repositoryId: string) =>
    http
      .get<RepositoryOverview>('/graph/overview', {
        params: { repository_id: repositoryId },
      })
      .then((r) => r.data),
  routes: (repositoryId: string) =>
    http
      .get<RouteItem[]>('/graph/routes', { params: { repository_id: repositoryId } })
      .then((r) => r.data),
  deadCode: (repositoryId: string) =>
    http
      .get<DeadCodeCandidate[]>('/graph/dead-code', {
        params: { repository_id: repositoryId },
      })
      .then((r) => r.data),
  entities: (
    repositoryId: string,
    params: { kind?: string; file_path?: string; skip?: number; limit?: number } = {},
  ) =>
    http
      .get<EntityItem[]>('/graph/entities', {
        params: { repository_id: repositoryId, ...params },
      })
      .then((r) => r.data),
  entity: (repositoryId: string, entityId: string) =>
    http
      .get<EntityDetail>(`/graph/entity/${encodeURIComponent(entityId)}`, {
        params: { repository_id: repositoryId },
      })
      .then((r) => r.data),
  visualization: (
    repositoryId: string,
    params: { node_limit?: number; edge_limit?: number } = {},
  ) =>
    http
      .get<GraphVisualization>('/graph/visualization', {
        params: { repository_id: repositoryId, ...params },
      })
      .then((r) => r.data),
  circularDependencies: (repositoryId: string) =>
    http
      .get<CircularDependencies>('/graph/circular-dependencies', {
        params: { repository_id: repositoryId },
      })
      .then((r) => r.data),
  fileDependencies: (repositoryId: string, filePath: string) =>
    http
      .get<FileDependencies>('/graph/file/dependencies', {
        params: { repository_id: repositoryId, file_path: filePath },
      })
      .then((r) => r.data),
  functionDependencies: (repositoryId: string, qualifiedName: string) =>
    http
      .get<FunctionDependency[]>(
        `/graph/function/${encodeURIComponent(qualifiedName)}/dependencies`,
        { params: { repository_id: repositoryId } },
      )
      .then((r) => r.data),
  functionCallers: (repositoryId: string, qualifiedName: string) =>
    http
      .get<FunctionCaller[]>(
        `/graph/function/${encodeURIComponent(qualifiedName)}/callers`,
        { params: { repository_id: repositoryId } },
      )
      .then((r) => r.data),
  moduleDependencies: (repositoryId: string, moduleName: string) =>
    http
      .get<ModuleDependencies>(
        `/graph/module/${encodeURIComponent(moduleName)}/dependencies`,
        { params: { repository_id: repositoryId } },
      )
      .then((r) => r.data),
  classHierarchy: (repositoryId: string, className: string) =>
    http
      .get<ClassHierarchy>(
        `/graph/class/${encodeURIComponent(className)}/hierarchy`,
        { params: { repository_id: repositoryId } },
      )
      .then((r) => r.data),
}

/* ------------------------------------------------------------------ */
/* Source                                                              */
/* ------------------------------------------------------------------ */

export const sourceApi = {
  file: (repositoryId: string, path: string) =>
    http
      .get<FileContent>(`/source/${repositoryId}/file`, { params: { path } })
      .then((r) => r.data),
  range: (repositoryId: string, path: string, startLine: number, endLine?: number) =>
    http
      .get<CodeRange>(`/source/${repositoryId}/range`, {
        params: { path, start_line: startLine, end_line: endLine },
      })
      .then((r) => r.data),
  symbol: (repositoryId: string, name: string) =>
    http
      .get<SymbolSource>(`/source/${repositoryId}/symbol`, { params: { name } })
      .then((r) => r.data),
}

/* ------------------------------------------------------------------ */
/* Chat                                                                */
/* ------------------------------------------------------------------ */

export const chatApi = {
  ask: (repositoryId: string, question: string) =>
    http
      .post<ChatResponse>(
        `/chat/${repositoryId}`,
        { question },
        { timeout: 180_000 },
      )
      .then((r) => r.data),
}

/* ------------------------------------------------------------------ */
/* Health + OpenAPI                                                    */
/* ------------------------------------------------------------------ */

export const systemApi = {
  health: () => http.get<HealthResponse>('/health').then((r) => r.data),
  openapi: async (): Promise<OpenApiSpec> => {
    const base = API_BASE_URL.endsWith('/api/v1')
      ? API_BASE_URL.slice(0, -'/api/v1'.length)
      : API_BASE_URL
    const url = `${base}/openapi.json`
    const res = await axios.get<OpenApiSpec>(url, { timeout: 30_000 })
    return res.data
  },
}
