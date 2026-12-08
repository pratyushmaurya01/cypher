import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { TourStep } from '@/types/insights'

interface TourCardProps {
  step: TourStep
  index: number
  total: number
  onPrev: () => void
  onNext: () => void
  onExit: () => void
}

export function TourCard({ step, index, total, onPrev, onNext, onExit }: TourCardProps) {
  return (
    <div className="pointer-events-auto w-full max-w-[520px] rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)]/95 p-4 shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[11px] font-semibold text-[var(--accent)]">
          Stop {index + 1} of {total}
        </span>
        <button
          type="button"
          onClick={onExit}
          aria-label="Exit tour"
          className="rounded-lg p-1 text-[var(--text-3)] hover:bg-[var(--panel-hover)] hover:text-[var(--text)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <h3 className="mt-1 text-sm font-semibold text-[var(--text)]">{step.title}</h3>
      <p className="mt-1 text-xs leading-relaxed text-[var(--text-2)]">
        {step.narration ?? step.why}
      </p>

      <div className="mt-3 flex items-center justify-between">
        <div className="flex items-center gap-1">
          {Array.from({ length: total }).map((_, i) => (
            <span
              key={i}
              className={cn(
                'h-1.5 rounded-full transition-all',
                i === index ? 'w-4 bg-[var(--accent)]' : 'w-1.5 bg-[var(--border-strong)]',
              )}
            />
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={index === 0}
            onClick={onPrev}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--text-2)] disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>
          <button
            type="button"
            disabled={index >= total - 1}
            onClick={onNext}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-white disabled:opacity-40"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}
