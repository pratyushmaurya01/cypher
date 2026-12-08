import { useCallback, useEffect, useMemo, useState } from 'react'
import dagre from 'dagre'
import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  type Edge,
  type Node,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { RotateCcw } from 'lucide-react'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { useDataModel } from '@/hooks/insightsQueries'
import type { DataModelResponse } from '@/types/insights'
import { InsightsTabs } from '@/features/insights/InsightsTabs'
import { InsightsGate } from '@/features/insights/InsightsGate'
import { MonacoDrawer } from '@/features/insights/MonacoDrawer'
import { TableNode, type TableNodeData } from '@/features/data-model/TableNode'
import { DatabaseEvidence } from '@/features/data-model/DatabaseEvidence'
import { TableDetail } from '@/features/data-model/TableDetail'

const nodeTypes = { table: TableNode }

function computeDagreLayout(data: DataModelResponse, savedPositions: Record<string, { x: number; y: number }>): Node[] {
  const g = new dagre.graphlib.Graph()
  g.setDefaultEdgeLabel(() => ({}))
  g.setGraph({ rankdir: 'TB', nodesep: 60, ranksep: 80 })

  for (const t of data.tables) {
    g.setNode(t.id, { width: 210, height: 48 + t.fields.length * 26 })
  }
  for (const r of data.relations) {
    g.setEdge(r.from_table, r.to_table)
  }
  dagre.layout(g)

  return data.tables.map((t) => {
    const pos = savedPositions[t.id] ?? g.node(t.id)
    return {
      id: t.id,
      type: 'table',
      position: { x: pos.x, y: pos.y },
      data: { table: t } satisfies TableNodeData,
    }
  })
}

function DataModelCanvas({
  data,
  repositoryId,
  selectedTableId,
  onSelectTable,
}: {
  data: DataModelResponse
  repositoryId: string
  selectedTableId: string | null
  onSelectTable: (id: string) => void
}) {
  const storageKey = `cypher.er_positions.${repositoryId}`
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([])

  const edges: Edge[] = useMemo(
    () =>
      data.relations.map((r, i) => ({
        id: `rel:${i}`,
        source: r.from_table,
        target: r.to_table,
        type: 'smoothstep',
        markerEnd: { type: MarkerType.ArrowClosed, color: '#7c5cff' },
        style: { stroke: '#7c5cff', strokeWidth: 1.5 },
      })),
    [data.relations],
  )

  const applyLayout = useCallback(
    (useSaved: boolean) => {
      let saved: Record<string, { x: number; y: number }> = {}
      if (useSaved) {
        try {
          saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
        } catch {
          saved = {}
        }
      } else {
        try {
          localStorage.removeItem(storageKey)
        } catch {
          /* ignore */
        }
      }
      setNodes(computeDagreLayout(data, saved))
    },
    [data, setNodes, storageKey],
  )

  useEffect(() => {
    applyLayout(true)
  }, [applyLayout])

  const handleNodeDragStop = useCallback(
    (_: React.MouseEvent, node: Node) => {
      try {
        const prev = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
        prev[node.id] = node.position
        localStorage.setItem(storageKey, JSON.stringify(prev))
      } catch {
        /* ignore */
      }
    },
    [storageKey],
  )

  return (
    <div className="relative flex-1 min-w-0 bg-[var(--bg)]">
      <button
        type="button"
        onClick={() => applyLayout(false)}
        className="absolute right-4 top-4 z-10 inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs text-[var(--text-2)] hover:text-[var(--text)]"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        <span>Reset layout</span>
      </button>

      <ReactFlow
        nodes={nodes.map((n) => ({ ...n, selected: n.id === selectedTableId }))}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onNodeDragStop={handleNodeDragStop}
        onNodeClick={(_, n) => onSelectTable(n.id)}
        fitView
        proOptions={{ hideAttribution: true }}
      >
        <Background color="rgba(255,255,255,0.04)" gap={20} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  )
}

export function DataModelPage() {
  const { selectedRepositoryId } = useWorkspace()
  const { data, isLoading, error, refetch } = useDataModel(selectedRepositoryId)
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null)
  const [monacoFile, setMonacoFile] = useState<{ path: string; line?: number } | null>(null)

  const activeTable = useMemo(() => {
    if (!data) return null
    return data.tables.find((t) => t.id === selectedTableId) ?? data.tables[0] ?? null
  }, [data, selectedTableId])

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col overflow-hidden">
      <InsightsTabs />

      <InsightsGate
        repositoryId={selectedRepositoryId}
        isLoading={isLoading}
        error={error}
        onRetry={() => refetch()}
      >
        {data && selectedRepositoryId && (
          <div className="flex flex-1 min-h-0 overflow-hidden">
            <DatabaseEvidence
              database={data.database}
              onOpenSource={(path, line) => setMonacoFile({ path, line })}
            />
            <ReactFlowProvider>
              <DataModelCanvas
                data={data}
                repositoryId={selectedRepositoryId}
                selectedTableId={activeTable?.id ?? null}
                onSelectTable={setSelectedTableId}
              />
            </ReactFlowProvider>
            <TableDetail
              table={activeTable}
              onOpenSource={(path, line) => setMonacoFile({ path, line })}
              onSelectTable={setSelectedTableId}
            />
          </div>
        )}
      </InsightsGate>

      <MonacoDrawer
        repositoryId={selectedRepositoryId}
        filePath={monacoFile?.path ?? null}
        startLine={monacoFile?.line}
        onClose={() => setMonacoFile(null)}
      />
    </div>
  )
}
