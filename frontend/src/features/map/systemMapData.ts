import { useQuery } from '@tanstack/react-query'
import { http } from '@/lib/api'
import { isInsightsNotReady } from '@/lib/insightsApi'
import type { CodeRef } from '@/types/insights'

interface SystemMapData {
  guide: RepositoryGuide
}

export interface GuideFile extends CodeRef {
  role: string
}

export interface GuideComponent {
  id: string
  label: string
  kind: 'client' | 'api' | 'module' | 'store'
  files: GuideFile[]
}

export interface GuideEvidence {
  from: CodeRef
  to: CodeRef | null
  certainty: 'static' | 'inferred'
}

export interface GuideConnection {
  id: string
  source: string
  target: string
  label: string
  evidence: GuideEvidence[]
}

export interface RepositoryGuide {
  version: number
  components: GuideComponent[]
  connections: GuideConnection[]
  github?: { slug: string; commit: string }
  behavior?: RepositoryBehavior
}

export interface BehaviorAction {
  id: string
  label: string
  feature_id: string
  actor_ids: string[]
  method: string | null
  path: string
  route: CodeRef
  view: CodeRef
  ui: CodeRef[]
  templates: CodeRef[]
  services: CodeRef[]
  policies: string[]
  role_evidence: CodeRef[]
  operations: { operation: string; model: string; table: string; expression: string; source: CodeRef; inferred?: boolean }[]
  work: string[]
}

export interface BehaviorTable extends CodeRef {
  id: string
  name: string
  model_class: string
  external?: boolean
  fields: { name: string; type: string; pk: boolean; fk_to: string | null; nullable: boolean }[]
}

export interface BehaviorRelation {
  from_table: string
  to_table: string
  from_field: string
  to_field: string
  cardinality: 'one_to_one' | 'many_to_many' | 'many_to_one'
}

export interface RepositoryBehavior {
  actors: { id: string; label: string; evidence: CodeRef[] }[]
  features: { id: string; label: string; action_ids: string[] }[]
  actions: BehaviorAction[]
  schema: { tables: BehaviorTable[]; relations: BehaviorRelation[] }
  limited: boolean
}

export function useSystemMap(repositoryId: string | null) {
  return useQuery({
    queryKey: ['system-map', repositoryId],
    enabled: Boolean(repositoryId),
    staleTime: 5 * 60_000,
    refetchInterval: (query) => isInsightsNotReady(query.state.error) ? 3000 : false,
    queryFn: async ({ signal }) => {
      const { data } = await http.get<SystemMapData>('/graph/insights/system-map', {
        params: { repository_id: repositoryId }, signal,
      })
      return data
    },
  })
}
