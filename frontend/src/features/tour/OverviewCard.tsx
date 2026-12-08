import type { OverviewResponse } from '@/types/insights'

interface OverviewCardProps {
  overview: OverviewResponse
  onOpenSource: (filePath: string, line?: number) => void
}

export function OverviewCard({ overview, onOpenSource }: OverviewCardProps) {
  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--panel)] overflow-y-auto p-4 space-y-5">
      <div>
        <h2 className="text-sm font-semibold text-[var(--text)]">{overview.title}</h2>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-2)]">{overview.one_liner}</p>
      </div>

      <div>
        <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-4)]">
          Tech stack
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {overview.tech_stack.map((t) => (
            <span
              key={t.name}
              className="rounded-md border border-[var(--border)] bg-[var(--panel-2)] px-2 py-0.5 text-[11px] text-[var(--text-2)]"
            >
              {t.name}
            </span>
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-4)]">
          Entry points
        </h3>
        <div className="space-y-1">
          {overview.entry_points.map((ep) => (
            <button
              key={ep.file_path}
              type="button"
              onClick={() => onOpenSource(ep.file_path, ep.line)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-1.5 text-left font-mono text-[11px] text-[var(--text-2)] hover:border-[var(--border-accent)]"
            >
              {ep.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-4)]">
          Folders
        </h3>
        <div className="space-y-2">
          {overview.folders.map((f) => (
            <div key={f.path} className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-2.5">
              <p className="font-mono text-[11px] font-medium text-[var(--text)]">{f.path}</p>
              <p className="mt-0.5 text-[11px] text-[var(--text-3)]">{f.summary}</p>
            </div>
          ))}
        </div>
        {overview.generated_by === 'llm' && (
          <p className="mt-2 text-[10px] text-[var(--text-4)]">AI summary · cached</p>
        )}
      </div>
    </aside>
  )
}
