import { Code2, GitBranch } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { AccessRoute } from '@/types/insights'

interface EvidencePanelProps {
  route: AccessRoute | null
  onOpenSource: (filePath: string, line?: number) => void
}

export function EvidencePanel({ route, onOpenSource }: EvidencePanelProps) {
  const navigate = useNavigate()

  if (!route) {
    return (
      <aside className="flex h-full w-80 shrink-0 items-center justify-center border-l border-[var(--border)] bg-[var(--panel)] p-6 text-center text-xs text-[var(--text-3)]">
        Select a route row to inspect its access control evidence.
      </aside>
    )
  }

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-[var(--border)] bg-[var(--panel)] overflow-y-auto p-4 space-y-4">
      <div>
        <div className="flex items-center gap-2">
          <span className="rounded bg-[var(--accent-glow-soft)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent)]">
            {route.method}
          </span>
          <span className="rounded bg-[var(--panel-3)] px-1.5 py-0.5 text-[10px] text-[var(--text-3)]">
            {route.confidence}
          </span>
        </div>
        <p className="mt-1.5 font-mono text-xs font-semibold text-[var(--text)]">{route.path}</p>
      </div>

      <div>
        <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-4)]">
          Evidence
        </h3>
        <div className="space-y-2">
          {route.evidence.map((ev, i) => (
            <button
              key={i}
              type="button"
              onClick={() => ev.file_path && onOpenSource(ev.file_path, ev.line)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-2.5 text-left hover:border-[var(--border-accent)]"
            >
              <p className="font-mono text-[11px] text-[var(--text)]">{ev.detail}</p>
              {ev.file_path && (
                <p className="mt-0.5 font-mono text-[10px] text-[var(--text-3)]">
                  {ev.file_path}
                  {ev.line ? `:${ev.line}` : ''}
                </p>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2 pt-2 border-t border-[var(--border)]">
        {route.evidence[0]?.file_path && (
          <button
            type="button"
            onClick={() => onOpenSource(route.evidence[0].file_path!, route.evidence[0].line)}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--panel-2)] px-3 py-2 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel-hover)]"
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>Open source in Monaco</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => navigate(`/app/flow/${encodeURIComponent(route.route_id)}`)}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-medium text-white hover:opacity-90"
        >
          <GitBranch className="h-3.5 w-3.5" />
          <span>Trace in Request flow</span>
        </button>
      </div>
    </aside>
  )
}
