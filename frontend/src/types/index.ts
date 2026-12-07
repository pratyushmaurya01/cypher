export interface User {
  id: number
  email: string
  is_active: boolean
  created_at: string
}

export interface TokenResponse {
  access_token: string
  token_type: string
}

export interface HealthResponse {
  status: 'ok' | 'degraded'
  neo4j: 'connected' | 'unreachable'
  version: string
}

export interface Repository {
  repository_id: string
  name: string
  status: string
  current_version: number
  storage_path: string | null
  created_at: string
  updated_at: string
}

export interface AnalysisSummary {
  total_entities: number
  entities_by_kind: Record<string, number>
  total_relationships: number
  relationships_by_type: Record<string, number>
  unresolved_calls: number
  external_calls: number
  validation_errors: number
}

export interface IngestionSummary {
  nodes_total: number
  nodes_by_label: Record<string, number>
  relationships_total: number
  relationships_by_type: Record<string, number>
}

export interface AnalysisResponse {
  repository_id: string
  name: string
  analysis: AnalysisSummary
  ingestion: IngestionSummary
  message: string
}

export interface RepositoryFile {
  path: string
  module_name: string
  size_bytes: number
  total_lines: number
}

export interface RepositoryFilesResponse {
  repository_id: string
  files: RepositoryFile[]
  total: number
}

export interface SnapshotItem {
  version: number
  created_at: string | null
  file_count: number
  is_current: boolean
}

export interface SnapshotListResponse {
  repository_id: string
  current_version: number
  snapshots: SnapshotItem[]
}

export interface RepositoryOverview {
  repository_id: string
  total_modules: number
  total_classes: number
  total_functions: number
  total_external_dependencies: number
  total_calls: number
  total_routes: number
  total_imports: number
  total_inheritance: number
  total_instantiations: number
  total_nodes: number
  total_relationships: number
  total_files: number
}

export interface RouteItem {
  source: string
  route: string | null
  http_methods: string[]
  url_name: string | null
  handler: string
  file: string | null
}

export interface DeadCodeCandidate {
  unused_function: string
  file: string | null
  line: number | null
  note: string
}

export type EntityKind = 'Module' | 'Class' | 'Function' | 'ExternalDependency'

export interface EntityItem {
  id: string
  repository_id: string | null
  name: string
  qualified_name: string
  kind: string
  file_path: string | null
  line: number | null
  end_line: number | null
}

export interface RelationshipRow {
  type?: string
  source?: string
  target?: string
  [key: string]: unknown
}

export interface EntityDetail {
  entity: EntityItem
  incoming_relationships: RelationshipRow[]
  outgoing_relationships: RelationshipRow[]
}

export interface GraphNode {
  id: string
  name: string
  qualified_name: string
  kind: string
  file_path: string | null
  line: number | null
  end_line: number | null
  is_external: boolean
  is_method: boolean
  docstring: string
}

export interface GraphEdge {
  id: string
  source: string
  target: string
  type: string
  properties: Record<string, unknown>
}

export interface GraphVisualization {
  repository_id: string
  nodes: GraphNode[]
  edges: GraphEdge[]
  truncated: boolean
  node_limit: number
  edge_limit: number
}

export interface CircularDependencies {
  repository_id: string
  cycles: string[][]
  truncated: boolean
}

export interface FileDependencies {
  repository_id: string
  file_path: string
  imported_files: string[]
  imported_by_files: string[]
}

export interface ModuleDependencies {
  module_name: string
  imports: Record<string, unknown>[]
  imported_by: Record<string, unknown>[]
}

export interface FunctionDependency {
  target: string
  kind: string | null
  file: string | null
  depth: number
}

export interface FunctionCaller {
  caller: string
  file: string | null
  depth: number
}

export interface ClassHierarchy {
  class_name: string
  superclasses: string[]
  subclasses: string[]
}

export interface ReportTotals {
  files_total: number
  files_analyzed: number
  files_parsed: number
  parsing_failures: number
  modules: number
  classes: number
  functions: number
  imports: number
  calls: number
  inheritance: number
  instantiations: number
  api_routes: number
  external_dependencies: number
  graph_nodes: number
  graph_relationships: number
  circular_dependencies: number
  dead_code_candidates: number
}

export interface ReportIssue {
  id: string
  severity: 'high' | 'medium' | 'low' | 'info' | string
  category: string
  title: string
  description: string
  count: number
}

export interface ParsingFailureItem {
  file_path: string
  line: number | null
  message: string
}

export interface ReportDeadCodeItem {
  qualified_name: string
  file_path: string | null
  line: number | null
  confidence: string
}

export interface ReportRouteItem {
  route: string | null
  methods: string[]
  handler: string
  file: string | null
  url_name: string | null
}

export interface AnalysisReport {
  repository_id: string
  name: string
  status: string
  snapshot_version: number
  generated_at: string
  last_analyzed_at: string | null
  totals: ReportTotals
  issues: ReportIssue[]
  parsing_failures: ParsingFailureItem[]
  circular_dependencies: string[][]
  dead_code: ReportDeadCodeItem[]
  routes: ReportRouteItem[]
  notes: string[]
}

export interface SourceCitation {
  file_path: string
  symbol_name: string
  symbol_type: string
  start_line: number
  end_line: number
  snippet: string
  score: number
  source: string
}

export interface RetrievalDiagnostics {
  graph_entities_found: number
  vector_chunks_found: number
  fused_evidence_count: number
  graph_latency_ms: number
  vector_latency_ms: number
  total_latency_ms: number
}

export interface ChatResponse {
  repository_id: string
  question: string
  intent: string
  answer: string
  sources: SourceCitation[]
  retrieval_diagnostics: RetrievalDiagnostics
}

export interface FileContent {
  repository_id: string
  file_path: string
  content: string
  total_lines: number
  size_bytes: number
  encoding: string
}

export interface CodeRange {
  repository_id: string
  file_path: string
  start_line: number
  end_line: number
  total_lines: number
  content: string
  lines: string[]
}

export interface SymbolSource {
  repository_id: string
  qualified_name: string
  name: string
  kind: string
  file_path: string
  start_line: number
  end_line: number
  total_file_lines: number
  source_code: string
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  question?: string
  sources?: SourceCitation[]
  diagnostics?: RetrievalDiagnostics
  intent?: string
  createdAt: string
  error?: boolean
}

export type ApiMethod = 'get' | 'post' | 'put' | 'patch' | 'delete'

export interface OpenApiParameter {
  name: string
  in: 'query' | 'path' | 'header' | 'cookie'
  required?: boolean
  description?: string
  schema?: Record<string, unknown>
}

export interface OpenApiOperation {
  operationId?: string
  summary?: string
  description?: string
  tags?: string[]
  parameters?: OpenApiParameter[]
  requestBody?: Record<string, unknown>
  responses?: Record<string, unknown>
}

export interface OpenApiSpec {
  openapi: string
  info: { title: string; version: string; description?: string }
  paths: Record<string, Partial<Record<ApiMethod, OpenApiOperation>>>
}
