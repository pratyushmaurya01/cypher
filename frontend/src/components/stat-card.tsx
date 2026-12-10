import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui'

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'accent',
  loading,
  className,
  onClick,
}: {
  label: string
  value: React.ReactNode
  hint?: React.ReactNode
  icon: LucideIcon
  tone?: 'accent' | 'electric' | 'success' | 'warning' | 'danger' | 'neutral'
  loading?: boolean
  className?: string
  onClick?: () => void
}) {
  const tones = {
    accent: 'text-[var(--accent)] bg-[var(--accent-glow-soft)] border-[var(--border-accent)]',
    electric: 'text-[var(--accent-2)] bg-[var(--accent-glow-soft)] border-[var(--border-accent)]',
    success: 'text-[var(--success)] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] border-[color-mix(in_srgb,var(--success)_28%,transparent)]',
    warning: 'text-[var(--warning)] bg-[color-mix(in_srgb,var(--warning)_10%,transparent)] border-[color-mix(in_srgb,var(--warning)_28%,transparent)]',
    danger: 'text-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] border-[color-mix(in_srgb,var(--danger)_28%,transparent)]',
    neutral: 'text-[var(--text-2)] bg-[var(--panel-3)] border-[var(--border)]',
  }

  const Wrapper = onClick ? 'button' : 'div'

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'card group relative overflow-hidden p-4 text-left',
        onClick && 'card-hover cursor-pointer',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-4)]">
          {label}
        </p>
        <span className={cn('flex h-7 w-7 items-center justify-center rounded-lg border', tones[tone])}>
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-7 w-16" />
      ) : (
        <p className="mt-2.5 text-[26px] font-semibold leading-none tracking-[-0.03em] text-[var(--text)] tabular-nums">
          {value}
        </p>
      )}
      {hint ? (
        loading ? (
          <Skeleton className="mt-3 h-2.5 w-24" />
        ) : (
          <div className="mt-2.5 text-[10.5px] text-[var(--text-4)]">{hint}</div>
        )
      ) : null}
      <div className="pointer-events-none absolute -bottom-8 -right-8 h-20 w-20 rounded-full bg-[var(--accent-glow-soft)] opacity-0 blur-2xl transition-opacity group-hover:opacity-100" />
    </Wrapper>
  )
}
