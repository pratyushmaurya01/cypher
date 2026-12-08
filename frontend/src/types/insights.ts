export type Layer =
  | 'url'
  | 'view'
  | 'service'
  | 'repository'
  | 'model'
  | 'form'
  | 'task'
  | 'config'
  | 'util'
  | 'test'
  | 'database'
  | 'external'

export type Confidence = 'high' | 'medium' | 'low'

export interface Evidence {
  kind: string
  detail: string
  file_path?: string
  line?: number
}

export interface CodeRef {
  qualified_name?: string
  file_path: string
  start_line?: number
  end_line?: number
}

export type InsightsStage = 'pending' | 'running' | 'ready' | 'failed'

export interface InsightsStatus {
  stage: InsightsStage
  stages_done: string[]
  stage_running: string | null
  progress: number
  generated_at?: string | null
  failed_stage?: string | null
}

export interface InsightsNotReadyError {
  code: 'INSIGHTS_NOT_READY'
  stage: string
}

export type ArchitectureLevel = 'layers' | 'files'
export type CardKind = 'file' | 'model' | 'database' | 'external_group' | 'more_group' | 'function' | 'package'
export type EdgeType = 'routes_to' | 'calls' | 'orm' | 'imports' | 'inherits' | 'stored_in'

export interface ArchitectureLayer {
  id: Layer
  label: string
  order: number
}

export interface ArchitectureNode {
  id: string
  kind: CardKind
  label: string
  path?: string
  layer: Layer
  group: string
  row: number
  importance: number
  metrics: Record<string, number>
  badges?: string[]
  summary?: string | null
  expandable: boolean
  on_path_to_db?: boolean
  start_line?: number
  end_line?: number
}

export interface ArchitectureEdge {
  id: string
  source: string
  target: string
  type: EdgeType
  weight: number
}

export interface ArchitectureSummary {
  total_entities: number
  total_relations: number
  visible_nodes: number
  visible_edges: number
  hidden: {
    tests: number
    migrations: number
    init_files: number
    trivial_functions: number
    structural_edges: number
    external_collapsed: number
  }
}

export interface ArchitectureResponse {
  repository_id: string
  level: ArchitectureLevel
  summary: ArchitectureSummary
  layers: ArchitectureLayer[]
  nodes: ArchitectureNode[]
  edges: ArchitectureEdge[]
}

export interface ExpandNodeResponse {
  parent_id: string
  nodes: Array<{
    id: string
    kind: CardKind
    label: string
    path?: string
    start_line?: number
    end_line?: number
    importance: number
    badges?: string[]
  }>
  edges: ArchitectureEdge[]
  hidden_count: number
}

export interface NodeConnection {
  id: string
  label: string
  count: number
  type: EdgeType
}

export interface NodeRouteRef {
  route_id: string
  method: string
  path: string
}

export interface NodeDetailResponse {
  id: string
  kind: CardKind
  label: string
  path?: string
  layer: Layer
  summary: string | null
  generated_by?: 'llm' | 'static'
  generated_at?: string
  stats: Record<string, number>
  connections: {
    called_by?: NodeConnection[]
    calls?: NodeConnection[]
    uses_models?: NodeConnection[]
    [key: string]: NodeConnection[] | undefined
  }
  routes: NodeRouteRef[]
  source?: CodeRef
}

export interface FlowRouteSummary {
  route_id: string
  method: string
  path: string
  app: string
  handler: string
  auth: {
    required: boolean
    mechanism?: string | null
  }
}

export interface FlowRoutesResponse {
  routes: FlowRouteSummary[]
}

export interface FlowStep {
  index: number
  kind: 'client' | 'url' | 'view' | 'form' | 'service' | 'model' | 'database' | string
  title: string
  file_path?: string
  start_line?: number
  end_line?: number
  description: string
  generated_by?: 'llm' | 'static'
}

export interface ShapeField {
  name: string
  type: string
  required?: boolean
}

export interface PayloadShape {
  source: string
  confidence: Confidence
  fields: ShapeField[]
}

export interface DbOperation {
  op: string
  table: string
}

export interface FlowDetailResponse {
  route: {
    route_id: string
    method: string
    path: string
  }
  auth: {
    required: boolean
    mechanism?: string | null
    confidence: Confidence
  }
  steps: FlowStep[]
  request_shape: PayloadShape | null
  response_shape: PayloadShape | null
  db_operations: DbOperation[]
  truncated?: boolean
}

export interface TableField {
  name: string
  type: string
  pk?: boolean
  fk_to?: string
  nullable?: boolean
}

export interface DataModelTable {
  id: string
  name: string
  model_class: string
  node_id: string
  file_path: string
  start_line?: number
  end_line?: number
  fields: TableField[]
  written_by: CodeRef[]
  read_by: CodeRef[]
  referenced_by: string[]
}

export interface TableRelation {
  from_table: string
  from_field: string
  to_table: string
  to_field: string
  cardinality: 'many_to_one' | 'one_to_one' | 'many_to_many'
}

export interface DataModelResponse {
  database: {
    engine: string
    family: string
    orm: string
    confidence: Confidence
    evidence: Evidence[]
    not_found: string[]
    migrations: number
  }
  tables: DataModelTable[]
  relations: TableRelation[]
}

export type AccessAllowed = 'yes' | 'no' | 'unknown'

export interface AccessRole {
  id: string
  label: string
  source: string
  evidence?: Evidence
}

export interface AccessRoute {
  route_id: string
  method: string
  path: string
  allowed: Record<string, AccessAllowed>
  confidence: Confidence
  evidence: Evidence[]
}

export interface AccessResponse {
  roles: AccessRole[]
  mechanisms: Array<{ name: string; count: number }>
  summary: {
    roles: number
    endpoints: number
    decided: number
    unknown: number
  }
  groups: Array<{
    name: string
    routes: AccessRoute[]
  }>
}

export interface OverviewResponse {
  title: string
  one_liner: string
  tech_stack: Array<{ name: string; kind: string }>
  entry_points: Array<{ label: string; file_path: string; line?: number }>
  folders: Array<{ path: string; summary: string }>
  generated_by?: 'llm' | 'static'
  generated_at?: string
}

export interface TourStep {
  order: number
  title: string
  narration: string | null
  view: 'map' | 'flow' | 'data-model' | 'access'
  node_ids: string[]
  file_path?: string
  why: string
}

export interface TourResponse {
  steps: TourStep[]
}

export type SimplificationVerdict = 'keep' | 'collapse' | 'merge' | 'drop'

export interface SimplificationRule {
  rule: string
  verdict: SimplificationVerdict
  count: number
  title: string
  description: string
  affected_node_ids?: string[]
  affected_edge_ids?: string[]
}

export interface SimplificationResponse {
  raw: { nodes: number; edges: number }
  visible: { nodes: number; edges: number }
  entities: SimplificationRule[]
  relations: SimplificationRule[]
  score_formula: string
  threshold: number
}

export interface ChatHighlight {
  node_ids: string[]
  edge_ids: string[]
  view: 'map'
}
