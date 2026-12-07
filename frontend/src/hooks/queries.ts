import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authApi, chatApi, graphApi, repositoryApi, sourceApi, systemApi } from '@/lib/api'
import type { AnalysisResponse, User } from '@/types'

export const queryKeys = {
  repositories: ['repositories'] as const,
  repository: (id: string) => ['repository', id] as const,
  files: (id: string) => ['repository', id, 'files'] as const,
  snapshots: (id: string) => ['repository', id, 'snapshots'] as const,
  report: (id: string) => ['repository', id, 'report'] as const,
  overview: (id: string) => ['graph', id, 'overview'] as const,
  routes: (id: string) => ['graph', id, 'routes'] as const,
  deadCode: (id: string) => ['graph', id, 'dead-code'] as const,
  entities: (id: string, kind?: string, filePath?: string) =>
    ['graph', id, 'entities', kind ?? 'all', filePath ?? 'all'] as const,
  entity: (id: string, entityId: string) => ['graph', id, 'entity', entityId] as const,
  visualization: (id: string, nodeLimit: number) =>
    ['graph', id, 'visualization', nodeLimit] as const,
  circular: (id: string) => ['graph', id, 'circular'] as const,
  fileDependencies: (id: string, filePath: string) =>
    ['graph', id, 'file-dependencies', filePath] as const,
  fileContent: (id: string, path: string) => ['source', id, path] as const,
  symbol: (id: string, name: string) => ['source', id, 'symbol', name] as const,
  health: ['health'] as const,
  openapi: ['openapi'] as const,
}

export function useRepositories() {
  return useQuery({
    queryKey: queryKeys.repositories,
    queryFn: repositoryApi.list,
    staleTime: 15_000,
  })
}

export function useRepository(repositoryId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.repository(repositoryId ?? ''),
    queryFn: () => repositoryApi.get(repositoryId as string),
    enabled: Boolean(repositoryId),
  })
}

export function useRepositoryFiles(repositoryId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.files(repositoryId ?? ''),
    queryFn: () => repositoryApi.files(repositoryId as string),
    enabled: Boolean(repositoryId),
    staleTime: 60_000,
  })
}

export function useSnapshots(repositoryId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.snapshots(repositoryId ?? ''),
    queryFn: () => repositoryApi.snapshots(repositoryId as string),
    enabled: Boolean(repositoryId),
  })
}

export function useReport(repositoryId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.report(repositoryId ?? ''),
    queryFn: () => repositoryApi.report(repositoryId as string),
    enabled: Boolean(repositoryId),
    staleTime: 30_000,
  })
}

export function useOverview(repositoryId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.overview(repositoryId ?? ''),
    queryFn: () => graphApi.overview(repositoryId as string),
    enabled: Boolean(repositoryId),
    staleTime: 30_000,
  })
}

export function useRoutes(repositoryId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.routes(repositoryId ?? ''),
    queryFn: () => graphApi.routes(repositoryId as string),
    enabled: Boolean(repositoryId),
  })
}

export function useDeadCode(repositoryId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.deadCode(repositoryId ?? ''),
    queryFn: () => graphApi.deadCode(repositoryId as string),
    enabled: Boolean(repositoryId),
  })
}

export function useEntities(
  repositoryId: string | null | undefined,
  params: { kind?: string; file_path?: string; limit?: number } = {},
) {
  return useQuery({
    queryKey: queryKeys.entities(repositoryId ?? '', params.kind, params.file_path),
    queryFn: () =>
      graphApi.entities(repositoryId as string, {
        kind: params.kind,
        file_path: params.file_path,
        limit: params.limit ?? 500,
      }),
    enabled: Boolean(repositoryId),
    staleTime: 60_000,
  })
}

export function useEntityDetail(
  repositoryId: string | null | undefined,
  entityId: string | null | undefined,
) {
  return useQuery({
    queryKey: queryKeys.entity(repositoryId ?? '', entityId ?? ''),
    queryFn: () => graphApi.entity(repositoryId as string, entityId as string),
    enabled: Boolean(repositoryId && entityId),
  })
}

export function useVisualization(
  repositoryId: string | null | undefined,
  nodeLimit = 300,
) {
  return useQuery({
    queryKey: queryKeys.visualization(repositoryId ?? '', nodeLimit),
    queryFn: () =>
      graphApi.visualization(repositoryId as string, {
        node_limit: nodeLimit,
        edge_limit: nodeLimit * 4,
      }),
    enabled: Boolean(repositoryId),
    staleTime: 60_000,
  })
}

export function useCircularDependencies(repositoryId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.circular(repositoryId ?? ''),
    queryFn: () => graphApi.circularDependencies(repositoryId as string),
    enabled: Boolean(repositoryId),
    staleTime: 60_000,
  })
}

export function useModuleDependencies(
  repositoryId: string | null | undefined,
  moduleName: string | null | undefined,
) {
  return useQuery({
    queryKey: ['graph', repositoryId ?? '', 'module-dependencies', moduleName ?? ''],
    queryFn: () => graphApi.moduleDependencies(repositoryId as string, moduleName as string),
    enabled: Boolean(repositoryId && moduleName),
  })
}

export function useFunctionDependencies(
  repositoryId: string | null | undefined,
  qualifiedName: string | null | undefined,
) {
  return useQuery({
    queryKey: ['graph', repositoryId ?? '', 'function-dependencies', qualifiedName ?? ''],
    queryFn: () => graphApi.functionDependencies(repositoryId as string, qualifiedName as string),
    enabled: Boolean(repositoryId && qualifiedName),
  })
}

export function useFunctionCallers(
  repositoryId: string | null | undefined,
  qualifiedName: string | null | undefined,
) {
  return useQuery({
    queryKey: ['graph', repositoryId ?? '', 'function-callers', qualifiedName ?? ''],
    queryFn: () => graphApi.functionCallers(repositoryId as string, qualifiedName as string),
    enabled: Boolean(repositoryId && qualifiedName),
  })
}

export function useFileDependencies(
  repositoryId: string | null | undefined,
  filePath: string | null | undefined,
) {
  return useQuery({
    queryKey: queryKeys.fileDependencies(repositoryId ?? '', filePath ?? ''),
    queryFn: () => graphApi.fileDependencies(repositoryId as string, filePath as string),
    enabled: Boolean(repositoryId && filePath),
  })
}

export function useFileContent(
  repositoryId: string | null | undefined,
  path: string | null | undefined,
) {
  return useQuery({
    queryKey: queryKeys.fileContent(repositoryId ?? '', path ?? ''),
    queryFn: () => sourceApi.file(repositoryId as string, path as string),
    enabled: Boolean(repositoryId && path),
    staleTime: 120_000,
    retry: 1,
  })
}

export function useSymbolSource(
  repositoryId: string | null | undefined,
  name: string | null | undefined,
) {
  return useQuery({
    queryKey: queryKeys.symbol(repositoryId ?? '', name ?? ''),
    queryFn: () => sourceApi.symbol(repositoryId as string, name as string),
    enabled: Boolean(repositoryId && name),
    retry: false,
  })
}

export function useHealth() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: systemApi.health,
    staleTime: 30_000,
    retry: 1,
  })
}

export function useOpenApi() {
  return useQuery({
    queryKey: queryKeys.openapi,
    queryFn: systemApi.openapi,
    staleTime: Infinity,
    retry: 1,
  })
}

function invalidateRepositoryData(queryClient: ReturnType<typeof useQueryClient>, id: string) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.repositories })
  void queryClient.invalidateQueries({ queryKey: ['repository', id] })
  void queryClient.invalidateQueries({ queryKey: ['graph', id] })
}

export function useUploadRepository() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      file,
      name,
      onProgress,
    }: {
      file: File
      name?: string
      onProgress?: (percent: number) => void
    }) => repositoryApi.upload(file, name, onProgress),
    onSuccess: (data: AnalysisResponse) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.repositories })
      void queryClient.invalidateQueries({ queryKey: ['graph', data.repository_id] })
    },
  })
}

export function useGithubImport() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (url: string) => repositoryApi.importGithub(url),
    onSuccess: (data: AnalysisResponse) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.repositories })
      void queryClient.invalidateQueries({ queryKey: ['graph', data.repository_id] })
    },
  })
}

export function useDeleteRepository() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => repositoryApi.remove(id),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: ['repository', id] })
      queryClient.removeQueries({ queryKey: ['graph', id] })
      void queryClient.invalidateQueries({ queryKey: queryKeys.repositories })
    },
  })
}

export function useReanalyzeRepository() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => repositoryApi.reanalyze(id),
    onSuccess: (_data, id) => invalidateRepositoryData(queryClient, id),
  })
}

export function useAskRepository() {
  return useMutation({
    mutationFn: ({ repositoryId, question }: { repositoryId: string; question: string }) =>
      chatApi.ask(repositoryId, question),
  })
}

export function useUpdateProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (email: string) => authApi.updateProfile(email),
    onSuccess: (user: User) => {
      queryClient.setQueryData(['me'], user)
    },
  })
}

export function useChangePassword() {
  return useMutation({
    mutationFn: ({
      currentPassword,
      newPassword,
    }: {
      currentPassword: string
      newPassword: string
    }) => authApi.changePassword(currentPassword, newPassword),
  })
}
