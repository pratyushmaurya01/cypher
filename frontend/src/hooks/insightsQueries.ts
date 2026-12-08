import { useQuery } from '@tanstack/react-query'
import { insightsApi, isInsightsNotReady } from '@/lib/insightsApi'
import type { ArchitectureLevel } from '@/types/insights'

const STALE_TIME = 5 * 60 * 1000

export function useInsightsStatus(repositoryId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['insights', 'status', repositoryId],
    queryFn: () => insightsApi.getStatus(repositoryId!),
    enabled: Boolean(repositoryId) && enabled,
    refetchInterval: (query) => {
      const stage = query.state.data?.stage
      return stage === 'pending' || stage === 'running' ? 3000 : false
    },
  })
}

export function useArchitecture(
  repositoryId: string | null,
  params: { level?: ArchitectureLevel; includeHidden?: boolean } = {},
) {
  return useQuery({
    queryKey: ['insights', 'architecture', repositoryId, params.level ?? 'files', params.includeHidden ?? false],
    queryFn: () => insightsApi.getArchitecture(repositoryId!, params),
    enabled: Boolean(repositoryId),
    staleTime: STALE_TIME,
    retry: (count, err) => (isInsightsNotReady(err) ? false : count < 2),
  })
}

export function useNodeDetail(repositoryId: string | null, nodeId: string | null) {
  return useQuery({
    queryKey: ['insights', 'node', repositoryId, nodeId],
    queryFn: () => insightsApi.getNodeDetail(repositoryId!, nodeId!),
    enabled: Boolean(repositoryId) && Boolean(nodeId),
    staleTime: STALE_TIME,
  })
}

export function useFlowRoutes(repositoryId: string | null) {
  return useQuery({
    queryKey: ['insights', 'flow-routes', repositoryId],
    queryFn: () => insightsApi.getFlowRoutes(repositoryId!),
    enabled: Boolean(repositoryId),
    staleTime: STALE_TIME,
    retry: (count, err) => (isInsightsNotReady(err) ? false : count < 2),
  })
}

export function useFlowDetail(repositoryId: string | null, routeId: string | null) {
  return useQuery({
    queryKey: ['insights', 'flow-detail', repositoryId, routeId],
    queryFn: () => insightsApi.getFlowDetail(repositoryId!, routeId!),
    enabled: Boolean(repositoryId) && Boolean(routeId),
    staleTime: STALE_TIME,
  })
}

export function useDataModel(repositoryId: string | null) {
  return useQuery({
    queryKey: ['insights', 'data-model', repositoryId],
    queryFn: () => insightsApi.getDataModel(repositoryId!),
    enabled: Boolean(repositoryId),
    staleTime: STALE_TIME,
    retry: (count, err) => (isInsightsNotReady(err) ? false : count < 2),
  })
}

export function useAccessMatrix(repositoryId: string | null) {
  return useQuery({
    queryKey: ['insights', 'access', repositoryId],
    queryFn: () => insightsApi.getAccess(repositoryId!),
    enabled: Boolean(repositoryId),
    staleTime: STALE_TIME,
    retry: (count, err) => (isInsightsNotReady(err) ? false : count < 2),
  })
}

export function useInsightsOverview(repositoryId: string | null) {
  return useQuery({
    queryKey: ['insights', 'overview', repositoryId],
    queryFn: () => insightsApi.getOverview(repositoryId!),
    enabled: Boolean(repositoryId),
    staleTime: STALE_TIME,
  })
}

export function useTour(repositoryId: string | null) {
  return useQuery({
    queryKey: ['insights', 'tour', repositoryId],
    queryFn: () => insightsApi.getTour(repositoryId!),
    enabled: Boolean(repositoryId),
    staleTime: STALE_TIME,
    retry: (count, err) => (isInsightsNotReady(err) ? false : count < 2),
  })
}

export function useSimplification(repositoryId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['insights', 'simplification', repositoryId],
    queryFn: () => insightsApi.getSimplification(repositoryId!),
    enabled: Boolean(repositoryId) && enabled,
    staleTime: STALE_TIME,
  })
}
