import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Check,
  ChevronsUpDown,
  FolderGit2,
  Plus,
  Search,
  Settings2,
} from 'lucide-react'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { cn, repoDisplayName, shortId, timeAgo } from '@/lib/utils'
import { Badge } from '@/components/ui'

export function RepoStatusDot({ status }: { status: string }) {
  const tone =
    status === 'analyzed'
      ? 'bg-[var(--success)]'
      : status === 'failed'
        ? 'bg-[var(--danger)]'
        : 'bg-[var(--warning)]'
  return <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', tone)} />
}

export function RepoSwitcher({ compact }: { compact?: boolean }) {
  const { repositories, selectedRepository, setSelectedRepositoryId, isLoading } =
    useWorkspace()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!open) return
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const filtered = useMemo(() => {
    const value = query.trim().toLowerCase()
    const sorted = [...repositories].sort(
      (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
    )
    if (!value) return sorted
    return sorted.filter(
      (repo) =>
        repo.name.toLowerCase().includes(value) ||
        repo.repository_id.toLowerCase().includes(value),
    )
  }, [repositories, query])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={selectedRepository ? selectedRepository.name : 'Select repository'}
        className={cn(
          'flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--panel-2)] text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--panel-3)]',
          compact ? 'h-8 w-8 justify-center p-0' : 'h-9 min-w-[188px] max-w-[248px] px-2.5',
        )}
      >
        <FolderGit2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-3)]" />
        {!compact ? (
          <>
            <span className="min-w-0 flex-1 truncate text-xs font-medium text-[var(--text)]">
              {isLoading
                ? 'Loading…'
                : selectedRepository
                  ? repoDisplayName(selectedRepository.name)
                  : 'No repository'}
            </span>
            {selectedRepository ? <RepoStatusDot status={selectedRepository.status} /> : null}
            <ChevronsUpDown className="h-3 w-3 shrink-0 text-[var(--text-4)]" />
          </>
        ) : null}
      </button>

      {open ? (
        <div className="animate-scale-in absolute right-0 z-50 mt-2 w-[min(92vw,360px)] origin-top-right overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--panel)] shadow-2xl">
          <div className="border-b border-[var(--border)] p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-4)]" />
              <input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Find a repository…"
                className="input h-8 py-0 pl-8 text-xs"
              />
            </div>
          </div>
          <div className="max-h-[320px] overflow-y-auto p-1.5" role="listbox">
            {filtered.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-[var(--text-3)]">
                {repositories.length === 0
                  ? 'No repositories in this workspace yet.'
                  : 'No repositories match your search.'}
              </p>
            ) : (
              filtered.map((repo) => {
                const active = repo.repository_id === selectedRepository?.repository_id
                return (
                  <button
                    key={repo.repository_id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      setSelectedRepositoryId(repo.repository_id)
                      setOpen(false)
                      setQuery('')
                    }}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors',
                      active
                        ? 'bg-[var(--accent-glow-soft)] text-[var(--text)]'
                        : 'text-[var(--text-2)] hover:bg-[var(--panel-3)] hover:text-[var(--text)]',
                    )}
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--panel-3)]">
                      <FolderGit2 className="h-3.5 w-3.5 text-[var(--text-3)]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-medium">
                          {repoDisplayName(repo.name)}
                        </span>
                        {active ? <Check className="h-3 w-3 shrink-0 text-[var(--accent)]" /> : null}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[var(--text-4)]">
                        <span className="font-mono">{shortId(repo.repository_id)}</span>
                        <span>·</span>
                        <span>{timeAgo(repo.updated_at)}</span>
                      </span>
                    </span>
                    <Badge
                      tone={repo.status === 'analyzed' ? 'success' : 'warning'}
                      dot
                      className="shrink-0 text-[10px]"
                    >
                      {repo.status}
                    </Badge>
                  </button>
                )
              })
            )}
          </div>
          <div className="border-t border-[var(--border)] p-1.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                navigate('/app/repositories?upload=1')
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--text-2)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text)]"
            >
              <Plus className="h-3.5 w-3.5" />
              Upload a repository
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                navigate('/app/repositories')
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--text-2)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text)]"
            >
              <Settings2 className="h-3.5 w-3.5" />
              Manage repositories
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
