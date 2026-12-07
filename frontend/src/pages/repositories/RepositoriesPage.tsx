import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  ArrowUpRight,
  Clock3,
  FolderGit2,
  FolderPlus,
  GitBranch,
  Layers,
  RefreshCw,
  Search,
  SlidersHorizontal,
  UploadCloud,
} from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  PageSkeleton,
  SegmentedControl,
} from '@/components/ui'
import { PageHeader } from '@/components/page-header'
import { StatusPill } from '@/components/status-pill'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { useToast } from '@/contexts/ToastContext'
import { UploadRepositoryModal } from '@/features/repositories/UploadRepositoryModal'
import { GithubImportModal } from '@/features/repositories/GithubImportModal'
import { useReanalyzeRepository } from '@/hooks/queries'
import type { AnalysisResponse, Repository } from '@/types'
import { getErrorMessage } from '@/lib/api'
import { cn, repoDisplayName, shortId, timeAgo } from '@/lib/utils'

type StatusFilter = 'all' | 'analyzed' | 'processing' | 'failed'

function RepositoryCard({
  repo,
  active,
  onSelect,
  onReanalyze,
  reanalyzing,
}: {
  repo: Repository
  active: boolean
  onSelect: () => void
  onReanalyze: () => void
  reanalyzing: boolean
}) {
  return (
    <Card className={cn('card-hover group relative flex flex-col', active && 'border-[var(--border-accent)]')}>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--panel-2)]">
            <FolderGit2 className="h-4 w-4 text-[var(--text-3)]" />
          </span>
          <div className="min-w-0 flex-1">
            <Link
              to={`/app/repositories/${repo.repository_id}`}
              className="block truncate text-[13px] font-semibold text-[var(--text)] hover:text-[var(--accent)]"
              title={repo.name}
            >
              {repoDisplayName(repo.name)}
            </Link>
            <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-[var(--text-4)]">
              {shortId(repo.repository_id)}
              {active ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-glow-soft)] px-1.5 py-0.5 font-sans text-[9px] font-semibold text-[var(--accent)]">
                  active
                </span>
              ) : null}
            </p>
          </div>
          <StatusPill status={repo.status} />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-2">
            <p className="text-[9.5px] uppercase tracking-[0.06em] text-[var(--text-4)]">Snapshot</p>
            <p className="mt-0.5 font-mono text-xs font-semibold text-[var(--text)]">
              v{repo.current_version}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-2">
            <p className="text-[9.5px] uppercase tracking-[0.06em] text-[var(--text-4)]">Updated</p>
            <p className="mt-0.5 truncate text-[11px] font-medium text-[var(--text)]">
              {timeAgo(repo.updated_at)}
            </p>
          </div>
        </div>

        <p className="mt-3 flex items-center gap-1.5 text-[10px] text-[var(--text-4)]">
          <Clock3 className="h-2.5 w-2.5" />
          Created {timeAgo(repo.created_at)}
        </p>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] px-3 py-2">
        <button
          type="button"
          onClick={onReanalyze}
          disabled={reanalyzing}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[10.5px] font-medium text-[var(--text-3)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text)] disabled:opacity-50"
        >
          <RefreshCw className={cn('h-3 w-3', reanalyzing && 'animate-spin')} />
          {reanalyzing ? 'Analyzing…' : 'Re-analyze'}
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onSelect}
            className="rounded-md px-2 py-1 text-[10.5px] font-medium text-[var(--text-3)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text)]"
          >
            Set active
          </button>
          <Link
            to={`/app/repositories/${repo.repository_id}`}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10.5px] font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent-glow-soft)]"
          >
            Open
            <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
      </div>
    </Card>
  )
}

export function RepositoriesPage() {
  const {
    repositories,
    selectedRepositoryId,
    setSelectedRepositoryId,
    isLoading,
    isError,
    error,
    refetch,
  } = useWorkspace()
  const [searchParams, setSearchParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [sort, setSort] = useState<'updated' | 'name'>('updated')
  const [uploadOpen, setUploadOpen] = useState(false)
  const [githubOpen, setGithubOpen] = useState(false)
  const reanalyze = useReanalyzeRepository()
  const toast = useToast()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  useEffect(() => {
    if (searchParams.get('upload') === '1') {
      setUploadOpen(true)
      const next = new URLSearchParams(searchParams)
      next.delete('upload')
      setSearchParams(next, { replace: true })
    } else if (searchParams.get('github') === '1') {
      setGithubOpen(true)
      const next = new URLSearchParams(searchParams)
      next.delete('github')
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const filtered = useMemo(() => {
    const value = query.trim().toLowerCase()
    const list = repositories.filter((repo) => {
      const matchesQuery =
        !value ||
        repo.name.toLowerCase().includes(value) ||
        repo.repository_id.toLowerCase().includes(value)
      const matchesStatus = status === 'all' || repo.status === status
      return matchesQuery && matchesStatus
    })
    return [...list].sort((a, b) =>
      sort === 'name'
        ? a.name.localeCompare(b.name)
        : new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
    )
  }, [repositories, query, status, sort])

  const onUploaded = (result: AnalysisResponse) => {
    setSelectedRepositoryId(result.repository_id)
    toast.success('Analysis complete', `${result.name} was analyzed and added to your workspace.`)
    navigate(`/app/repositories/${result.repository_id}`)
  }

  const onReanalyze = async (repo: Repository) => {
    try {
      await reanalyze.mutateAsync(repo.repository_id)
      toast.success('Re-analysis complete', `${repoDisplayName(repo.name)} was re-analyzed.`)
    } catch (err) {
      toast.error('Re-analysis failed', getErrorMessage(err))
    }
  }

  const analyzedCount = repositories.filter((repo) => repo.status === 'analyzed').length

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace"
        icon={FolderGit2}
        title="Repositories"
        description="Upload, import and manage the Python codebases in your workspace. Every analysis is versioned and isolated to your account."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={<GitBranch className="h-3.5 w-3.5" />}
              onClick={() => setGithubOpen(true)}
            >
              Import GitHub
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={<UploadCloud className="h-3.5 w-3.5" />}
              onClick={() => setUploadOpen(true)}
            >
              Upload ZIP
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-4)]" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search repositories…"
              className="h-9 py-0 pl-9 text-xs"
              aria-label="Search repositories"
            />
          </div>
          <SegmentedControl
            value={status}
            onChange={setStatus}
            size="sm"
            options={[
              { value: 'all', label: `All ${repositories.length}` },
              { value: 'analyzed', label: `Analyzed ${analyzedCount}` },
              { value: 'processing', label: 'Processing' },
              { value: 'failed', label: 'Failed' },
            ]}
          />
          <SegmentedControl
            value={sort}
            onChange={setSort}
            size="sm"
            options={[
              { value: 'updated', label: 'Recent' },
              { value: 'name', label: 'Name' },
            ]}
          />
        </div>
        <Button
          variant="ghost"
          size="sm"
          icon={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={() => void refetch()}
        >
          Refresh
        </Button>
      </div>

      {isLoading ? (
        <PageSkeleton />
      ) : isError ? (
        <ErrorState
          title="Could not load repositories"
          description={error?.message}
          onRetry={() => void refetch()}
        />
      ) : repositories.length === 0 ? (
        <EmptyState
          icon={FolderPlus}
          title="No repositories yet"
          description="Upload a ZIP archive or import a public GitHub repository. CYPHER will parse it with Python's AST and build a queryable graph."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                variant="primary"
                size="sm"
                icon={<UploadCloud className="h-3.5 w-3.5" />}
                onClick={() => setUploadOpen(true)}
              >
                Upload ZIP
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={<GitBranch className="h-3.5 w-3.5" />}
                onClick={() => setGithubOpen(true)}
              >
                Import from GitHub
              </Button>
            </div>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={SlidersHorizontal}
          title="No repositories match your filters"
          description="Adjust your search or status filter to see more repositories."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setQuery('')
                setStatus('all')
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <>
          <div className="flex items-center justify-between px-1 text-[11px] text-[var(--text-4)]">
            <span className="inline-flex items-center gap-1.5">
              <Layers className="h-3 w-3" />
              Showing {filtered.length} of {repositories.length}
            </span>
            <Badge tone="neutral">{analyzedCount} analyzed</Badge>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((repo) => (
              <RepositoryCard
                key={repo.repository_id}
                repo={repo}
                active={repo.repository_id === selectedRepositoryId}
                onSelect={() => {
                  setSelectedRepositoryId(repo.repository_id)
                  toast.info('Active repository changed', repoDisplayName(repo.name))
                }}
                onReanalyze={() => void onReanalyze(repo)}
                reanalyzing={
                  reanalyze.isPending && reanalyze.variables === repo.repository_id
                }
              />
            ))}
          </div>
        </>
      )}

      <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--panel)]/50 px-4 py-3 text-[10.5px] leading-relaxed text-[var(--text-4)]">
        <FolderGit2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <p>
          Uploads are capped at 50 MB and require a .zip archive. Re-analyzing an existing repository
          creates a new immutable snapshot version while preserving earlier snapshots. Deleting a
          repository removes its metadata and Neo4j projection.
        </p>
      </div>

      <UploadRepositoryModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onSuccess={onUploaded}
      />
      <GithubImportModal
        open={githubOpen}
        onClose={() => setGithubOpen(false)}
        onSuccess={onUploaded}
      />
    </div>
  )
}
