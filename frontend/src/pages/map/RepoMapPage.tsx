import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Compass, HelpCircle, Maximize2, Minimize2, Network, Search, X } from 'lucide-react'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { useArchitecture } from '@/hooks/insightsQueries'
import { insightsApi } from '@/lib/insightsApi'
import { cn } from '@/lib/utils'
import type { ArchitectureLevel, ExpandNodeResponse, SimplificationRule } from '@/types/insights'
import { InsightsTabs } from '@/features/insights/InsightsTabs'
import { InsightsGate } from '@/features/insights/InsightsGate'
import { useChatHighlight } from '@/features/insights/HighlightContext'
import { MonacoDrawer } from '@/features/insights/MonacoDrawer'
import { MapCanvas } from '@/features/map/MapCanvas'
import { FileTreePanel } from '@/features/map/FileTreePanel'
import { DetailPanel } from '@/features/map/DetailPanel'
import { SimplificationDrawer } from '@/features/map/SimplificationDrawer'

export function RepoMapPage() {
  const { selectedRepositoryId } = useWorkspace()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { highlight, clearHighlight } = useChatHighlight()

  const levelParam = (searchParams.get('level') as ArchitectureLevel | 'functions' | null) ?? 'files'
  const apiLevel: ArchitectureLevel = levelParam === 'layers' ? 'layers' : 'files'
  const includeHidden = searchParams.get('hidden') === '1'
  const selectedNodeId = searchParams.get('node')

  const { data: arch, isLoading, error, refetch } = useArchitecture(selectedRepositoryId, {
    level: apiLevel,
    includeHidden,
  })

  const [hoverId, setHoverId] = useState<string | null>(null)
  const [expandedMap, setExpandedMap] = useState<Record<string, ExpandNodeResponse>>({})
  const [focusTargetId, setFocusTargetId] = useState<string | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const [monacoFile, setMonacoFile] = useState<{ path: string; line?: number } | null>(null)
  const [flashIds, setFlashIds] = useState<{ nodes: Set<string>; edges: Set<string> }>({
    nodes: new Set(),
    edges: new Set(),
  })

  const tourSeenKey = selectedRepositoryId ? `cypher.tour_seen.${selectedRepositoryId}` : null
  const [showTourPrompt, setShowTourPrompt] = useState(() => {
    if (!tourSeenKey) return false
    try {
      return !localStorage.getItem(tourSeenKey)
    } catch {
      return false
    }
  })

  useEffect(() => {
    setExpandedMap({})
  }, [selectedRepositoryId, apiLevel])

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        if (containerRef.current?.requestFullscreen) {
          await containerRef.current.requestFullscreen()
          return
        }
      } else if (document.exitFullscreen) {
        await document.exitFullscreen()
        return
      }
    } catch {
      // Fallback to CSS fullscreen if browser blocks requestFullscreen
    }
    setIsFullscreen((v) => !v)
  }, [])

  const setParam = useCallback(
    (key: string, value: string | null) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev)
        if (value == null) next.delete(key)
        else next.set(key, value)
        return next
      })
    },
    [setSearchParams],
  )

  const handleSelectNode = useCallback(
    (nodeId: string | null) => {
      setParam('node', nodeId)
      if (nodeId) setFocusTargetId(nodeId)
    },
    [setParam],
  )

  const handleToggleExpand = useCallback(
    async (nodeId: string) => {
      if (!selectedRepositoryId) return
      if (expandedMap[nodeId]) {
        setExpandedMap((prev) => {
          const next = { ...prev }
          delete next[nodeId]
          return next
        })
        return
      }
      const res = await insightsApi.expandNode(selectedRepositoryId, nodeId)
      setExpandedMap((prev) => ({ ...prev, [nodeId]: res }))
    },
    [expandedMap, selectedRepositoryId],
  )

  const handleLevelChange = useCallback(
    async (nextLevel: ArchitectureLevel | 'functions') => {
      setParam('level', nextLevel === 'files' ? null : nextLevel)
      if (nextLevel === 'functions' && arch && selectedRepositoryId) {
        const targets = arch.nodes
          .filter((n) => n.expandable && n.importance >= 60)
          .slice(0, 8)
        const results = await Promise.all(
          targets.map((t) => insightsApi.expandNode(selectedRepositoryId, t.id)),
        )
        const nextMap: Record<string, ExpandNodeResponse> = {}
        results.forEach((r) => {
          nextMap[r.parent_id] = r
        })
        setExpandedMap(nextMap)
      } else {
        setExpandedMap({})
      }
    },
    [arch, selectedRepositoryId, setParam],
  )

  const handleFlashRule = useCallback((rule: SimplificationRule) => {
    setFlashIds({
      nodes: new Set(rule.affected_node_ids ?? []),
      edges: new Set(rule.affected_edge_ids ?? []),
    })
  }, [])

  const selectedIds = useMemo(() => {
    if (highlight && highlight.node_ids.length > 0) return highlight.node_ids
    return selectedNodeId ? [selectedNodeId] : []
  }, [highlight, selectedNodeId])

  return (
    <div
      ref={containerRef}
      className={cn(
        'flex flex-col overflow-hidden bg-[var(--bg)]',
        isFullscreen ? 'fixed inset-0 z-50 h-screen w-screen' : 'h-[calc(100dvh-3.5rem)]',
      )}
    >
      <InsightsTabs />

      <InsightsGate
        repositoryId={selectedRepositoryId}
        isLoading={isLoading}
        error={error}
        onRetry={() => refetch()}
      >
        {arch && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--panel-2)] px-4 py-2">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-4)]">
                  Detail
                </span>
                {(['layers', 'files', 'functions'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => handleLevelChange(lvl)}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors',
                      levelParam === lvl
                        ? 'bg-[var(--accent)] text-white'
                        : 'bg-[var(--panel-3)] text-[var(--text-3)] hover:text-[var(--text)]',
                    )}
                  >
                    {lvl}
                  </button>
                ))}

                <div className="mx-1 h-4 w-px bg-[var(--border)]" />

                <button
                  type="button"
                  onClick={() => setParam('hidden', includeHidden ? null : '1')}
                  className={cn(
                    'rounded-md border px-2.5 py-1 text-xs transition-colors',
                    !includeHidden
                      ? 'border-[var(--border-accent)] bg-[var(--accent-glow-soft)] text-[var(--text)]'
                      : 'border-[var(--border)] text-[var(--text-3)]',
                  )}
                >
                  Hide tests &amp; helpers
                </button>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-4)]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Jump to file or model..."
                    className="h-7 w-44 rounded-md border border-[var(--border)] bg-[var(--panel)] pl-8 pr-6 text-xs text-[var(--text)] placeholder:text-[var(--text-4)] focus:border-[var(--border-accent)] focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[var(--text-4)] hover:text-[var(--text)]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                  {searchQuery.trim() && (
                    <div className="absolute left-0 top-8 z-40 max-h-56 w-64 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--panel)] p-1 shadow-xl">
                      {arch.nodes
                        .filter((n) =>
                          n.label.toLowerCase().includes(searchQuery.trim().toLowerCase()),
                        )
                        .slice(0, 8)
                        .map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              setParam('node', n.id)
                              setFocusTargetId(n.id)
                              setSearchQuery('')
                            }}
                            className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--panel-hover)]"
                          >
                            <span className="truncate font-medium">{n.label}</span>
                            <span className="ml-2 shrink-0 rounded bg-[var(--panel-3)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--text-3)]">
                              {n.layer}
                            </span>
                          </button>
                        ))}
                      {arch.nodes.filter((n) =>
                        n.label.toLowerCase().includes(searchQuery.trim().toLowerCase()),
                      ).length === 0 && (
                        <div className="px-2.5 py-2 text-xs text-[var(--text-4)]">
                          No matching cards
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {highlight && highlight.node_ids.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-accent)] bg-[var(--accent-glow-soft)] px-2.5 py-0.5 text-[11px] text-[var(--text)]">
                    Highlighted from chat ({highlight.node_ids.length})
                    <button
                      type="button"
                      onClick={clearHighlight}
                      aria-label="Clear chat highlight"
                      className="hover:text-[var(--danger)]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] text-[var(--text-3)]">
                  {arch.summary.visible_nodes} cards · {arch.summary.total_entities} entities behind them
                </span>

                {showTourPrompt && (
                  <button
                    type="button"
                    onClick={() => {
                      if (tourSeenKey) localStorage.setItem(tourSeenKey, '1')
                      setShowTourPrompt(false)
                      navigate('/app/tour')
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-white hover:opacity-90"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    <span>Start tour</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--text-2)] hover:bg-[var(--panel-hover)] hover:text-[var(--text)]"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  <span>Why is this map so small?</span>
                </button>

                <Link
                  to="/app/graph"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1 text-xs text-[var(--text-3)] hover:text-[var(--text)]"
                >
                  <Network className="h-3.5 w-3.5" />
                  <span>Raw graph (all {arch.summary.total_entities})</span>
                </Link>

                <button
                  type="button"
                  onClick={toggleFullscreen}
                  title={isFullscreen ? 'Exit full screen (Esc)' : 'Full screen'}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1 text-xs text-[var(--text-2)] hover:bg-[var(--panel-hover)] hover:text-[var(--text)]"
                >
                  {isFullscreen ? (
                    <>
                      <Minimize2 className="h-3.5 w-3.5" />
                      <span>Exit full screen</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3.5 w-3.5" />
                      <span>Full screen</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-1 min-h-0 overflow-hidden">
              <FileTreePanel
                nodes={arch.nodes}
                selectedId={selectedNodeId}
                hiddenCounts={arch.summary.hidden}
                includeHidden={includeHidden}
                onToggleHidden={() => setParam('hidden', includeHidden ? null : '1')}
                onSelectFile={handleSelectNode}
              />

              <div className="relative flex-1 min-w-0 bg-[var(--bg)]">
                <MapCanvas
                  architecture={arch}
                  expandedMap={expandedMap}
                  selectedIds={selectedIds}
                  hoverId={hoverId}
                  flashNodeIds={flashIds.nodes}
                  flashEdgeIds={flashIds.edges}
                  onSelectNode={handleSelectNode}
                  onHoverNode={setHoverId}
                  onToggleExpand={handleToggleExpand}
                  focusTargetId={focusTargetId}
                />
              </div>

              <DetailPanel
                repositoryId={selectedRepositoryId}
                nodeId={selectedNodeId}
                onClose={() => handleSelectNode(null)}
                onSelectNode={handleSelectNode}
                onOpenSource={(path, line) => setMonacoFile({ path, line })}
              />
            </div>
          </>
        )}
      </InsightsGate>

      <SimplificationDrawer
        repositoryId={selectedRepositoryId}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onFlashRule={handleFlashRule}
      />

      <MonacoDrawer
        repositoryId={selectedRepositoryId}
        filePath={monacoFile?.path ?? null}
        startLine={monacoFile?.line}
        onClose={() => setMonacoFile(null)}
      />
    </div>
  )
}
