import { cn } from '@/lib/utils'

export function Progress({
  value,
  className,
  tone = 'accent',
  showLabel,
}: {
  value: number
  className?: string
  tone?: 'accent' | 'success' | 'warning' | 'danger'
  showLabel?: boolean
}) {
  const clamped = Math.max(0, Math.min(100, value))
  const colors = {
    accent: 'bg-[var(--accent)]',
    success: 'bg-[var(--success)]',
    warning: 'bg-[var(--warning)]',
    danger: 'bg-[var(--danger)]',
  }
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--panel-3)]">
        <div
          className={cn('h-full rounded-full transition-[width] duration-500', colors[tone])}
          style={{ width: `${clamped}%` }}
        />
      </div>
      {showLabel ? (
        <span className="w-8 text-right text-[10px] font-medium tabular-nums text-[var(--text-3)]">
          {clamped}%
        </span>
      ) : null}
    </div>
  )
}
