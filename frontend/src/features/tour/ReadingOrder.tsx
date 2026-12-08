import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { TourStep } from '@/types/insights'

interface ReadingOrderProps {
  steps: TourStep[]
  currentIndex: number
  onSelect: (index: number) => void
}

export function ReadingOrder({ steps, currentIndex, onSelect }: ReadingOrderProps) {
  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-l border-[var(--border)] bg-[var(--panel)] overflow-y-auto p-4">
      <h3 className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-4)]">
        Reading order
      </h3>
      <div className="space-y-1.5">
        {steps.map((s, idx) => {
          const active = idx === currentIndex
          const done = idx < currentIndex
          return (
            <button
              key={s.order}
              type="button"
              onClick={() => onSelect(idx)}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors',
                active
                  ? 'border-[var(--border-accent)] bg-[var(--accent-glow-soft)] text-[var(--text)]'
                  : 'border-transparent text-[var(--text-2)] hover:bg-[var(--panel-hover)]',
              )}
            >
              <span
                className={cn(
                  'flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-semibold',
                  done
                    ? 'bg-[var(--success)]/20 text-[var(--success)]'
                    : active
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-[var(--panel-3)] text-[var(--text-3)]',
                )}
              >
                {done ? <Check className="h-3 w-3" /> : idx + 1}
              </span>
              <span className="truncate">{s.title}</span>
            </button>
          )
        })}
      </div>
    </aside>
  )
}
