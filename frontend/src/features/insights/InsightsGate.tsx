import type { ReactNode } from 'react'
import { Loader2, FolderGit2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui'
import { getErrorMessage } from '@/lib/api'
import { getNotReadyStage, isInsightsNotReady } from '@/lib/insightsApi'
import { useInsightsStatus } from '@/hooks/insightsQueries'

interface InsightsGateProps {
  repositoryId: string | null
  isLoading: boolean
  error: unknown
  onRetry?: () => void
  children: ReactNode
}

export function InsightsGate({
  repositoryId,
  isLoading,
  error,
  onRetry,
  children,
}: InsightsGateProps) {
  const notReady = isInsightsNotReady(error)
  const { data: status } = useInsightsStatus(repositoryId, notReady)

  if (!repositoryId && !isLoading) {
    return (
      <div className="p-8">
        <EmptyState
          icon={FolderGit2}
          title="No repository selected"
          description="Select or upload a repository to open the Visualizer."
          action={
            <Link
              to="/app/repositories"
              className="inline-flex items-center rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-[var(--on-accent)] hover:opacity-90"
            >
              Go to Repositories
            </Link>
          }
        />
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      </div>
    )
  }

  if (notReady) {
    const stage = status?.stage_running ?? getNotReadyStage(error)
    const pct = status?.progress != null ? Math.round(status.progress * 100) : null
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center p-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--border-accent)] bg-[var(--accent-glow-soft)] mb-4">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--accent)]" />
        </div>
        <h2 className="text-base font-semibold text-[var(--text)]">Building repository insights…</h2>
        <p className="mt-1 text-xs text-[var(--text-3)]">
          Current stage: <span className="font-mono text-[var(--text-2)]">{stage}</span>
          {pct != null ? ` (${pct}%)` : ''}
        </p>
        <p className="mt-2 text-[11px] text-[var(--text-4)]">Polling every 3 seconds</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-6">
        <ErrorState
          title="Could not load insights"
          description={getErrorMessage(error)}
          onRetry={onRetry}
        />
      </div>
    )
  }

  return <>{children}</>
}
