import { AlertCircle, ArrowRight, Loader2, RefreshCw, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { Button } from './button'

export function Spinner({
  className,
  label,
}: {
  className?: string
  label?: string
}) {
  return (
    <span className="inline-flex items-center gap-2 text-[var(--text-3)]">
      <Loader2 className={cn('h-4 w-4 animate-spin', className)} />
      {label ? <span className="text-xs">{label}</span> : null}
    </span>
  )
}

export function FullPageLoader({ label = 'Loading workspace…' }: { label?: string }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
      <div className="relative flex h-12 w-12 items-center justify-center">
        <div className="absolute inset-0 rounded-full border border-[var(--border)]" />
        <div className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-[var(--accent)]" />
        <div className="h-2 w-2 rounded-full bg-[var(--accent)]" />
      </div>
      <p className="text-xs font-medium text-[var(--text-3)]">{label}</p>
    </div>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  compact,
}: {
  icon: LucideIcon
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
  compact?: boolean
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--panel)]/40 px-6 text-center',
        compact ? 'py-10' : 'py-16',
        className,
      )}
    >
      <div className="relative mb-4">
        <div className="absolute inset-0 rounded-xl bg-[var(--accent-glow)] blur-xl" />
        <div className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--panel-2)]">
          <Icon className="h-5 w-5 text-[var(--text-2)]" />
        </div>
      </div>
      <h3 className="text-sm font-semibold text-[var(--text)]">{title}</h3>
      {description ? (
        <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--text-3)]">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  )
}

export function ErrorState({
  title = 'Something went wrong',
  description,
  onRetry,
  className,
  compact,
}: {
  title?: string
  description?: string
  onRetry?: () => void
  className?: string
  compact?: boolean
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-[var(--danger)]/20 bg-[color-mix(in_srgb,var(--danger)_5%,transparent)] px-6 text-center',
        compact ? 'py-10' : 'py-16',
        className,
      )}
    >
      <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--danger)]/25 bg-[color-mix(in_srgb,var(--danger)_10%,transparent)]">
        <AlertCircle className="h-5 w-5 text-[var(--danger)]" />
      </div>
      <h3 className="text-sm font-semibold text-[var(--text)]">{title}</h3>
      {description ? (
        <p className="mt-1.5 max-w-md whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-3)]">
          {description}
        </p>
      ) : null}
      {onRetry ? (
        <Button
          variant="secondary"
          size="sm"
          className="mt-5"
          icon={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={onRetry}
        >
          Try again
        </Button>
      ) : null}
    </div>
  )
}

export function InlineError({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-[var(--danger)]/25 bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-3 py-2.5 text-xs text-[var(--danger)]">
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span className="flex-1 whitespace-pre-wrap leading-relaxed">{message}</span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="font-semibold underline-offset-2 hover:underline"
        >
          Retry
        </button>
      ) : null}
    </div>
  )
}

export function NoRepositoryState({
  title = 'No repository selected',
  description = 'Choose a repository from the workspace switcher, or upload a Python codebase to get started.',
  actionLabel,
  actionTo,
  onAction,
  icon,
}: {
  title?: string
  description?: string
  actionLabel?: string
  actionTo?: string
  onAction?: () => void
  icon?: LucideIcon
}) {
  return (
    <EmptyState
      icon={icon ?? AlertCircle}
      title={title}
      description={description}
      action={
        actionTo ? (
          <Link to={actionTo} className="btn btn-primary btn-sm">
            {actionLabel ?? 'Browse repositories'}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        ) : onAction ? (
          <Button variant="primary" size="sm" onClick={onAction}>
            {actionLabel ?? 'Continue'}
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        ) : undefined
      }
    />
  )
}
