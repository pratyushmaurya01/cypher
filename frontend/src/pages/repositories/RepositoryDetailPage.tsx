import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Box,
  Boxes,
  CheckCircle2,
  Clock3,
  Code2,
  FileCode2,
  FileSearch,
  FolderGit2,
  GitBranch,
  History,
  Layers,
  Network,
  RefreshCw,
  Route,
  Share2,
  Trash2,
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
  Skeleton,
  Tabs,
} from '@/components/ui'
import { PageHeader } from '@/components/page-header'
import { StatCard } from '@/components/stat-card'
import { StatusPill } from '@/components/status-pill'
import { DeleteRepositoryModal } from '@/features/repositories/DeleteRepositoryModal'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { useToast } from '@/contexts/ToastContext'
import {
  useOverview,
  useReanalyzeRepository,
  useDeleteRepository,
  useRepositoryFiles,
  useSnapshots,
} from '@/hooks/queries'
import { getErrorMessage } from '@/lib/api'
import {
  cn,
  formatBytes,
  formatDateTime,
  formatNumber,
  repoDisplayName,
  shortId,
  timeAgo,
} from '@/lib/utils'

type DetailTab = 'overview' | 'snapshots' | 'files'

export function RepositoryDetailPage() {
  const { repositoryId } = useParams<{ repositoryId: string }>()
  const {
    repositories,
    selectedRepositoryId,
    setSelectedRepositoryId,
    isLoading: reposLoading,
    isError: reposError,
    refetch,
  } = useWorkspace()
  const [tab, setTab] = useState<DetailTab>('overview')
  const [fileQuery, setFileQuery] = useState('')
  const [deleteOpen, setDeleteOpen] = useState(false)
  const toast = useToast()
  const navigate = useNavigate()

  const repository = repositories.find((repo) => repo.repository_id === repositoryId) ?? null
  const overview = useOverview(repositoryId)
  const snapshots = useSnapshots(repositoryId)
  const files = useRepositoryFiles(repositoryId)
  const reanalyze = useReanalyzeRepository()
  const remove = useDeleteRepository()

  const filteredFiles = useMemo(() => {
    const value = fileQuery.trim().toLowerCase()
    const list = files.data?.files ?? []
    if (!value) return list
    return list.filter(
      (file) =>
        file.path.toLowerCase().includes(value) ||
        file.module_name.toLowerCase().includes(value),
    )
  }, [files.data, fileQuery])

  const isActive = selectedRepositoryId === repositoryId

  const handleReanalyze = async () => {
    if (!repositoryId) return
    try {
      await reanalyze.mutateAsync(repositoryId)
      toast.success('Re-analysis complete', 'A new snapshot version was created.')
    } catch (err) {
      toast.error('Re-analysis failed', getErrorMessage(err))
    }
  }

  const handleDelete = async () => {
    if (!repositoryId) return
    try {
      await remove.mutateAsync(repositoryId)
      toast.success('Repository deleted', 'Metadata, snapshots and graph entities were removed.')
      setDeleteOpen(false)
      navigate('/app/repositories')
    } catch (err) {
      toast.error('Delete failed', getErrorMessage(err))
    }
  }

  if (reposLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-24 w-full" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-28 w-full" />
          ))}
        </div>
      </div>
    )
  }

  if (reposError) {
    return (
      <ErrorState
        title="Could not load this repository"
        description="The repository registry is unreachable."
        onRetry={() => void refetch()}
      />
    )
  }

  if (!repository) {
    return (
      <div className="space-y-6">
        <Link
          to="/app/repositories"
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-3)] transition-colors hover:text-[var(--text)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All repositories
        </Link>
        <EmptyState
          icon={FolderGit2}
          title="Repository not found"
          description="This repository may have been deleted, or it belongs to another account."
          action={
            <Link to="/app/repositories" className="btn btn-secondary btn-sm">
              Browse repositories
            </Link>
          }
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/app/repositories"
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-3)] transition-colors hover:text-[var(--text)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All repositories
        </Link>
      </div>

      <PageHeader
        eyebrow={`Repository · ${shortId(repository.repository_id)}`}
        icon={FolderGit2}
        title={repoDisplayName(repository.name)}
        description={`Snapshot v${repository.current_version} · created ${timeAgo(repository.created_at)} · updated ${timeAgo(repository.updated_at)}`}
        actions={
          <>
            <StatusPill status={repository.status} />
            {isActive ? (
              <Badge tone="accent" dot>
                Active
              </Badge>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                onClick={() => {
                  setSelectedRepositoryId(repository.repository_id)
                  toast.info('Active repository changed', repoDisplayName(repository.name))
                }}
              >
                Set active
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              loading={reanalyze.isPending}
              onClick={() => void handleReanalyze()}
            >
              Re-analyze
            </Button>
            <Button
              variant="danger"
              size="sm"
              icon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={() => setDeleteOpen(true)}
            >
              Delete
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Graph nodes"
          value={formatNumber(overview.data?.total_nodes)}
          hint={`${formatNumber(overview.data?.total_relationships)} relationships`}
          icon={Network}
          tone="accent"
          loading={overview.isLoading}
        />
        <StatCard
          label="Source files"
          value={formatNumber(overview.data?.total_files)}
          hint={`${formatNumber(overview.data?.total_modules)} modules`}
          icon={FileCode2}
          tone="electric"
          loading={overview.isLoading}
        />
        <StatCard
          label="Classes & functions"
          value={`${formatNumber(overview.data?.total_classes)} / ${formatNumber(overview.data?.total_functions)}`}
          hint={`${formatNumber(overview.data?.total_routes)} routes detected`}
          icon={Box}
          tone="success"
          loading={overview.isLoading}
        />
        <StatCard
          label="External deps"
          value={formatNumber(overview.data?.total_external_dependencies)}
          hint={`${formatNumber(overview.data?.total_imports)} imports`}
          icon={Share2}
          tone="warning"
          loading={overview.isLoading}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card className="overflow-hidden">
          <Tabs
            value={tab}
            onChange={(value) => setTab(value as DetailTab)}
            className="px-3"
            items={[
              { value: 'overview', label: 'Overview', icon: <Layers className="h-3.5 w-3.5" /> },
              {
                value: 'snapshots',
                label: 'Snapshots',
                icon: <History className="h-3.5 w-3.5" />,
                count: snapshots.data?.snapshots.length,
              },
              {
                value: 'files',
                label: 'Files',
                icon: <FolderGit2 className="h-3.5 w-3.5" />,
                count: files.data?.total,
              },
            ]}
          />

          {tab === 'overview' ? (
            <div className="p-5">
              {overview.isError ? (
                <ErrorState
                  compact
                  title="Graph overview unavailable"
                  description={overview.error?.message}
                  onRetry={() => void overview.refetch()}
                />
              ) : overview.isLoading ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {Array.from({ length: 6 }).map((_, index) => (
                    <Skeleton key={index} className="h-16 w-full" />
                  ))}
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {[
                      { label: 'Modules', value: overview.data?.total_modules, icon: FoldersIcon },
                      { label: 'Classes', value: overview.data?.total_classes, icon: Box },
                      { label: 'Functions', value: overview.data?.total_functions, icon: Code2 },
                      { label: 'Import edges', value: overview.data?.total_imports, icon: Share2 },
                      { label: 'Call edges', value: overview.data?.total_calls, icon: Waypoints },
                      { label: 'HTTP routes', value: overview.data?.total_routes, icon: Route },
                    ].map((item) => {
                      const Icon = item.icon
                      return (
                        <div
                          key={item.label}
                          className="flex items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-3 py-2.5"
                        >
                          <span className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--panel)]">
                            <Icon className="h-3.5 w-3.5 text-[var(--text-3)]" />
                          </span>
                          <span className="flex-1 text-[11px] text-[var(--text-3)]">{item.label}</span>
                          <span className="font-mono text-sm font-semibold tabular-nums text-[var(--text)]">
                            {formatNumber(item.value)}
                          </span>
                        </div>
                      )
                    })}
                  </div>

                  <div className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)]/60 p-3.5">
                    <p className="text-[11px] font-semibold text-[var(--text)]">Continue exploring</p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <Link
                        to="/app/explorer"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setSelectedRepositoryId(repository.repository_id)}
                      >
                        <Code2 className="h-3.5 w-3.5" /> Code explorer
                      </Link>
                      <Link
                        to="/app/graph"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setSelectedRepositoryId(repository.repository_id)}
                      >
                        <Network className="h-3.5 w-3.5" /> Knowledge graph
                      </Link>
                      <Link
                        to="/app/dependencies"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setSelectedRepositoryId(repository.repository_id)}
                      >
                        <GitBranch className="h-3.5 w-3.5" /> Dependencies
                      </Link>
                      <Link
                        to="/app/reports"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setSelectedRepositoryId(repository.repository_id)}
                      >
                        <FileSearch className="h-3.5 w-3.5" /> Analysis report
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : null}

          {tab === 'snapshots' ? (
            <div className="p-5">
              {snapshots.isError ? (
                <ErrorState
                  compact
                  title="Could not load snapshots"
                  description={snapshots.error?.message}
                  onRetry={() => void snapshots.refetch()}
                />
              ) : snapshots.isLoading ? (
                <div className="space-y-2">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <Skeleton key={index} className="h-12 w-full" />
                  ))}
                </div>
              ) : !snapshots.data?.snapshots.length ? (
                <EmptyState
                  compact
                  icon={History}
                  title="No snapshots recorded"
                  description="Snapshots are created when a repository is analyzed."
                />
              ) : (
                <div className="space-y-2">
                  {snapshots.data.snapshots.map((snapshot) => (
                    <div
                      key={snapshot.version}
                      className={cn(
                        'flex items-center gap-3 rounded-lg border px-3.5 py-3',
                        snapshot.is_current
                          ? 'border-[var(--border-accent)] bg-[var(--accent-glow-soft)]'
                          : 'border-[var(--border)] bg-[var(--panel-2)]',
                      )}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--panel)] font-mono text-[11px] font-semibold text-[var(--text)]">
                        v{snapshot.version}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 text-xs font-medium text-[var(--text)]">
                          Version {snapshot.version}
                          {snapshot.is_current ? <Badge tone="accent">current</Badge> : null}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[var(--text-4)]">
                          {formatDateTime(snapshot.created_at)} · {snapshot.file_count} files
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {tab === 'files' ? (
            <div>
              <div className="border-b border-[var(--border)] p-3">
                <div className="relative">
                  <FileSearch className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-4)]" />
                  <Input
                    value={fileQuery}
                    onChange={(event) => setFileQuery(event.target.value)}
                    placeholder="Filter files by path or module…"
                    className="h-9 py-0 pl-9 text-xs"
                    aria-label="Filter repository files"
                  />
                </div>
              </div>
              {files.isError ? (
                <div className="p-5">
                  <ErrorState
                    compact
                    title="Could not load files"
                    description={files.error?.message}
                    onRetry={() => void files.refetch()}
                  />
                </div>
              ) : files.isLoading ? (
                <div className="space-y-1.5 p-5">
                  {Array.from({ length: 6 }).map((_, index) => (
                    <Skeleton key={index} className="h-10 w-full" />
                  ))}
                </div>
              ) : filteredFiles.length === 0 ? (
                <div className="p-5">
                  <EmptyState
                    compact
                    icon={FileSearch}
                    title="No files match"
                    description="Try a different path or module filter."
                  />
                </div>
              ) : (
                <div className="max-h-[480px] divide-y divide-[var(--border)] overflow-y-auto">
                  {filteredFiles.map((file) => (
                    <Link
                      key={file.path}
                      to={`/app/explorer?file=${encodeURIComponent(file.path)}`}
                      onClick={() => setSelectedRepositoryId(repository.repository_id)}
                      className="group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--panel-2)]"
                    >
                      <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-4)]" />
                      <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-[var(--text-2)] group-hover:text-[var(--text)]">
                        {file.path}
                      </span>
                      <span className="hidden shrink-0 font-mono text-[10px] text-[var(--text-4)] sm:block">
                        {file.total_lines} lines
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-[var(--text-4)]">
                        {formatBytes(file.size_bytes)}
                      </span>
                      <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--text-4)]" />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Repository details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {[
                { label: 'Repository ID', value: repository.repository_id, mono: true },
                { label: 'Status', value: repository.status },
                { label: 'Current version', value: `v${repository.current_version}` },
                { label: 'Created', value: formatDateTime(repository.created_at) },
                { label: 'Last updated', value: formatDateTime(repository.updated_at) },
                { label: 'Storage path', value: repository.storage_path ?? '—', mono: true },
              ].map((row) => (
                <div key={row.label} className="flex items-start justify-between gap-3">
                  <span className="text-[10.5px] text-[var(--text-4)]">{row.label}</span>
                  <span
                    className={cn(
                      'max-w-[180px] break-all text-right text-[10.5px] font-medium text-[var(--text-2)]',
                      row.mono && 'font-mono',
                    )}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Danger zone</CardTitle>
              <CardDescription>
                Deleting removes metadata, source snapshots and the Neo4j projection.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-start gap-2.5 rounded-lg border border-[var(--danger)]/20 bg-[color-mix(in_srgb,var(--danger)_6%,transparent)] p-3">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]" />
                <div>
                  <p className="text-[11px] font-medium text-[var(--text)]">Irreversible action</p>
                  <p className="mt-1 text-[10px] leading-relaxed text-[var(--text-3)]">
                    This cannot be undone. Re-upload the archive to analyze it again.
                  </p>
                  <Button
                    variant="danger"
                    size="sm"
                    className="mt-3"
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => setDeleteOpen(true)}
                  >
                    Delete repository
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--panel)]/50 px-4 py-3 text-[10px] text-[var(--text-4)]">
            <Clock3 className="h-3.5 w-3.5 shrink-0" />
            <span>
              Re-analysis creates a new snapshot version and re-writes the graph projection for this
              repository.
            </span>
          </div>
        </div>
      </div>

      <DeleteRepositoryModal
        open={deleteOpen}
        name={repoDisplayName(repository.name)}
        loading={remove.isPending}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  )
}

function FoldersIcon(props: React.SVGProps<SVGSVGElement>) {
  return <Boxes {...props} />
}
