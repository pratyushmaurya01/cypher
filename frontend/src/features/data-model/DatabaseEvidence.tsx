import { Database } from 'lucide-react'
import type { DataModelResponse } from '@/types/insights'

interface DatabaseEvidenceProps {
  database: DataModelResponse['database']
  onOpenSource: (filePath: string, line?: number) => void
}

export function DatabaseEvidence({ database, onOpenSource }: DatabaseEvidenceProps) {
  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--panel)] overflow-y-auto p-4 space-y-5">
      <div className="rounded-xl border border-[var(--layer-db)]/40 bg-[var(--layer-db)]/10 p-3.5">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-[var(--layer-db)]" />
          <span className="font-mono text-xs font-semibold uppercase text-[var(--text)]">
            {database.engine}
          </span>
        </div>
        <p className="mt-1 text-[11px] text-[var(--text-3)]">
          {database.family.toUpperCase()} · {database.orm} ORM · {database.migrations} migrations
        </p>
      </div>

      <div>
        <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-4)]">
          Evidence
        </h3>
        <div className="space-y-1.5">
          {database.evidence.map((ev, i) => (
            <button
              key={i}
              type="button"
              onClick={() => ev.file_path && onOpenSource(ev.file_path, ev.line)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-2.5 text-left hover:border-[var(--border-accent)]"
            >
              <p className="truncate font-mono text-[11px] text-[var(--text)]">{ev.detail}</p>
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

      <div>
        <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-4)]">
          Not found
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {database.not_found.map((item) => (
            <span
              key={item}
              className="rounded-md border border-dashed border-[var(--border-strong)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-4)]"
            >
              {item}
            </span>
          ))}
        </div>
      </div>
    </aside>
  )
}
