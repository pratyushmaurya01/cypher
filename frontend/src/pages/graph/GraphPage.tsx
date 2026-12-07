import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import dagre from 'dagre'
import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react'
import {
  ArrowUpRight,
  Box,
  Braces,
  FileCode2,
  Filter,
  Info,
  Layers,
  Loader2,
  Maximize2,
  Network,
  Package,
  RefreshCw,
  Waypoints,
  X,
} from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  NoRepositoryState,
  SegmentedControl,
  Skeleton,
} from '@/components/ui'
import { PageHeader } from '@/components/page-header'
import { StatusPill } from '@/components/status-pill'
import {
  EntityNode,
  graphKindBg,
  graphKindColor,
  type EntityNodeData,
} from '@/features/graph/EntityNode'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { useEntityDetail, useVisualization } from '@/hooks/queries'
import type { GraphEdge, GraphNode } from '@/types'
import { cn, formatNumber, repoDisplayName } from '@/lib/utils'

const NODE_LIMITS = [150, 300, 600, 900] as const

const EDGE_COLORS: Record<string, string> = {
  CALLS: '#4d9fff',
  IMPORTS: '#7c5cff',
  INHERITS: '#3ddc97',
  INSTANTIATES: '#ffb84d',
  ROUTES_TO: '#ff5c7a',
  DEFINES: '#8b93a8',
  DEFINES_METHOD: '#6d7387',
}

const KIND_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Module: FileCode2,
  Class: Box,
  Function: Braces,
  ExternalDependency: Package,
}

const nodeTypes = { entity: EntityNode }

const NODE_WIDTH = 176
const NODE_HEIGHT = 46

function layoutGraph(nodes: GraphNode[], edges: GraphEdge[]) {
  const g = new dagre.graphlib.Graph()
  g.setDefaultEdgeLabel(() => ({}))
  g.setGraph({ rankdir: 'LR', nodesep: 28, ranksep: 90, marginx: 24, marginy: 24 })
  nodes.forEach((node) => g.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT }))
  edges.forEach((edge) => g.setEdge(edge.source, edge.target))
  dagre.layout(g)

  const flowNodes: Node<EntityNodeData>[] = nodes.map((node) => {
    const position = g.node(node.id) as { x: number; y: number } | undefined
    return {
      id: node.id,
      type: 'entity',
      position: {
        x: (position?.x ?? 0) - NODE_WIDTH / 2,
        y: (position?.y ?? 0) - NODE_HEIGHT / 2,
      },
      data: {
        label: node.name || node.qualified_name,
        kind: node.kind,
        filePath: node.file_path,
        line: node.line,
        isExternal: node.is_external,
      },
    }
  })

  const flowEdges: Edge[] = edges.map((edge) => {
    const color = EDGE_COLORS[edge.type] ?? '#8b93a8'
    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: 'smoothstep',
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
      style: { stroke: color, strokeWidth: 1.15, opacity: 0.55 },
      animated: false,
    }
  })

  return { flowNodes, flowEdges }
}

export function GraphPage() {
  const { selectedRepository, isLoading: reposLoading } = useWorkspace()
  const repositoryId = selectedRepository?.repository_id
  const navigate = useNavigate()
  const [nodeLimit, setNodeLimit] = useState<number>(300)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [kinds, setKinds] = useState<Set<string>>(
    () => new Set(['Module', 'Class', 'Function', 'ExternalDependency']),
  )
  const [edgeTypes, setEdgeTypes] = useState<Set<string>>(
    () => new Set(['CALLS', 'IMPORTS', 'INHERITS', 'INSTANTIATES', 'ROUTES_TO', 'DEFINES', 'DEFINES_METHOD']),
  )

  const visualization = useVisualization(repositoryId, nodeLimit)
  const entityDetail = useEntityDetail(repositoryId, selectedId)

  const rawNodes = visualization.data?.nodes ?? []
  const rawEdges = visualization.data?.edges ?? []

  const availableKinds = useMemo(() => {
    const set = new Set<string>()
    rawNodes.forEach((node) => set.add(node.kind))
    return Array.from(set).sort()
  }, [rawNodes])

  const availableEdgeTypes = useMemo(() => {
    const set = new Set<string>()
    rawEdges.forEach((edge) => set.add(edge.type))
    return Array.from(set).sort()
  }, [rawEdges])

  const visible = useMemo(() => {
    const nodeIds = new Set(
      rawNodes.filter((node) => kinds.has(node.kind)).map((node) => node.id),
    )
    const nodes = rawNodes.filter((node) => nodeIds.has(node.id))
    const edges = rawEdges.filter(
      (edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target) && edgeTypes.has(edge.type),
    )
    return { nodes, edges }
  }, [rawNodes, rawEdges, kinds, edgeTypes])

  const layout = useMemo(() => layoutGraph(visible.nodes, visible.edges), [visible])

  const selectedNode = selectedId ? rawNodes.find((node) => node.id === selectedId) ?? null : null

  const kindCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    rawNodes.forEach((node) => {
      counts[node.kind] = (counts[node.kind] ?? 0) + 1
    })
    return counts
  }, [rawNodes])

  const edgeCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    rawEdges.forEach((edge) => {
      counts[edge.type] = (counts[edge.type] ?? 0) + 1
    })
    return counts
  }, [rawEdges])

  useEffect(() => {
    if (selectedId && !rawNodes.some((node) => node.id === selectedId)) {
      setSelectedId(null)
    }
  }, [rawNodes, selectedId])

  const toggleKind = (kind: string) => {
    setKinds((current) => {
      const next = new Set(current)
      if (next.has(kind)) {
        if (next.size > 1) next.delete(kind)
      } else {
        next.add(kind)
      }
      return next
    })
  }

  const toggleEdge = (type: string) => {
    setEdgeTypes((current) => {
      const next = new Set(current)
      if (next.has(type)) {
        if (next.size > 1) next.delete(type)
      } else {
        next.add(type)
      }
      return next
    })
  }

  if (reposLoading) {
    return <Skeleton className="h-[70vh] w-full" />
  }

  if (!selectedRepository || !repositoryId) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Intelligence"
          icon={Network}
          title="Knowledge Graph"
          description="Explore the real Neo4j projection of a repository — entities, relationships and their properties."
        />
        <NoRepositoryState actionTo="/app/repositories" actionLabel="Choose a repository" />
      </div>
    )
  }

  const truncated = visualization.data?.truncated ?? false

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Intelligence"
        icon={Network}
        title="Knowledge Graph"
        description={`Interactive projection of ${repoDisplayName(selectedRepository.name)} — nodes and edges are read from Neo4j, never synthesized.`}
        actions={
          <>
            <StatusPill status={selectedRepository.status} />
            <SegmentedControl
              value={String(nodeLimit)}
              onChange={(value) => setNodeLimit(Number(value))}
              size="sm"
              options={NODE_LIMITS.map((limit) => ({ value: String(limit), label: String(limit) }))}
            />
            <Button
              variant="secondary"
              size="sm"
              icon={<RefreshCw className={cn('h-3.5 w-3.5', visualization.isFetching && 'animate-spin')} />}
              onClick={() => void visualization.refetch()}
            >
              Refresh
            </Button>
          </>
        }
      />

      {visualization.isError ? (
        <ErrorState
          title="Could not load the graph"
          description={visualization.error?.message}
          onRetry={() => void visualization.refetch()}
        />
      ) : visualization.isLoading ? (
        <Skeleton className="h-[calc(100dvh-280px)] min-h-[520px] w-full" />
      ) : rawNodes.length === 0 ? (
        <EmptyState
          icon={Network}
          title="No graph entities found"
          description="This repository has not produced a graph projection yet. Re-analyze it from the repository page to populate Neo4j."
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={() => navigate(`/app/repositories/${repository.repository_id}`)}
            >
              Open repository
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1fr_330px]">
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] px-3 py-2.5">
              <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-4)]">
                <Filter className="h-3 w-3" /> Entities
              </span>
              {availableKinds.map((kind) => {
                const Icon = KIND_ICONS[kind] ?? Box
                const active = kinds.has(kind)
                return (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => toggleKind(kind)}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors',
                      active
                        ? 'border-[var(--border-strong)] bg-[var(--panel-3)] text-[var(--text)]'
                        : 'border-[var(--border)] bg-transparent text-[var(--text-4)] hover:text-[var(--text-2)]',
                    )}
                  >
                    <Icon className="h-2.5 w-2.5" style={{ color: active ? graphKindColor(kind) : undefined }} />
                    {kind.replace('ExternalDependency', 'External')}
                    <span className="tabular-nums text-[var(--text-4)]">{kindCounts[kind] ?? 0}</span>
                  </button>
                )
              })}
              <span className="mx-1 hidden h-4 w-px bg-[var(--border)] sm:block" />
              <span className="hidden items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-4)] sm:flex">
                <Waypoints className="h-3 w-3" /> Edges
              </span>
              {availableEdgeTypes.map((type) => {
                const active = edgeTypes.has(type)
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => toggleEdge(type)}
                    className={cn(
                      'hidden items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors sm:inline-flex',
                      active
                        ? 'border-[var(--border-strong)] bg-[var(--panel-3)] text-[var(--text)]'
                        : 'border-[var(--border)] bg-transparent text-[var(--text-4)] hover:text-[var(--text-2)]',
                    )}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: active ? EDGE_COLORS[type] ?? '#8b93a8' : 'var(--text-4)' }}
                    />
                    {type.replace('_', ' ').toLowerCase()}
                    <span className="tabular-nums text-[var(--text-4)]">{edgeCounts[type] ?? 0}</span>
                  </button>
                )
              })}
              <span className="ml-auto flex items-center gap-2 text-[10px] text-[var(--text-4)]">
                <span className="font-mono">
                  {formatNumber(visible.nodes.length)} nodes · {formatNumber(visible.edges.length)} edges
                </span>
                {truncated ? <Badge tone="warning">truncated</Badge> : null}
              </span>
            </div>

            <div className="relative h-[calc(100dvh-330px)] min-h-[480px]">
              <ReactFlow
                nodes={layout.flowNodes}
                edges={layout.flowEdges}
                nodeTypes={nodeTypes}
                onNodeClick={(_event, node) => setSelectedId(node.id)}
                onPaneClick={() => setSelectedId(null)}
                nodesDraggable={false}
                nodesConnectable={false}
                elementsSelectable
                fitView
                fitViewOptions={{ padding: 0.18 }}
                minZoom={0.15}
                maxZoom={2}
                proOptions={{ hideAttribution: true }}
              >
                <Background gap={22} size={1} color="rgba(140,148,172,0.14)" />
                <Controls showInteractive={false} />
                <MiniMap
                  pannable
                  zoomable
                  nodeColor={(node) =>
                    graphKindColor((node.data as unknown as EntityNodeData).kind)
                  }
                  maskColor="rgba(4,5,10,0.72)"
                />
              </ReactFlow>
              {truncated ? (
                <div className="pointer-events-none absolute bottom-3 left-3 max-w-xs rounded-lg border border-[var(--warning)]/30 bg-[var(--panel)]/90 px-3 py-2 text-[10px] leading-relaxed text-[var(--warning)] backdrop-blur">
                  The server capped this projection at {nodeLimit} nodes / {nodeLimit * 4} edges.
                  Raise the node limit or narrow filters for a different slice.
                </div>
              ) : null}
            </div>
          </Card>

          <div className="space-y-4">
            {selectedNode ? (
              <Card className="animate-fade-in">
                <CardHeader
                  actions={
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      className="rounded-md p-1 text-[var(--text-4)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text)]"
                      aria-label="Clear selection"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  }
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-md border"
                      style={{
                        color: graphKindColor(selectedNode.kind),
                        backgroundColor: graphKindBg(selectedNode.kind),
                        borderColor: `${graphKindColor(selectedNode.kind)}55`,
                      }}
                    >
                      {(() => {
                        const Icon = KIND_ICONS[selectedNode.kind] ?? Box
                        return <Icon className="h-3 w-3" />
                      })()}
                    </span>
                    <CardTitle className="truncate font-mono">{selectedNode.name}</CardTitle>
                  </div>
                  <CardDescription className="truncate font-mono">
                    {selectedNode.qualified_name}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-2">
                      <p className="text-[9px] uppercase tracking-[0.06em] text-[var(--text-4)]">Kind</p>
                      <p className="mt-0.5 text-[11px] font-medium text-[var(--text)]">
                        {selectedNode.kind}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-2">
                      <p className="text-[9px] uppercase tracking-[0.06em] text-[var(--text-4)]">Lines</p>
                      <p className="mt-0.5 font-mono text-[11px] font-medium text-[var(--text)]">
                        {selectedNode.line ?? '—'}
                        {selectedNode.end_line ? `–${selectedNode.end_line}` : ''}
                      </p>
                    </div>
                  </div>

                  {selectedNode.file_path ? (
                    <button
                      type="button"
                      onClick={() => {
                        const params = new URLSearchParams({ file: selectedNode.file_path as string })
                        if (selectedNode.line) params.set('line', String(selectedNode.line))
                        navigate(`/app/explorer?${params.toString()}`)
                      }}
                      className="flex w-full items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-2 text-left transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--panel-3)]"
                    >
                      <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-3)]" />
                      <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-[var(--text-2)]">
                        {selectedNode.file_path}
                      </span>
                      <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--text-4)]" />
                    </button>
                  ) : null}

                  {selectedNode.docstring ? (
                    <div className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-2.5">
                      <p className="text-[9px] uppercase tracking-[0.06em] text-[var(--text-4)]">
                        Docstring
                      </p>
                      <p className="mt-1 line-clamp-4 whitespace-pre-wrap text-[10.5px] leading-relaxed text-[var(--text-3)]">
                        {selectedNode.docstring}
                      </p>
                    </div>
                  ) : null}

                  {entityDetail.isLoading ? (
                    <div className="flex items-center gap-2 py-2 text-[10px] text-[var(--text-4)]">
                      <Loader2 className="h-3 w-3 animate-spin" /> Loading relationships…
                    </div>
                  ) : entityDetail.isError ? (
                    <p className="text-[10px] text-[var(--text-4)]">
                      Relationship details are unavailable for this node.
                    </p>
                  ) : entityDetail.data ? (
                    <div className="space-y-2">
                      <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-[var(--text-4)]">
                        Relationships
                      </p>
                      {[
                        {
                          label: 'Incoming',
                          rows: entityDetail.data.incoming_relationships,
                          keyName: 'source_name',
                          keyId: 'source_id',
                        },
                        {
                          label: 'Outgoing',
                          rows: entityDetail.data.outgoing_relationships,
                          keyName: 'target_name',
                          keyId: 'target_id',
                        },
                      ].map((group) => (
                        <div key={group.label}>
                          <p className="mb-1 text-[9.5px] text-[var(--text-4)]">
                            {group.label} · {group.rows.length}
                          </p>
                          {group.rows.length === 0 ? (
                            <p className="text-[10px] text-[var(--text-4)]">None</p>
                          ) : (
                            <div className="max-h-40 space-y-1 overflow-y-auto">
                              {group.rows.slice(0, 40).map((row, index) => (
                                <button
                                  key={index}
                                  type="button"
                                  onClick={() => {
                                    const id = row[group.keyId]
                                    if (typeof id === 'string') setSelectedId(id)
                                  }}
                                  className="flex w-full items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--panel-2)] px-2 py-1 text-left transition-colors hover:border-[var(--border-accent)]"
                                >
                                  <Badge tone="neutral" className="shrink-0 font-mono text-[8.5px]">
                                    {String(row.type ?? 'edge')}
                                  </Badge>
                                  <span className="min-w-0 flex-1 truncate font-mono text-[9.5px] text-[var(--text-2)]">
                                    {String(row[group.keyName] ?? row[group.keyId] ?? 'unknown')}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle>Projection summary</CardTitle>
                  <CardDescription>
                    Live counts from the current Neo4j projection.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {[
                    { label: 'Nodes shown', value: visible.nodes.length, icon: Network },
                    { label: 'Edges shown', value: visible.edges.length, icon: Waypoints },
                    { label: 'Total nodes', value: rawNodes.length, icon: Layers },
                    { label: 'Total edges', value: rawEdges.length, icon: Maximize2 },
                  ].map((row) => {
                    const Icon = row.icon
                    return (
                      <div
                        key={row.label}
                        className="flex items-center gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-3 py-2"
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--text-3)]" />
                        <span className="flex-1 text-[11px] text-[var(--text-3)]">{row.label}</span>
                        <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--text)]">
                          {formatNumber(row.value)}
                        </span>
                      </div>
                    )
                  })}
                  <div className="pt-1">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-[var(--text-4)]">
                      Legend
                    </p>
                    <div className="mt-1.5 space-y-1">
                      {availableKinds.map((kind) => (
                        <div key={kind} className="flex items-center gap-2 text-[10px] text-[var(--text-3)]">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: graphKindColor(kind) }}
                          />
                          {kind.replace('ExternalDependency', 'External dependency')}
                          <span className="ml-auto font-mono text-[var(--text-4)]">
                            {kindCounts[kind] ?? 0}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-3 py-2 text-[9.5px] leading-relaxed text-[var(--text-4)]">
                    <Info className="mt-0.5 h-3 w-3 shrink-0" />
                    <span>
                      The projection is bounded by node and edge limits. Click a node for entity
                      details; use the explorer to read its source.
                    </span>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
