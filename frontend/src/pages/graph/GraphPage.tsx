import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react'
import {
  ArrowRight,
  Code2,
  Database,
  FileCode2,
  GitBranch,
  Layers,
  MessageSquare,
  Network,
  Route as RouteIcon,
  Table2,
  X,
} from 'lucide-react'
import { Button, EmptyState, ErrorState, NoRepositoryState, PageSkeleton } from '@/components/ui'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { authFetch } from '@/config/api'
import { cn, repoDisplayName } from '@/lib/utils'

interface InsightNode {
  id: string
  label: string
  path: string
  layer: string
  group: string
  row: number
  metrics: { functions?: number; classes?: number; routes?: number; tables?: number }
}

interface InsightEdge {
  id: string
  source: string
  target: string
  type: string
  weight: number
}

interface InsightRoute {
  method: string
  path: string
  handler: string
  file_path: string
  start_line: number
}

interface InsightModel {
  id: string
  name: string
  file_path: string
  start_line: number
}

interface InsightsPayload {
  repository_id: string
  summary: {
    total_entities: number
    total_relations: number
    visible_nodes: number
    visible_edges: number
  }
  layers: Array<{ id: string; label: string; order: number }>
  nodes: InsightNode[]
  edges: InsightEdge[]
  routes: InsightRoute[]
  models: InsightModel[]
}

const LAYER_COLORS: Record<string, string> = {
  url: '#f43f5e',
  view: '#4d9fff',
  service: '#7c5cff',
  model: '#3ddc97',
  database: '#ffb84d',
}

const EDGE_COLORS: Record<string, string> = {
  routes_to: '#f43f5e',
  calls: '#4d9fff',
  orm: '#3ddc97',
  stored_in: '#ffb84d',
  imports: '#7c5cff',
}

function computeConnectedPath(startId: string, edges: InsightEdge[]): Set<string> {
  const visited = new Set<string>([startId])
  // Forward BFS
  const qFwd = [startId]
  while (qFwd.length > 0) {
    const curr = qFwd.shift()!
    for (const e of edges) {
      if (e.source === curr && !visited.has(e.target)) {
        visited.add(e.target)
        qFwd.push(e.target)
      }
    }
  }
  // Backward BFS
  const qBwd = [startId]
  while (qBwd.length > 0) {
    const curr = qBwd.shift()!
    for (const e of edges) {
      if (e.target === curr && !visited.has(e.source)) {
        visited.add(e.source)
        qBwd.push(e.source)
      }
    }
  }
  return visited
}

export function GraphPage() {
  const navigate = useNavigate()
  const { selectedRepository, selectedRepositoryId, requestUpload } = useWorkspace()

  const [activeTab, setActiveTab] = useState<'map' | 'flow' | 'models'>('map')
  const [includeHidden, setIncludeHidden] = useState(false)
  const [data, setData] = useState<InsightsPayload | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [selectedRouteIdx, setSelectedRouteIdx] = useState<number>(0)

  const fetchInsights = useCallback(async () => {
    if (!selectedRepositoryId) return
    setLoading(true)
    setError(null)
    try {
      const res = await authFetch(
        `/api/v1/graph/insights?repository_id=${encodeURIComponent(selectedRepositoryId)}&include_hidden=${includeHidden}`,
      )
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || `Failed to load visualizer (${res.status})`)
      }
      const json: InsightsPayload = await res.json()
      setData(json)
      setSelectedNodeId(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load visualizer')
    } finally {
      setLoading(false)
    }
  }, [selectedRepositoryId, includeHidden])

  useEffect(() => {
    void fetchInsights()
  }, [fetchInsights])

  const pathSet = useMemo(() => {
    if (!selectedNodeId || !data) return null
    return computeConnectedPath(selectedNodeId, data.edges)
  }, [selectedNodeId, data])

  const { rfNodes, rfEdges } = useMemo(() => {
    if (!data) return { rfNodes: [] as Node[], rfEdges: [] as Edge[] }

    const layerOrder = new Map(data.layers.map((l) => [l.id, l.order]))
    const LANE_WIDTH = 240
    const CARD_HEIGHT = 96

    // Group order for consistent horizontal bands
    const groupOrder: string[] = []
    for (const n of data.nodes) {
      if (!groupOrder.includes(n.group)) groupOrder.push(n.group)
    }

    // Track y-offset per (layer, group)
    const nodesOut: Node[] = []

    // Add lane header nodes
    for (const layer of data.layers) {
      nodesOut.push({
        id: `lane-header-${layer.id}`,
        position: { x: layer.order * LANE_WIDTH + 20, y: 0 },
        data: {
          label: (
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: LAYER_COLORS[layer.id] || '#7c5cff' }}
              />
              <span>{layer.label}</span>
            </div>
          ),
        },
        draggable: false,
        selectable: false,
        connectable: false,
        style: {
          background: 'transparent',
          border: 'none',
          color: 'var(--text-2)',
          width: 190,
          pointerEvents: 'none',
        },
      })
    }

    const laneCounts: Record<string, number> = {}
    for (const n of data.nodes) {
      const col = layerOrder.get(n.layer) ?? 2
      const idxInLane = laneCounts[n.layer] ?? 0
      laneCounts[n.layer] = idxInLane + 1

      const isFocused = !pathSet || pathSet.has(n.id)
      const isSelected = selectedNodeId === n.id
      const accent = LAYER_COLORS[n.layer] || '#7c5cff'

      const metaParts: string[] = []
      if (n.metrics.routes) metaParts.push(`${n.metrics.routes} routes`)
      if (n.metrics.functions) metaParts.push(`${n.metrics.functions} fn`)
      if (n.metrics.classes) metaParts.push(`${n.metrics.classes} cls`)
      if (n.metrics.tables) metaParts.push(`${n.metrics.tables} tables`)

      nodesOut.push({
        id: n.id,
        position: { x: col * LANE_WIDTH + 20, y: 52 + idxInLane * CARD_HEIGHT },
        data: {
          label: (
            <div className="text-left">
              <div className="flex items-center justify-between gap-1.5">
                <span className="truncate text-xs font-semibold text-[var(--text)]">
                  {n.label}
                </span>
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: accent }}
                />
              </div>
              <p className="mt-0.5 truncate font-mono text-[10px] text-[var(--text-3)]">
                {n.path}
              </p>
              {metaParts.length > 0 && (
                <p className="mt-1 font-mono text-[10px] text-[var(--text-4)]">
                  {metaParts.join(' · ')}
                </p>
              )}
            </div>
          ),
        },
        draggable: false,
        connectable: false,
        style: {
          width: 200,
          padding: '10px 12px',
          borderRadius: 12,
          background: 'var(--panel)',
          border: isSelected ? `1.5px solid ${accent}` : '1px solid var(--border-strong)',
          opacity: isFocused ? 1 : 0.35,
          transition: 'opacity 150ms ease, border-color 150ms ease',
          cursor: 'pointer',
        },
      })
    }

    const edgesOut: Edge[] = data.edges.map((e) => {
      const onPath = !pathSet || (pathSet.has(e.source) && pathSet.has(e.target))
      const color = EDGE_COLORS[e.type] || '#7c5cff'
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'smoothstep',
        animated: Boolean(pathSet && onPath),
        markerEnd: { type: MarkerType.ArrowClosed, color },
        style: {
          stroke: color,
          strokeWidth: Math.min(1.5 + Math.log2(e.weight + 1), 4),
          opacity: onPath ? 0.9 : 0.15,
        },
      }
    })

    return { rfNodes: nodesOut, rfEdges: edgesOut }
  }, [data, pathSet, selectedNodeId])

  const selectedNode = useMemo(
    () => data?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [data, selectedNodeId],
  )

  if (!selectedRepository) {
    return <NoRepositoryState onUpload={requestUpload} />
  }

  if (loading && !data) return <PageSkeleton />

  if (error) {
    return <ErrorState title="Visualizer unavailable" description={error} onRetry={fetchInsights} />
  }

  const activeRoute = data?.routes[selectedRouteIdx] ?? null

  return (
    <div className="flex flex-col gap-4 h-[calc(100dvh-3.5rem)]">
      {/* Header + 3 Tabs */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--border)] pb-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)] flex items-center gap-2">
            <Network className="h-4 w-4 text-[var(--accent)]" />
            <span>{repoDisplayName(selectedRepository.name)}</span>
          </h1>
          {data && (
            <p className="text-xs font-mono text-[var(--text-3)] mt-0.5">
              {data.summary.visible_nodes} cards · {data.summary.total_entities} entities ·{' '}
              {data.routes.length} routes · {data.models.length} models
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('map')}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors cursor-pointer',
                activeTab === 'map'
                  ? 'bg-[var(--panel-3)] text-[var(--text)] font-medium'
                  : 'text-[var(--text-3)] hover:text-[var(--text)]',
              )}
            >
              <Layers className="h-3.5 w-3.5" />
              Repo Map
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('flow')}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors cursor-pointer',
                activeTab === 'flow'
                  ? 'bg-[var(--panel-3)] text-[var(--text)] font-medium'
                  : 'text-[var(--text-3)] hover:text-[var(--text)]',
              )}
            >
              <RouteIcon className="h-3.5 w-3.5" />
              Request Flow ({data?.routes.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('models')}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors cursor-pointer',
                activeTab === 'models'
                  ? 'bg-[var(--panel-3)] text-[var(--text)] font-medium'
                  : 'text-[var(--text-3)] hover:text-[var(--text)]',
              )}
            >
              <Table2 className="h-3.5 w-3.5" />
              Data Model ({data?.models.length ?? 0})
            </button>
          </div>

          {activeTab === 'map' && (
            <button
              type="button"
              onClick={() => setIncludeHidden((v) => !v)}
              className={cn(
                'rounded-lg border px-3 py-1.5 text-xs transition-colors cursor-pointer',
                includeHidden
                  ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--text)]'
                  : 'border-[var(--border)] bg-[var(--panel-2)] text-[var(--text-3)] hover:text-[var(--text)]',
              )}
            >
              {includeHidden ? 'Showing all files' : 'Show tests & config'}
            </button>
          )}
        </div>
      </div>

      {/* Tab 1: Repo Map */}
      {activeTab === 'map' && (
        <div className="relative flex-1 min-h-0 flex gap-4">
          <div className="flex-1 min-h-0 rounded-xl border border-[var(--border)] bg-[var(--bg-deep)] overflow-hidden">
            {rfNodes.length === 0 ? (
              <EmptyState
                icon={Network}
                title="No graph nodes found"
                description="Re-analyze this repository to populate the knowledge graph."
              />
            ) : (
              <ReactFlow
                nodes={rfNodes}
                edges={rfEdges}
                onNodeClick={(_e, node) => {
                  if (!node.id.startsWith('lane-header-')) {
                    setSelectedNodeId((prev) => (prev === node.id ? null : node.id))
                  }
                }}
                onPaneClick={() => setSelectedNodeId(null)}
                nodesDraggable={false}
                nodesConnectable={false}
                fitView
                minZoom={0.25}
                maxZoom={1.5}
              >
                <Background color="rgba(255,255,255,0.05)" gap={24} />
                <Controls />
              </ReactFlow>
            )}
          </div>

          {selectedNode && (
            <aside className="w-72 shrink-0 card p-4 flex flex-col justify-between overflow-y-auto">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span
                      className="inline-block rounded px-2 py-0.5 text-[10px] font-semibold uppercase"
                      style={{
                        backgroundColor: `${LAYER_COLORS[selectedNode.layer] || '#7c5cff'}20`,
                        color: LAYER_COLORS[selectedNode.layer] || '#7c5cff',
                      }}
                    >
                      {selectedNode.layer}
                    </span>
                    <h3 className="mt-2 truncate text-sm font-semibold text-[var(--text)]">
                      {selectedNode.label}
                    </h3>
                    <p className="mt-0.5 break-all font-mono text-[11px] text-[var(--text-3)]">
                      {selectedNode.path}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedNodeId(null)}
                    className="rounded p-1 text-[var(--text-3)] hover:bg-[var(--panel-3)] hover:text-[var(--text)] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-2.5">
                    <p className="text-[10px] text-[var(--text-3)]">Functions</p>
                    <p className="mt-0.5 font-mono font-semibold text-[var(--text)]">
                      {selectedNode.metrics.functions ?? 0}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-2.5">
                    <p className="text-[10px] text-[var(--text-3)]">Routes</p>
                    <p className="mt-0.5 font-mono font-semibold text-[var(--text)]">
                      {selectedNode.metrics.routes ?? 0}
                    </p>
                  </div>
                </div>
              </div>

              {selectedNode.id !== 'db:default' && (
                <div className="mt-4 space-y-2">
                  <Button
                    variant="primary"
                    size="sm"
                    className="w-full"
                    onClick={() =>
                      navigate(`/app/explorer?file=${encodeURIComponent(selectedNode.path)}`)
                    }
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    Open in Explorer
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    onClick={() => navigate('/app/chat')}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Ask AI about this repo
                  </Button>
                </div>
              )}
            </aside>
          )}
        </div>
      )}

      {/* Tab 2: Request Flow */}
      {activeTab === 'flow' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-5 card overflow-y-auto divide-y divide-[var(--border)]">
            {data?.routes.length === 0 ? (
              <EmptyState
                icon={RouteIcon}
                title="No HTTP routes detected"
                description="No FastAPI, Flask, or Django routes were found in this repository."
              />
            ) : (
              data?.routes.map((r, idx) => (
                <button
                  key={`${r.method}-${r.path}-${idx}`}
                  type="button"
                  onClick={() => setSelectedRouteIdx(idx)}
                  className={cn(
                    'flex w-full items-center gap-3 p-3.5 text-left transition-colors cursor-pointer',
                    selectedRouteIdx === idx
                      ? 'bg-[var(--panel-3)]'
                      : 'hover:bg-[var(--panel-2)]',
                  )}
                >
                  <span className="rounded px-2 py-0.5 font-mono text-[10px] font-semibold bg-[var(--accent)]/15 text-[var(--accent)]">
                    {r.method}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-xs text-[var(--text)]">{r.path}</p>
                    <p className="truncate text-[11px] text-[var(--text-3)]">{r.file_path}</p>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="md:col-span-7 card p-6 overflow-y-auto">
            {activeRoute ? (
              <div className="space-y-6">
                <div>
                  <span className="rounded px-2 py-0.5 font-mono text-xs font-semibold bg-[var(--accent)]/15 text-[var(--accent)]">
                    {activeRoute.method}
                  </span>
                  <h2 className="mt-2 font-mono text-base font-semibold text-[var(--text)]">
                    {activeRoute.path}
                  </h2>
                </div>

                <div className="space-y-3">
                  {[
                    { step: '1', title: 'Client Request', detail: `${activeRoute.method} ${activeRoute.path}` },
                    { step: '2', title: 'Route Handler', detail: activeRoute.handler || 'View function' },
                    { step: '3', title: 'Source File', detail: `${activeRoute.file_path}:${activeRoute.start_line}` },
                    { step: '4', title: 'Database / Models', detail: 'Reads/writes via ORM' },
                  ].map((s) => (
                    <div
                      key={s.step}
                      className="flex items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-3.5"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)]/20 font-mono text-xs font-semibold text-[var(--accent)]">
                        {s.step}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[var(--text)]">{s.title}</p>
                        <p className="truncate font-mono text-xs text-[var(--text-3)]">{s.detail}</p>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 text-[var(--text-4)]" />
                    </div>
                  ))}
                </div>

                {activeRoute.file_path && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      navigate(
                        `/app/explorer?file=${encodeURIComponent(activeRoute.file_path)}&line=${activeRoute.start_line}`,
                      )
                    }
                  >
                    <FileCode2 className="h-3.5 w-3.5" />
                    Open handler in Explorer
                  </Button>
                )}
              </div>
            ) : (
              <EmptyState
                icon={GitBranch}
                title="Select a route"
                description="Choose an endpoint from the left list to inspect its request flow."
              />
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Data Model */}
      {activeTab === 'models' && (
        <div className="flex-1 min-h-0 overflow-y-auto">
          {data?.models.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={Database}
                title="No ORM models detected"
                description="No Django/SQLAlchemy model classes were found in models.py or schema files."
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {data?.models.map((m) => (
                <div key={m.id} className="card p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Table2 className="h-4 w-4 text-[var(--success)]" />
                      <h3 className="text-sm font-semibold text-[var(--text)] truncate">
                        {m.name}
                      </h3>
                    </div>
                    <p className="mt-1 font-mono text-xs text-[var(--text-3)] truncate">
                      {m.file_path}:{m.start_line}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      navigate(
                        `/app/explorer?file=${encodeURIComponent(m.file_path)}&line=${m.start_line}`,
                      )
                    }
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    View Model
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
