import { useEffect, useState } from 'react'
import { Check, Play } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { FlowStep } from '@/types/insights'

interface JourneyStepperProps {
  steps: FlowStep[]
  onOpenStepSource: (filePath: string, startLine?: number) => void
}

export function JourneyStepper({ steps, onOpenStepSource }: JourneyStepperProps) {
  const [replayIndex, setReplayIndex] = useState<number | null>(null)

  useEffect(() => {
    if (replayIndex === null) return
    if (replayIndex >= steps.length) {
      const t = window.setTimeout(() => setReplayIndex(null), 600)
      return () => window.clearTimeout(t)
    }
    const t = window.setTimeout(() => setReplayIndex((i) => (i === null ? null : i + 1)), 400)
    return () => window.clearTimeout(t)
  }, [replayIndex, steps.length])

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[var(--text)]">Request journey</h2>
        <button
          type="button"
          onClick={() => setReplayIndex(0)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
        >
          <Play className="h-3.5 w-3.5" />
          <span>Replay</span>
        </button>
      </div>

      <div className="relative pl-6 space-y-3">
        <div
          className="absolute left-2.5 top-3 bottom-3 w-0.5 bg-[var(--border-strong)]"
          aria-hidden="true"
        />
        {steps.map((step, idx) => {
          const isActive = replayIndex === idx
          const isDone = replayIndex !== null && idx < replayIndex
          const clickable = Boolean(step.file_path)

          return (
            <div key={step.index} className="relative flex items-start gap-3">
              <div
                className={cn(
                  'absolute -left-6 mt-2.5 flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-mono font-semibold transition-colors',
                  isDone
                    ? 'border-[var(--success)] bg-[var(--success)] text-black'
                    : isActive
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--border-strong)] bg-[var(--panel-2)] text-[var(--text-3)]',
                )}
              >
                {isDone ? <Check className="h-3 w-3" /> : idx + 1}
              </div>

              <button
                type="button"
                disabled={!clickable}
                onClick={() => step.file_path && onOpenStepSource(step.file_path, step.start_line)}
                className={cn(
                  'w-full rounded-xl border p-3.5 text-left transition-all',
                  isActive
                    ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/40 bg-[var(--panel-2)]'
                    : 'border-[var(--border)] bg-[var(--panel-2)]',
                  clickable ? 'hover:border-[var(--border-strong)] cursor-pointer' : 'cursor-default',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[var(--text)]">
                    {step.title}
                  </span>
                  <span className="rounded bg-[var(--panel-3)] px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-[var(--text-3)]">
                    {step.kind}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-2)]">{step.description}</p>
                {step.file_path && (
                  <p className="mt-1.5 font-mono text-[10px] text-[var(--text-4)]">
                    {step.file_path}
                    {step.start_line ? `:${step.start_line}` : ''}
                  </p>
                )}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
