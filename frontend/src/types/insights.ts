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
