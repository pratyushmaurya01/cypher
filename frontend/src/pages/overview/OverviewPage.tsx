import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BrainCircuit,
  Boxes,
  CheckCircle2,
  CircleDot,
  Clock3,
  Code2,
  Database,
  FileCode2,
  FileWarning,
  FolderGit2,
  Gauge,
  GitBranch,
  Layers,
  Network,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  Waypoints,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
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
  PageSkeleton,
  Skeleton,
} from '@/components/ui'
import { PageHeader } from '@/components/page-header'
import { StatCard } from '@/components/stat-card'
import { StatusPill } from '@/components/status-pill'
import { RepoStatusDot } from '@/components/layout/RepoSwitcher'
import { useHealth, useOverview } from '@/hooks/queries'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { formatNumber, repoDisplayName, shortId, timeAgo } from '@/lib/utils'

const ENTITY_COLORS = {
  Modules: '#7c5cff',
  Classes: '#4d9fff',
  Functions: '#3ddc97',
  'External deps': '#ffb84d',
}

const REL_COLORS = ['#7c5cff', '#4d9fff', '#3ddc97', '#ffb84d', '#ff5c7a']

function ChartTooltip({ active, payload, label }: {
  active?: boolean
  payload?: Array<{ name?: string; value?: number; color?: string; payload?: { name?: string } }>
  label?: string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2 shadow-xl">
      <p className="text-[10px] font-medium text-[var(--text-3)]">
        {label ?? payload[0]?.payload?.name ?? payload[0]?.name}
      </p>
      <p className="mt-0.5 font-mono text-xs font-semibold text-[var(--text)]">
        {formatNumber(payload[0]?.value ?? 0)}
      </p>
    </div>
  )
}

export function OverviewPage() {
  const {
    repositories,
    selectedRepository,
    isLoading: reposLoading,
    isError: reposError,
    error,
    refetch,
  } = useWorkspace()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const overviewQuery = useOverview(selectedRepository?.repository_id)
  const healthQuery = useHealth()

  const overview = overviewQuery.data
  const analyzedCount = repositories.filter((repo) => repo.status === 'analyzed').length
  const attention = repositories.filter((repo) => repo.status !== 'analyzed')

  const entityData = useMemo(() => {
    if (!overview) return []
    return [
      { name: 'Modules', value: overview.total_modules, color: ENTITY_COLORS.Modules },
      { name: 'Classes', value: overview.total_classes, color: ENTITY_COLORS.Classes },
      { name: 'Functions', value: overview.total_functions, color: ENTITY_COLORS.Functions },
      {
        name: 'External deps',
        value: overview.total_external_dependencies,
        color: ENTITY_COLORS['External deps'],
      },
    ].filter((item) => item.value > 0)
  }, [overview])

  const relationshipData = useMemo(() => {
    if (!overview) return []
    return [
      { name: 'Calls', value: overview.total_calls },
      { name: 'Imports', value: overview.total_imports },
      { name: 'Inheritance', value: overview.total_inheritance },
      { name: 'Instantiations', value: overview.total_instantiations },
      { name: 'Routes', value: overview.total_routes },
    ].filter((item) => item.value > 0)
  }, [overview])

  const entityTotal = entityData.reduce((sum, item) => sum + item.value, 0)
  const recent = useMemo(
    () =>
      [...repositories]
        .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
        .slice(0, 5),
    [repositories],
  )

  const refreshAll = () => {
    void refetch()
    void overviewQuery.refetch()
    void healthQuery.refetch()
    void queryClient.invalidateQueries({ queryKey: ['graph'] })
  }

  if (reposLoading) {
    return <PageSkeleton />
  }

  if (reposError) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Workspace"
          icon={Gauge}
          title="Overview"
          description="A live view of your repositories, graph projection and analysis health."
        />
        <ErrorState
          title="Could not load your repositories"
          description={error?.message || 'The repository registry is unreachable.'}
          onRetry={refreshAll}
        />
      </div>
    )
  }

  if (repositories.length === 0) {
    return (
      <div className="space-y-7">
        <PageHeader
          eyebrow="Workspace"
          icon={Gauge}
          title="Overview"
          description="A live view of your repositories, graph projection and analysis health."
          actions={
            <Link to="/app/repositories?upload=1" className="btn btn-primary btn-sm">
              <UploadCloud className="h-3.5 w-3.5" />
              Upload repository
            </Link>
          }
        />
        <Card className="relative overflow-hidden">
          <div className="grid-bg absolute inset-0 opacity-50" />
          <div className="relative grid gap-8 p-6 sm:p-10 lg:grid-cols-[1.4fr_1fr] lg:items-center">
            <div>
              <Badge tone="accent">Welcome to CYPHER</Badge>
              <h2 className="mt-4 text-2xl font-semibold tracking-[-0.03em] text-[var(--text)]">
                Turn your first Python repository into a knowledge graph
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--text-2)]">
                Upload a ZIP archive or import a public GitHub repository. CYPHER parses the code
                with Python&apos;s AST, resolves cross-file relationships and stores the result in
                Neo4j. Nothing in the repository is executed.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                <Link to="/app/repositories?upload=1" className="btn btn-primary">
                  <UploadCloud className="h-4 w-4" />
                  Upload ZIP
                </Link>
                <Link to="/app/repositories?github=1" className="btn btn-secondary">
                  <GitBranch className="h-4 w-4" />
                  Import from GitHub
                </Link>
              </div>
            </div>
            <div className="space-y-2.5">
              {[
                { icon: Boxes, title: 'Upload', text: 'Send a .zip archive or a public GitHub URL.' },
                { icon: Network, title: 'Analyze', text: 'AST parsing, symbol resolution and graph ingestion.' },
                { icon: Sparkles, title: 'Explore', text: 'Browse source, dependencies, reports and AI answers.' },
              ].map((step, index) => {
                const Icon = step.icon
                return (
                  <div
                    key={step.title}
                    className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--panel-2)]/80 p-3.5 backdrop-blur"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-accent)] bg-[var(--accent-glow-soft)]">
                      <Icon className="h-4 w-4 text-[var(--accent)]" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-[var(--text)]">
                        {index + 1}. {step.title}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-3)]">{step.text}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace"
        icon={Gauge}
        title="Overview"
        description="A live view of your repositories, graph projection and analysis health."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={refreshAll}
              loading={overviewQuery.isFetching}
            >
              Refresh
            </Button>
            <Link to="/app/repositories?upload=1" className="btn btn-primary btn-sm">
              <Plus className="h-3.5 w-3.5" />
              New analysis
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Repositories"
          value={formatNumber(repositories.length)}
          hint={`${analyzedCount} analyzed · ${repositories.length - analyzedCount} in progress`}
          icon={FolderGit2}
          tone="accent"
          onClick={() => navigate('/app/repositories')}
        />
        <StatCard
          label="Graph nodes"
          value={formatNumber(overview?.total_nodes)}
          hint={
            selectedRepository
              ? `${selectedRepository.name} · v${selectedRepository.current_version}`
              : 'Select a repository'
          }
          icon={Network}
          tone="electric"
          loading={overviewQuery.isLoading}
        />
        <StatCard
          label="Source files"
          value={formatNumber(overview?.total_files)}
          hint={`${formatNumber(overview?.total_modules)} modules indexed`}
          icon={FileCode2}
          tone="success"
          loading={overviewQuery.isLoading}
        />
        <StatCard
          label="Relationships"
          value={formatNumber(overview?.total_relationships)}
          hint={`${formatNumber(overview?.total_calls)} calls · ${formatNumber(overview?.total_imports)} imports`}
          icon={Waypoints}
          tone="warning"
          loading={overviewQuery.isLoading}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.15fr_1fr]">
        <Card>
          <CardHeader
            actions={
              selectedRepository ? (
                <Badge tone="neutral" className="font-mono text-[9.5px]">
                  {shortId(selectedRepository.repository_id)}
                </Badge>
              ) : null
            }
          >
            <CardTitle>Entity distribution</CardTitle>
            <CardDescription>
              {selectedRepository
                ? `Nodes in the current graph projection for ${repoDisplayName(selectedRepository.name)}.`
                : 'Select a repository to inspect its graph.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {overviewQuery.isError ? (
              <ErrorState
                compact
                title="Graph overview unavailable"
                description={overviewQuery.error?.message}
                onRetry={() => void overviewQuery.refetch()}
              />
            ) : overviewQuery.isLoading ? (
              <Skeleton className="h-[248px] w-full" />
            ) : entityData.length === 0 ? (
              <EmptyState
                compact
                icon={Boxes}
                title="No graph entities found"
                description="This repository has not produced any entities yet. Run a re-analysis from the repository page."
              />
            ) : (
              <div className="grid gap-6 sm:grid-cols-[1fr_1.1fr] sm:items-center">
                <div className="relative h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={entityData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={58}
                        outerRadius={82}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {entityData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-[10px] uppercase tracking-[0.08em] text-[var(--text-4)]">
                      Entities
                    </span>
                    <span className="mt-0.5 text-2xl font-semibold tabular-nums text-[var(--text)]">
                      {formatNumber(entityTotal)}
                    </span>
                  </div>
                </div>
                <div className="space-y-2">
                  {entityData.map((item) => {
                    const percent = entityTotal ? Math.round((item.value / entityTotal) * 100) : 0
                    return (
                      <div
                        key={item.name}
                        className="flex items-center gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-3 py-2"
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="flex-1 text-[11px] text-[var(--text-2)]">{item.name}</span>
                        <span className="font-mono text-[11px] font-medium tabular-nums text-[var(--text)]">
                          {formatNumber(item.value)}
                        </span>
                        <span className="w-8 text-right text-[10px] tabular-nums text-[var(--text-4)]">
                          {percent}%
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Relationship coverage</CardTitle>
            <CardDescription>
              Graph edges extracted from the active repository projection.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {overviewQuery.isLoading ? (
              <Skeleton className="h-[240px] w-full" />
            ) : relationshipData.length === 0 ? (
              <EmptyState
                compact
                icon={Waypoints}
                title="No relationships found"
                description="Re-run analysis after uploading a repository with Python source files."
              />
            ) : (
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={relationshipData}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
                    barCategoryGap={14}
                  >
                    <XAxis type="number" hide />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={88}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: 'var(--text-3)', fontSize: 10.5 }}
                    />
                    <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--panel-3)' }} />
                    <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={16}>
                      {relationshipData.map((entry, index) => (
                        <Cell key={entry.name} fill={REL_COLORS[index % REL_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            <div className="mt-2 grid grid-cols-3 gap-2">
              {[
                { label: 'Routes', value: overview?.total_routes ?? 0 },
                { label: 'Classes', value: overview?.total_classes ?? 0 },
                { label: 'Functions', value: overview?.total_functions ?? 0 },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-2 text-center"
                >
                  <p className="text-[10px] text-[var(--text-4)]">{item.label}</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-[var(--text)]">
                    {formatNumber(item.value)}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader
            actions={
              <Link
                to="/app/repositories"
                className="flex items-center gap-1 text-[11px] font-medium text-[var(--text-3)] transition-colors hover:text-[var(--text)]"
              >
                View all
                <ArrowRight className="h-3 w-3" />
              </Link>
            }
          >
            <CardTitle>Recent repositories</CardTitle>
            <CardDescription>Ordered by the latest analysis or update.</CardDescription>
          </CardHeader>
          <div className="divide-y divide-[var(--border)]">
            {recent.map((repo) => (
              <Link
                key={repo.repository_id}
                to={`/app/repositories/${repo.repository_id}`}
                className="group flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-[var(--panel-2)]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--panel-2)]">
                  <FolderGit2 className="h-3.5 w-3.5 text-[var(--text-3)]" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-xs font-medium text-[var(--text)]">
                      {repoDisplayName(repo.name)}
                    </p>
                    <RepoStatusDot status={repo.status} />
                  </div>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[var(--text-4)]">
                    <span className="font-mono">{shortId(repo.repository_id)}</span>
                    <span>·</span>
                    <span>v{repo.current_version}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock3 className="h-2.5 w-2.5" />
                      {timeAgo(repo.updated_at)}
                    </span>
                  </p>
                </div>
                <StatusPill status={repo.status} />
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-4)] transition-colors group-hover:text-[var(--text-2)]" />
              </Link>
            ))}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Workspace health</CardTitle>
              <CardDescription>Live status from the CYPHER API.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {[
                {
                  icon: Server,
                  label: 'API',
                  value: healthQuery.isError
                    ? 'unreachable'
                    : healthQuery.data?.status ?? 'checking…',
                  ok: healthQuery.data?.status === 'ok',
                },
                {
                  icon: Database,
                  label: 'Neo4j',
                  value: healthQuery.isError
                    ? 'unknown'
                    : healthQuery.data?.neo4j ?? 'checking…',
                  ok: healthQuery.data?.neo4j === 'connected',
                },
                {
                  icon: Layers,
                  label: 'Version',
                  value: healthQuery.data?.version ?? '—',
                  ok: true,
                },
                {
                  icon: ShieldCheck,
                  label: 'Authorization',
                  value: 'JWT enforced',
                  ok: true,
                },
              ].map((row) => {
                const Icon = row.icon
                return (
                  <div
                    key={row.label}
                    className="flex items-center gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-3 py-2"
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--text-3)]" />
                    <span className="flex-1 text-[11px] text-[var(--text-3)]">{row.label}</span>
                    <span
                      className={
                        row.ok
                          ? 'font-mono text-[10.5px] font-medium text-[var(--success)]'
                          : 'font-mono text-[10.5px] font-medium text-[var(--warning)]'
                      }
                    >
                      {row.value}
                    </span>
                  </div>
                )
              })}
              <div className="pt-1">
                <p className="flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-3 py-2 text-[10px] leading-relaxed text-[var(--text-4)]">
                  <BrainCircuit className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  AI chat requires GEMINI_API_KEY on the server. When unconfigured, chat returns a
                  clear 503 instead of a fabricated answer.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Analysis attention</CardTitle>
              <CardDescription>Repositories that are not fully analyzed.</CardDescription>
            </CardHeader>
            <CardContent>
              {attention.length === 0 ? (
                <div className="flex items-center gap-2.5 rounded-lg border border-[var(--success)]/20 bg-[color-mix(in_srgb,var(--success)_7%,transparent)] px-3 py-3">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--success)]" />
                  <p className="text-[11px] leading-relaxed text-[var(--text-2)]">
                    All {repositories.length} {repositories.length === 1 ? 'repository is' : 'repositories are'} analyzed.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {attention.slice(0, 3).map((repo) => (
                    <Link
                      key={repo.repository_id}
                      to={`/app/repositories/${repo.repository_id}`}
                      className="flex items-center gap-2.5 rounded-lg border border-[var(--warning)]/20 bg-[color-mix(in_srgb,var(--warning)_6%,transparent)] px-3 py-2 transition-colors hover:border-[var(--warning)]/35"
                    >
                      <FileWarning className="h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
                      <span className="min-w-0 flex-1 truncate text-[11px] text-[var(--text-2)]">
                        {repoDisplayName(repo.name)}
                      </span>
                      <StatusPill status={repo.status} />
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Continue exploring</CardTitle>
          <CardDescription>
            Jump into the active repository across CYPHER&apos;s analysis surfaces.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              icon: Code2,
              title: 'Code Explorer',
              description: 'Read source files and symbols',
              to: '/app/explorer',
            },
            {
              icon: Network,
              title: 'Knowledge Graph',
              description: 'Walk entities and relationships',
              to: '/app/graph',
            },
            {
              icon: GitBranch,
              title: 'Dependencies',
              description: 'Imports, cycles and externals',
              to: '/app/dependencies',
            },
            {
              icon: BrainCircuit,
              title: 'AI Code Chat',
              description: 'Ask a grounded question',
              to: '/app/chat',
            },
          ].map((item) => {
            const Icon = item.icon
            return (
              <Link
                key={item.to}
                to={item.to}
                className="group flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--panel-2)] p-3.5 transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--panel-3)]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--panel)]">
                  <Icon className="h-4 w-4 text-[var(--accent)]" />
                </span>
                <div className="min-w-0">
                  <p className="flex items-center gap-1 text-xs font-semibold text-[var(--text)]">
                    {item.title}
                    <ArrowUpRight className="h-3 w-3 text-[var(--text-4)] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-[var(--text-3)]">{item.description}</p>
                </div>
              </Link>
            )
          })}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--panel)]/50 px-4 py-3 text-[10.5px] text-[var(--text-4)]">
        <span className="inline-flex items-center gap-2">
          <Activity className="h-3.5 w-3.5" />
          Counts are derived from Neo4j at request time. Last refreshed{' '}
          {overviewQuery.dataUpdatedAt
            ? timeAgo(new Date(overviewQuery.dataUpdatedAt).toISOString())
            : '—'}
          .
        </span>
        <span className="inline-flex items-center gap-2">
          <CircleDot className="h-3 w-3" />
          Active repo: {selectedRepository ? repoDisplayName(selectedRepository.name) : 'none'}
        </span>
      </div>
    </div>
  )
}
