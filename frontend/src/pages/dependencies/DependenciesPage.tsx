import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  Braces,
  CheckCircle2,
  ChevronRight,
  FileCode2,
  GitBranch,
  Layers,
  Loader2,
  Network,
  Package,
  RefreshCw,
  Search,
  Share2,
  Waypoints,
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
  Input,
  NoRepositoryState,
  SegmentedControl,
  Skeleton,
  Tabs,
} from '@/components/ui'
import { PageHeader } from '@/components/page-header'
import { StatusPill } from '@/components/status-pill'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import {
  useCircularDependencies,
  useEntities,
  useFunctionCallers,
  useFunctionDependencies,
  useModuleDependencies,
  useVisualization,
} from '@/hooks/queries'
import { cn, formatNumber, repoDisplayName } from '@/lib/utils'

type DependencyTab = 'modules' | 'cycles' | 'externals' | 'chains'

interface ModuleEdge {
  id: string
  source: string
  target: string
}

export function DependenciesPage() {
  const { selectedRepository, isLoading: reposLoading } = useWorkspace()
  const repositoryId = selectedRepository?.repository_id
  const navigate = useNavigate()
  const [tab, setTab] = useState<DependencyTab>('modules')
  const [moduleQuery, setModuleQuery] = useState('')
  const [selectedModule, setSelectedModule] = useState<string | null>(null)
  const [externalQuery, setExternalQuery] = useState('')
  const [functionQuery, setFunctionQuery] = useState('')
  const [selectedFunction, setSelectedFunction] = useState<string | null>(null)
  const [chainDirection, setChainDirection] = useState<'callees' | 'callers'>('callees')

  const visualization = useVisualization(repositoryId, 900)
  const circular = useCircularDependencies(repositoryId)
  const modules = useEntities(repositoryId, { kind: 'Module', limit: 1000 })
  const externals = useEntities(repositoryId, { kind: 'ExternalDependency', limit: 1000 })
  const functions = useEntities(repositoryId, { kind: 'Function', limit: 1000 })
  const moduleDetail = useModuleDependencies(repositoryId, selectedModule)
  const callees = useFunctionDependencies(
    repositoryId,
    chainDirection === 'callees' ? selectedFunction : null,
  )
  const callers = useFunctionCallers(
    repositoryId,
    chainDirection === 'callers' ? selectedFunction : null,
  )

  const moduleNodes = useMemo(
    () => (visualization.data?.nodes ?? []).filter((node) => node.kind === 'Module'),
    [visualization.data],
  )

  const moduleIds = useMemo(() => new Set(moduleNodes.map((node) => node.id)), [moduleNodes])

  const moduleEdges = useMemo<ModuleEdge[]>(() => {
    const edges = visualization.data?.edges ?? []
    return edges
      .filter(
        (edge) =>
          edge.type === 'IMPORTS' &&
          edge.source !== edge.target &&
          moduleIds.has(edge.source) &&
          moduleIds.has(edge.target),
      )
      .map((edge) => ({ id: edge.id, source: edge.source, target: edge.target }))
  }, [visualization.data, moduleIds])

  const nodeById = useMemo(() => {
    const map = new Map<string, (typeof moduleNodes)[number]>()
    moduleNodes.forEach((node) => map.set(node.id, node))
    return map
  }, [moduleNodes])

  const degrees = useMemo(() => {
    const map = new Map<string, { out: number; in: number }>()
    moduleNodes.forEach((node) => map.set(node.id, { out: 0, in: 0 }))
    moduleEdges.forEach((edge) => {
      const source = map.get(edge.source)
      const target = map.get(edge.target)
      if (source) source.out += 1
      if (target) target.in += 1
    })
    return map
  }, [moduleNodes, moduleEdges])

  const sortedModules = useMemo(() => {
    const value = moduleQuery.trim().toLowerCase()
    return moduleNodes
      .filter(
        (node) =>
          !value ||
          node.qualified_name.toLowerCase().includes(value) ||
          node.name.toLowerCase().includes(value),
      )
      .sort((a, b) => {
        const aDegree = degrees.get(a.id) ?? { out: 0, in: 0 }
        const bDegree = degrees.get(b.id) ?? { out: 0, in: 0 }
        return bDegree.out + bDegree.in - (aDegree.out + aDegree.in)
      })
  }, [moduleNodes, moduleQuery, degrees])

  const filteredExternals = useMemo(() => {
    const value = externalQuery.trim().toLowerCase()
    const list = externals.data ?? []
    if (!value) return list
    return list.filter(
      (entity) =>
        entity.name.toLowerCase().includes(value) ||
        entity.qualified_name.toLowerCase().includes(value),
    )
  }, [externals.data, externalQuery])

  const filteredFunctions = useMemo(() => {
    const value = functionQuery.trim().toLowerCase()
    const list = functions.data ?? []
    if (!value) return list.slice(0, 60)
    return list
      .filter(
        (entity) =>
          entity.name.toLowerCase().includes(value) ||
          entity.qualified_name.toLowerCase().includes(value),
      )
      .slice(0, 60)
  }, [functions.data, functionQuery])

  const cycleCount = circular.data?.cycles.length ?? 0

  if (reposLoading) {
    return <Skeleton className="h-[70vh] w-full" />
  }

  if (!selectedRepository || !repositoryId) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Intelligence"
          icon={Share2}
          title="Dependencies"
          description="Trace module imports, discover circular dependencies and inspect external packages."
        />
        <NoRepositoryState actionTo="/app/repositories" actionLabel="Choose a repository" />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Intelligence"
        icon={Share2}
        title="Dependency Explorer"
        description={`Import topology for ${repoDisplayName(selectedRepository.name)}. Edges come from the Neo4j projection; cycles are computed server-side.`}
        actions={
          <>
            <StatusPill status={selectedRepository.status} />
            <Button
              variant="secondary"
              size="sm"
              icon={<RefreshCw className={cn('h-3.5 w-3.5', visualization.isFetching && 'animate-spin')} />}
              onClick={() => {
                void visualization.refetch()
                void circular.refetch()
              }}
            >
              Refresh
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: 'Internal modules',
            value: moduleNodes.length,
            icon: Boxes,
            tone: 'accent',
          },
          {
            label: 'Import edges',
            value: moduleEdges.length,
            icon: GitBranch,
            tone: 'electric',
          },
          {
            label: 'Circular cycles',
            value: cycleCount,
            icon: AlertTriangle,
            tone: cycleCount > 0 ? 'warning' : 'success',
          },
          {
            label: 'External packages',
            value: externals.data?.length ?? 0,
            icon: Package,
            tone: 'neutral',
          },
        ].map((stat) => {
          const Icon = stat.icon
          return (
            <Card key={stat.label} className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-4)]">
                  {stat.label}
                </span>
                <Icon
                  className={cn(
                    'h-3.5 w-3.5',
                    stat.tone === 'accent' && 'text-[var(--accent)]',
                    stat.tone === 'electric' && 'text-[var(--accent-2)]',
                    stat.tone === 'warning' && 'text-[var(--warning)]',
                    stat.tone === 'success' && 'text-[var(--success)]',
                    stat.tone === 'neutral' && 'text-[var(--text-3)]',
                  )}
                />
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--text)]">
                {formatNumber(stat.value)}
              </p>
            </Card>
          )
        })}
      </div>

      <Card className="overflow-hidden">
        <Tabs
          value={tab}
          onChange={(value) => setTab(value as DependencyTab)}
          className="px-3"
          items={[
            { value: 'modules', label: 'Modules', icon: <Layers className="h-3.5 w-3.5" /> },
            {
              value: 'cycles',
              label: 'Circular dependencies',
              icon: <AlertTriangle className="h-3.5 w-3.5" />,
              count: cycleCount,
            },
            {
              value: 'externals',
              label: 'External packages',
              icon: <Package className="h-3.5 w-3.5" />,
              count: externals.data?.length,
            },
            { value: 'chains', label: 'Call chains', icon: <Waypoints className="h-3.5 w-3.5" /> },
          ]}
        />

        {tab === 'modules' ? (
          visualization.isError ? (
            <div className="p-5">
              <ErrorState
                compact
                title="Could not load module dependencies"
                description={visualization.error?.message}
                onRetry={() => void visualization.refetch()}
              />
            </div>
          ) : visualization.isLoading ? (
            <div className="space-y-2 p-5">
              {Array.from({ length: 6 }).map((_, index) => (
                <Skeleton key={index} className="h-11 w-full" />
              ))}
            </div>
          ) : moduleNodes.length === 0 ? (
            <div className="p-5">
              <EmptyState
                compact
                icon={Boxes}
                title="No module nodes"
                description="Re-analyze this repository to populate module entities in the graph."
              />
            </div>
          ) : (
            <div className="grid lg:grid-cols-[1fr_360px]">
              <div className="min-w-0 border-b border-[var(--border)] lg:border-b-0 lg:border-r">
                <div className="border-b border-[var(--border)] p-3">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-4)]" />
                    <Input
                      value={moduleQuery}
                      onChange={(event) => setModuleQuery(event.target.value)}
                      placeholder="Search modules…"
                      className="h-8 py-0 pl-9 text-xs"
                      aria-label="Search modules"
                    />
                  </div>
                </div>
                <div className="max-h-[540px] overflow-y-auto">
                  {sortedModules.map((node) => {
                    const degree = degrees.get(node.id) ?? { out: 0, in: 0 }
                    const active = selectedModule === node.qualified_name
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => setSelectedModule(node.qualified_name)}
                        className={cn(
                          'flex w-full items-center gap-2.5 border-b border-[var(--border)] px-4 py-2.5 text-left transition-colors last:border-0',
                          active ? 'bg-[var(--accent-glow-soft)]' : 'hover:bg-[var(--panel-2)]',
                        )}
                      >
                        <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-2)]" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-mono text-[11px] text-[var(--text-2)]">
                            {node.qualified_name}
                          </span>
                          {node.file_path ? (
                            <span className="mt-0.5 block truncate text-[9.5px] text-[var(--text-4)]">
                              {node.file_path}
                            </span>
                          ) : null}
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5 text-[9.5px]">
                          <Badge tone="accent" className="font-mono text-[9px]">
                            {degree.out} out
                          </Badge>
                          <Badge tone="neutral" className="font-mono text-[9px]">
                            {degree.in} in
                          </Badge>
                        </span>
                        <ChevronRight className="h-3 w-3 shrink-0 text-[var(--text-4)]" />
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="p-4">
                {!selectedModule ? (
                  <div className="flex min-h-[260px] flex-col items-center justify-center text-center">
                    <Network className="mb-2.5 h-5 w-5 text-[var(--text-4)]" />
                    <p className="text-xs font-medium text-[var(--text-2)]">Select a module</p>
                    <p className="mt-1 max-w-[220px] text-[10.5px] leading-relaxed text-[var(--text-4)]">
                      Inspect its outgoing imports and which internal modules import it.
                    </p>
                  </div>
                ) : moduleDetail.isLoading ? (
                  <div className="flex items-center gap-2 py-6 text-[11px] text-[var(--text-4)]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading module dependencies…
                  </div>
                ) : moduleDetail.isError ? (
                  <ErrorState
                    compact
                    title="Module details unavailable"
                    description={moduleDetail.error?.message}
                    onRetry={() => void moduleDetail.refetch()}
                  />
                ) : (
                  <div className="space-y-4">
                    <div>
                      <p className="font-mono text-[11px] font-semibold text-[var(--text)]">
                        {selectedModule}
                      </p>
                      <p className="mt-1 text-[10px] text-[var(--text-4)]">
                        {moduleDetail.data?.imports.length ?? 0} imports ·{' '}
                        {moduleDetail.data?.imported_by.length ?? 0} importers
                      </p>
                    </div>

                    <div>
                      <p className="mb-1.5 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-4)]">
                        Imports
                      </p>
                      {!moduleDetail.data?.imports.length ? (
                        <p className="text-[10px] text-[var(--text-4)]">No outgoing imports.</p>
                      ) : (
                        <div className="space-y-1">
                          {moduleDetail.data.imports.map((row, index) => {
                            const importedModule = String(row.imported_module ?? 'unknown')
                            return (
                              <button
                                key={`${importedModule}-${index}`}
                                type="button"
                                onClick={() => setSelectedModule(importedModule)}
                                className="flex w-full items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-1.5 text-left transition-colors hover:border-[var(--border-accent)]"
                              >
                                <ArrowRight className="h-2.5 w-2.5 shrink-0 text-[var(--accent)]" />
                                <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-[var(--text-2)]">
                                  {importedModule}
                                </span>
                                {row.confidence ? (
                                  <span className="shrink-0 text-[9px] text-[var(--text-4)]">
                                    {String(row.confidence)}
                                  </span>
                                ) : null}
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    <div>
                      <p className="mb-1.5 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-4)]">
                        Imported by
                      </p>
                      {!moduleDetail.data?.imported_by.length ? (
                        <p className="text-[10px] text-[var(--text-4)]">No internal importers.</p>
                      ) : (
                        <div className="space-y-1">
                          {moduleDetail.data.imported_by.map((row, index) => {
                            const importer = String(row.importing_module ?? 'unknown')
                            return (
                              <button
                                key={`${importer}-${index}`}
                                type="button"
                                onClick={() => setSelectedModule(importer)}
                                className="flex w-full items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-1.5 text-left transition-colors hover:border-[var(--border-accent)]"
                              >
                                <ArrowRight className="h-2.5 w-2.5 shrink-0 rotate-180 text-[var(--accent-2)]" />
                                <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-[var(--text-2)]">
                                  {importer}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    {(() => {
                      const node = moduleNodes.find((item) => item.qualified_name === selectedModule)
                      if (!node?.file_path) return null
                      return (
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/app/explorer?file=${encodeURIComponent(node.file_path as string)}`)
                          }
                          className="flex w-full items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-2 text-left text-[10px] text-[var(--text-2)] transition-colors hover:border-[var(--border-accent)]"
                        >
                          <FileCode2 className="h-3 w-3 shrink-0" />
                          <span className="min-w-0 flex-1 truncate font-mono">{node.file_path}</span>
                          <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--text-4)]" />
                        </button>
                      )
                    })()}
                  </div>
                )}
              </div>
            </div>
          )
        ) : null}

        {tab === 'cycles' ? (
          <div className="p-5">
            {circular.isError ? (
              <ErrorState
                compact
                title="Could not load circular dependencies"
                description={circular.error?.message}
                onRetry={() => void circular.refetch()}
              />
            ) : circular.isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-16 w-full" />
                ))}
              </div>
            ) : !circular.data?.cycles.length ? (
              <div className="flex items-center gap-3 rounded-xl border border-[var(--success)]/20 bg-[color-mix(in_srgb,var(--success)_6%,transparent)] px-4 py-4">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--success)]" />
                <div>
                  <p className="text-xs font-semibold text-[var(--text)]">
                    No circular imports detected
                  </p>
                  <p className="mt-0.5 text-[10.5px] leading-relaxed text-[var(--text-3)]">
                    The server found no import cycles among internal modules in this projection.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {circular.data.truncated ? (
                  <div className="flex items-center gap-2 rounded-lg border border-[var(--warning)]/25 bg-[color-mix(in_srgb,var(--warning)_6%,transparent)] px-3 py-2 text-[10.5px] text-[var(--warning)]">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Cycle detection was truncated by the server. Only the first cycles are shown.
                  </div>
                ) : null}
                {circular.data.cycles.map((cycle, index) => (
                  <div
                    key={index}
                    className="rounded-xl border border-[var(--warning)]/20 bg-[color-mix(in_srgb,var(--warning)_4%,transparent)] p-3.5"
                  >
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
                      <span className="text-[11px] font-semibold text-[var(--text)]">
                        Cycle {index + 1}
                      </span>
                      <Badge tone="warning" className="ml-auto text-[9px]">
                        {cycle.length - 1} modules
                      </Badge>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {cycle.map((module, moduleIndex) => (
                        <span key={`${module}-${moduleIndex}`} className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedModule(module)
                              setTab('modules')
                            }}
                            className="rounded-md border border-[var(--border)] bg-[var(--panel)] px-2 py-1 font-mono text-[10px] text-[var(--text-2)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--text)]"
                          >
                            {module}
                          </button>
                          {moduleIndex < cycle.length - 1 ? (
                            <ArrowRight className="h-3 w-3 text-[var(--text-4)]" />
                          ) : null}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {tab === 'externals' ? (
          <div>
            <div className="border-b border-[var(--border)] p-3">
              <div className="relative max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-4)]" />
                <Input
                  value={externalQuery}
                  onChange={(event) => setExternalQuery(event.target.value)}
                  placeholder="Search external packages…"
                  className="h-8 py-0 pl-9 text-xs"
                  aria-label="Search external packages"
                />
              </div>
            </div>
            {externals.isError ? (
              <div className="p-5">
                <ErrorState
                  compact
                  title="Could not load external packages"
                  description={externals.error?.message}
                  onRetry={() => void externals.refetch()}
                />
              </div>
            ) : externals.isLoading ? (
              <div className="space-y-2 p-5">
                {Array.from({ length: 6 }).map((_, index) => (
                  <Skeleton key={index} className="h-10 w-full" />
                ))}
              </div>
            ) : filteredExternals.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  compact
                  icon={Package}
                  title="No external packages"
                  description="No external imports were resolved into ExternalDependency nodes for this repository."
                />
              </div>
            ) : (
              <div className="grid gap-2 p-4 sm:grid-cols-2 xl:grid-cols-3">
                {filteredExternals.map((entity) => (
                  <div
                    key={entity.id}
                    className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <Package className="h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
                      <span className="min-w-0 flex-1 truncate font-mono text-[11px] font-medium text-[var(--text)]">
                        {entity.name}
                      </span>
                    </div>
                    <p className="mt-1 truncate font-mono text-[9.5px] text-[var(--text-4)]">
                      {entity.qualified_name}
                    </p>
                    {entity.file_path ? (
                      <p className="mt-0.5 truncate text-[9px] text-[var(--text-4)]">
                        first seen · {entity.file_path}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {tab === 'chains' ? (
          <div className="grid lg:grid-cols-[350px_1fr]">
            <div className="border-b border-[var(--border)] lg:border-b-0 lg:border-r">
              <div className="border-b border-[var(--border)] p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-4)]" />
                  <Input
                    value={functionQuery}
                    onChange={(event) => setFunctionQuery(event.target.value)}
                    placeholder="Find a function…"
                    className="h-8 py-0 pl-9 text-xs"
                    aria-label="Search functions"
                  />
                </div>
              </div>
              <div className="max-h-[480px] overflow-y-auto">
                {functions.isLoading ? (
                  <div className="space-y-1.5 p-3">
                    {Array.from({ length: 8 }).map((_, index) => (
                      <Skeleton key={index} className="h-8 w-full" />
                    ))}
                  </div>
                ) : filteredFunctions.length === 0 ? (
                  <p className="px-4 py-8 text-center text-[10.5px] text-[var(--text-4)]">
                    No functions match this search.
                  </p>
                ) : (
                  filteredFunctions.map((entity) => {
                    const active = selectedFunction === entity.qualified_name
                    return (
                      <button
                        key={entity.id}
                        type="button"
                        onClick={() => setSelectedFunction(entity.qualified_name)}
                        className={cn(
                          'flex w-full items-center gap-2 border-b border-[var(--border)] px-3 py-2.5 text-left transition-colors last:border-0',
                          active ? 'bg-[var(--accent-glow-soft)]' : 'hover:bg-[var(--panel-2)]',
                        )}
                      >
                        <Braces className="h-3.5 w-3.5 shrink-0 text-[var(--success)]" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-mono text-[10.5px] text-[var(--text-2)]">
                            {entity.qualified_name}
                          </span>
                          {entity.file_path ? (
                            <span className="mt-0.5 block truncate text-[9px] text-[var(--text-4)]">
                              {entity.file_path}
                              {entity.line ? `:${entity.line}` : ''}
                            </span>
                          ) : null}
                        </span>
                      </button>
                    )
                  })
                )}
              </div>
            </div>

            <div className="p-4">
              {!selectedFunction ? (
                <div className="flex min-h-[260px] flex-col items-center justify-center text-center">
                  <Waypoints className="mb-2.5 h-5 w-5 text-[var(--text-4)]" />
                  <p className="text-xs font-medium text-[var(--text-2)]">Trace a call chain</p>
                  <p className="mt-1 max-w-[240px] text-[10.5px] leading-relaxed text-[var(--text-4)]">
                    Select a function to see up to three levels of callees or callers from the graph.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-[11px] font-semibold text-[var(--text)]">
                        {selectedFunction}
                      </p>
                      <p className="mt-0.5 text-[9.5px] text-[var(--text-4)]">
                        Transitive depth ≤ 3 from the graph projection
                      </p>
                    </div>
                    <SegmentedControl
                      value={chainDirection}
                      onChange={setChainDirection}
                      size="sm"
                      options={[
                        { value: 'callees', label: 'Callees' },
                        { value: 'callers', label: 'Callers' },
                      ]}
                    />
                  </div>

                  {chainDirection === 'callees' ? (
                    callees.isLoading ? (
                      <div className="flex items-center gap-2 py-4 text-[10.5px] text-[var(--text-4)]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading dependencies…
                      </div>
                    ) : callees.isError ? (
                      <ErrorState
                        compact
                        title="Could not load callees"
                        description={callees.error?.message}
                        onRetry={() => void callees.refetch()}
                      />
                    ) : !callees.data?.length ? (
                      <EmptyState
                        compact
                        icon={Braces}
                        title="No callees"
                        description="This function does not call other indexed functions or classes."
                      />
                    ) : (
                      <div className="space-y-1">
                        {callees.data.map((row, index) => (
                          <div
                            key={`${row.target}-${index}`}
                            className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-3 py-2"
                          >
                            <Badge tone="neutral" className="shrink-0 font-mono text-[9px]">
                              depth {row.depth}
                            </Badge>
                            <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-[var(--text-2)]">
                              {row.target}
                            </span>
                            {row.kind ? (
                              <span className="shrink-0 text-[9px] uppercase text-[var(--text-4)]">
                                {row.kind}
                              </span>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    )
                  ) : callers.isLoading ? (
                    <div className="flex items-center gap-2 py-4 text-[10.5px] text-[var(--text-4)]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading callers…
                    </div>
                  ) : callers.isError ? (
                    <ErrorState
                      compact
                      title="Could not load callers"
                      description={callers.error?.message}
                      onRetry={() => void callers.refetch()}
                    />
                  ) : !callers.data?.length ? (
                    <EmptyState
                      compact
                      icon={Braces}
                      title="No callers"
                      description="No indexed functions call this function directly or transitively."
                    />
                  ) : (
                    <div className="space-y-1">
                      {callers.data.map((row, index) => (
                        <button
                          key={`${row.caller}-${index}`}
                          type="button"
                          onClick={() => setSelectedFunction(row.caller)}
                          className="flex w-full items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-3 py-2 text-left transition-colors hover:border-[var(--border-accent)]"
                        >
                          <Badge tone="neutral" className="shrink-0 font-mono text-[9px]">
                            depth {row.depth}
                          </Badge>
                          <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-[var(--text-2)]">
                            {row.caller}
                          </span>
                          <ChevronRight className="h-3 w-3 shrink-0 text-[var(--text-4)]" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Card>

      <div className="flex items-start gap-2 rounded-xl border border-[var(--border)] bg-[var(--panel)]/50 px-4 py-2.5 text-[10px] text-[var(--text-4)]">
        <Network className="mt-0.5 h-3 w-3 shrink-0" />
        <span>
          Circular dependency detection and call-chain traversal run as tenant-scoped Cypher queries.
          External packages only appear when the analyzer resolved an import to an external module.
        </span>
      </div>
    </div>
  )
}
