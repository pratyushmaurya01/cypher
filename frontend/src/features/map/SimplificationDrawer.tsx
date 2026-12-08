import { useEffect } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSimplification } from '@/hooks/insightsQueries'
import type { SimplificationRule, SimplificationVerdict } from '@/types/insights'

interface SimplificationDrawerProps {
  repositoryId: string | null
  open: boolean
  onClose: () => void
  onFlashRule?: (rule: SimplificationRule) => void
}

const VERDICT_STYLE: Record<SimplificationVerdict, string> = {
  keep: 'bg-[var(--success)]/15 text-[var(--success)] border-[var(--success)]/30',
  collapse: 'bg-[var(--warning)]/15 text-[var(--warning)] border-[var(--warning)]/30',
  merge: 'bg-[var(--warning)]/15 text-[var(--warning)] border-[var(--warning)]/30',
  drop: 'bg-[var(--danger)]/15 text-[var(--danger)] border-[var(--danger)]/30',
}

export function SimplificationDrawer({
  repositoryId,
  open,
  onClose,
  onFlashRule,
}: SimplificationDrawerProps) {
  const { data } = useSimplification(repositoryId, open)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Why is this map so small?"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-[760px] flex-col border-l border-[var(--border-strong)] bg-[var(--panel)] overflow-y-auto p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text)]">Why is this map so small?</h2>
            <p className="text-xs text-[var(--text-3)]">
              Noise filtering and importance scoring keep the architecture readable.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close simplification drawer"
            className="rounded-lg p-1.5 text-[var(--text-3)] hover:bg-[var(--panel-hover)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {data && (
          <div className="mt-5 space-y-6">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--panel-2)] p-3">
                <p className="text-[11px] text-[var(--text-3)]">Raw graph</p>
                <p className="mt-1 font-mono text-lg font-semibold text-[var(--text)]">
                  {data.raw.nodes} nodes · {data.raw.edges} edges
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--panel-2)] p-3">
                <p className="text-[11px] text-[var(--text-3)]">Edges removed</p>
                <p className="mt-1 font-mono text-lg font-semibold text-[var(--warning)]">
                  {data.raw.edges - data.visible.edges}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--panel-2)] p-3">
                <p className="text-[11px] text-[var(--text-3)]">Visible map</p>
                <p className="mt-1 font-mono text-lg font-semibold text-[var(--success)]">
                  {data.visible.nodes} cards · {data.visible.edges} edges
                </p>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-3)]">
                Entity rules
              </h3>
              <div className="space-y-2">
                {data.entities.map((rule) => (
                  <button
                    key={rule.rule}
                    type="button"
                    onClick={() => onFlashRule?.(rule)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--panel-2)] px-3.5 py-2.5 text-left hover:border-[var(--border-strong)]"
                  >
                    <div>
                      <p className="text-xs font-medium text-[var(--text)]">{rule.title}</p>
                      <p className="text-[11px] text-[var(--text-3)]">{rule.description}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-xs text-[var(--text-2)]">{rule.count}</span>
                      <span
                        className={cn(
                          'rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase',
                          VERDICT_STYLE[rule.verdict],
                        )}
                      >
                        {rule.verdict}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-3)]">
                Relation rules
              </h3>
              <div className="space-y-2">
                {data.relations.map((rule) => (
                  <button
                    key={rule.rule}
                    type="button"
                    onClick={() => onFlashRule?.(rule)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--panel-2)] px-3.5 py-2.5 text-left hover:border-[var(--border-strong)]"
                  >
                    <div>
                      <p className="text-xs font-medium text-[var(--text)]">{rule.title}</p>
                      <p className="text-[11px] text-[var(--text-3)]">{rule.description}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-xs text-[var(--text-2)]">{rule.count}</span>
                      <span
                        className={cn(
                          'rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase',
                          VERDICT_STYLE[rule.verdict],
                        )}
                      >
                        {rule.verdict}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[#04050a] p-3.5">
              <p className="text-[10px] uppercase tracking-wider text-[var(--text-4)]">
                Importance score formula (threshold {data.threshold})
              </p>
              <code className="mt-1 block font-mono text-xs text-[var(--accent)]">
                {data.score_formula}
              </code>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {['Layers', 'Files', 'Functions', 'Raw graph'].map((lvl) => (
                <div
                  key={lvl}
                  className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-2.5 text-center"
                >
                  <p className="text-xs font-medium text-[var(--text)]">{lvl}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
