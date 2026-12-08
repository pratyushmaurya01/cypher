import axios from 'axios'
import { http } from '@/lib/api'
import type {
  AccessResponse,
  ArchitectureLevel,
  ArchitectureResponse,
  DataModelResponse,
  ExpandNodeResponse,
  FlowDetailResponse,
  FlowRoutesResponse,
  InsightsNotReadyError,
  InsightsStatus,
  NodeDetailResponse,
  OverviewResponse,
  SimplificationResponse,
  TourResponse,
} from '@/types/insights'

import mockArchitecture from '@/mocks/insights/architecture.json'
import mockFlow from '@/mocks/insights/flow.json'
import mockDataModel from '@/mocks/insights/data-model.json'
import mockAccess from '@/mocks/insights/access.json'
import mockTour from '@/mocks/insights/tour.json'
import mockSimplification from '@/mocks/insights/simplification.json'

const USE_MOCK = import.meta.env.VITE_INSIGHTS_MOCK === 'true'

export function isInsightsNotReady(err: unknown): err is InsightsNotReadyError {
  if (axios.isAxiosError(err) && err.response?.status === 409) {
    const data = err.response.data as { code?: string; stage?: string } | undefined
    return data?.code === 'INSIGHTS_NOT_READY'
  }
  return false
}

export function getNotReadyStage(err: unknown): string {
  if (axios.isAxiosError(err) && err.response?.status === 409) {
    const data = err.response.data as { stage?: string } | undefined
    return data?.stage ?? 'analyzing'
  }
  return 'analyzing'
}

const INSIGHTS_PREFIX = '/graph/insights'

export const insightsApi = {
  async getStatus(repositoryId: string): Promise<InsightsStatus> {
    if (USE_MOCK) {
      return {
        stage: 'ready',
        stages_done: ['classify', 'score', 'orm', 'database', 'access', 'flow', 'summaries', 'tour'],
        stage_running: null,
        progress: 1,
        generated_at: '2026-12-08T09:00:00Z',
        failed_stage: null,
      }
    }
    const { data } = await http.get<InsightsStatus>(`${INSIGHTS_PREFIX}/status`, { params: { repository_id: repositoryId } })
    return data
  },

  async getArchitecture(
    repositoryId: string,
    params: { level?: ArchitectureLevel; includeHidden?: boolean } = {},
  ): Promise<ArchitectureResponse> {
    if (USE_MOCK) {
      const base = mockArchitecture as unknown as ArchitectureResponse
      if (params.level === 'layers') {
        const layerNodes = base.layers.map((l, idx) => ({
          id: `layer:${l.id}`,
          kind: 'file' as const,
          label: l.label,
          layer: l.id,
          group: 'layers',
          row: idx,
          importance: 90,
          metrics: { cards: base.nodes.filter((n) => n.layer === l.id).length },
          badges: [l.label],
          summary: `${l.label} layer`,
          expandable: false,
          on_path_to_db: true,
        }))
        return { ...base, level: 'layers', nodes: layerNodes, edges: [] }
      }
      return base
    }
    const { data } = await http.get<ArchitectureResponse>(`${INSIGHTS_PREFIX}/architecture`, {
      params: {
        repository_id: repositoryId,
        level: params.level ?? 'files',
        include_hidden: params.includeHidden ?? false,
      },
    })
    return data
  },

  async expandNode(repositoryId: string, nodeId: string): Promise<ExpandNodeResponse> {
    if (USE_MOCK) {
      if (nodeId === 'ext:all') {
        return {
          parent_id: nodeId,
          nodes: [
            { id: 'pkg:django', kind: 'package', label: 'django', importance: 80, badges: ['4.2'] },
            { id: 'pkg:psycopg2', kind: 'package', label: 'psycopg2-binary', importance: 70, badges: ['2.9'] },
            { id: 'pkg:celery', kind: 'package', label: 'celery', importance: 65, badges: ['5.3'] },
          ],
          edges: [],
          hidden_count: 3,
        }
      }
      return {
        parent_id: nodeId,
        nodes: [
          {
            id: `${nodeId}:fn:book_appointment`,
            kind: 'function',
            label: 'book_appointment',
            path: 'appointments/views.py',
            start_line: 34,
            end_line: 58,
            importance: 78,
            badges: ['POST /appointments/book/'],
          },
          {
            id: `${nodeId}:fn:appointment_list`,
            kind: 'function',
            label: 'appointment_list',
            path: 'appointments/views.py',
            start_line: 12,
            end_line: 30,
            importance: 65,
            badges: ['GET /appointments/'],
          },
        ],
        edges: [
          {
            id: `x:${nodeId}:1`,
            source: `${nodeId}:fn:book_appointment`,
            target: `${nodeId}:fn:appointment_list`,
            type: 'calls',
            weight: 1,
          },
        ],
        hidden_count: 3,
      }
    }
    const { data } = await http.get<ExpandNodeResponse>(
      `${INSIGHTS_PREFIX}/architecture/expand/${encodeURIComponent(nodeId)}`, { params: { repository_id: repositoryId } }
    )
    return data
  },

  async getNodeDetail(repositoryId: string, nodeId: string): Promise<NodeDetailResponse> {
    if (USE_MOCK) {
      const base = mockArchitecture as unknown as ArchitectureResponse
      const found = base.nodes.find((n) => n.id === nodeId) ?? base.nodes[1]
      return {
        id: found.id,
        kind: found.kind,
        label: found.label,
        path: found.path,
        layer: found.layer,
        summary: found.summary ?? null,
        generated_by: 'llm',
        generated_at: '2026-12-08T09:00:00Z',
        stats: found.metrics,
        connections: {
          called_by: base.edges
            .filter((e) => e.target === found.id)
            .map((e) => ({
              id: e.source,
              label: base.nodes.find((n) => n.id === e.source)?.label ?? e.source,
              count: e.weight,
              type: e.type,
            })),
          calls: base.edges
            .filter((e) => e.source === found.id)
            .map((e) => ({
              id: e.target,
              label: base.nodes.find((n) => n.id === e.target)?.label ?? e.target,
              count: e.weight,
              type: e.type,
            })),
        },
        routes:
          found.layer === 'view' || found.layer === 'url'
            ? [{ route_id: 'rt:POST:/appointments/book/', method: 'POST', path: '/appointments/book/' }]
            : [],
        source: found.path ? { file_path: found.path, start_line: 1, end_line: 120 } : undefined,
      }
    }
    const { data } = await http.get<NodeDetailResponse>(
      `${INSIGHTS_PREFIX}/nodes/${encodeURIComponent(nodeId)}`, { params: { repository_id: repositoryId } }
    )
    return data
  },

  async getFlowRoutes(repositoryId: string): Promise<FlowRoutesResponse> {
    if (USE_MOCK) {
      return { routes: (mockFlow as unknown as { routes: FlowRoutesResponse['routes'] }).routes }
    }
    const { data } = await http.get<FlowRoutesResponse>(`${INSIGHTS_PREFIX}/flow/routes`, { params: { repository_id: repositoryId } })
    return data
  },

  async getFlowDetail(repositoryId: string, routeId: string): Promise<FlowDetailResponse> {
    if (USE_MOCK) {
      const detail = (mockFlow as unknown as { detail: FlowDetailResponse }).detail
      const route = (mockFlow as unknown as { routes: FlowRoutesResponse['routes'] }).routes.find(
        (r) => r.route_id === routeId,
      )
      if (!route) return detail
      return {
        ...detail,
        route: { route_id: route.route_id, method: route.method, path: route.path },
      }
    }
    const { data } = await http.get<FlowDetailResponse>(
      `${INSIGHTS_PREFIX}/flow/${encodeURIComponent(routeId)}`, { params: { repository_id: repositoryId } }
    )
    return data
  },

  async getDataModel(repositoryId: string): Promise<DataModelResponse> {
    if (USE_MOCK) return mockDataModel as unknown as DataModelResponse
    const { data } = await http.get<DataModelResponse>(`${INSIGHTS_PREFIX}/data-model`, { params: { repository_id: repositoryId } })
    return data
  },

  async getAccess(repositoryId: string): Promise<AccessResponse> {
    if (USE_MOCK) return mockAccess as unknown as AccessResponse
    const { data } = await http.get<AccessResponse>(`${INSIGHTS_PREFIX}/access`, { params: { repository_id: repositoryId } })
    return data
  },

  async getOverview(repositoryId: string): Promise<OverviewResponse> {
    if (USE_MOCK) return (mockTour as unknown as { overview: OverviewResponse }).overview
    const { data } = await http.get<OverviewResponse>(`${INSIGHTS_PREFIX}/overview`, { params: { repository_id: repositoryId } })
    return data
  },

  async getTour(repositoryId: string): Promise<TourResponse> {
    if (USE_MOCK) return (mockTour as unknown as { tour: TourResponse }).tour
    const { data } = await http.get<TourResponse>(`${INSIGHTS_PREFIX}/tour`, { params: { repository_id: repositoryId } })
    return data
  },

  async getSimplification(repositoryId: string): Promise<SimplificationResponse> {
    if (USE_MOCK) return mockSimplification as unknown as SimplificationResponse
    const { data } = await http.get<SimplificationResponse>(`${INSIGHTS_PREFIX}/simplification`, { params: { repository_id: repositoryId } })
    return data
  },
}
