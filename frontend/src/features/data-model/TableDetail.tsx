import { useState } from 'react'
import { Code2, Map as MapIcon } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { cn } from '@/lib/utils'
import type { DataModelTable } from '@/types/insights'

interface TableDetailProps {
  table: DataModelTable | null
  onOpenSource: (filePath: string, line?: number) => void
  onSelectTable: (tableId: string) => void
}

export function TableDetail({ table, onOpenSource, onSelectTable }: TableDetailProps) {
  const navigate = useNavigate()
  const [highlightWriters, setHighlightWriters] = useState(false)

  if (!table) {
    return (
      <aside className="flex h-full w-72 shrink-0 items-center justify-center border-l border-[var(--border)] bg-[var(--panel)] p-6 text-center text-xs text-[var(--text-3)]">
        Select a table to inspect its writers, readers, and relations.
      </aside>
    )
  }

  return (
    <aside className="flex h-full w-72 shrink-0 flex-col border-l border-[var(--border)] bg-[var(--panel)] overflow-y-auto p-4 space-y-5">
      <div>
        <p className="font-mono text-xs font-semibold text-[var(--text)]">{table.name}</p>
        <p className="text-[11px] text-[var(--text-3)]">
          Model: <span className="font-mono">{table.model_class}</span>
        </p>
      </div>

      <div>
        <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-4)]">
          Written by
        </h3>
        <div className="space-y-1">
          {table.written_by.length === 0 ? (
            <p className="text-xs text-[var(--text-4)]">None detected</p>
          ) : (
            table.written_by.map((ref, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onOpenSource(ref.file_path, ref.start_line)}
                className={cn(
                  'w-full rounded-lg border px-2.5 py-1.5 text-left font-mono text-[11px] text-[var(--text-2)] hover:border-[var(--border-accent)]',
                  highlightWriters
                    ? 'border-[var(--warning)] bg-[var(--warning)]/10'
                    : 'border-[var(--border)] bg-[var(--panel-2)]',
                )}
              >
                {ref.qualified_name ?? ref.file_path}
              </button>
            ))
          )}
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-4)]">
          Read by
        </h3>
        <div className="space-y-1">
          {table.read_by.length === 0 ? (
            <p className="text-xs text-[var(--text-4)]">None detected</p>
          ) : (
            table.read_by.map((ref, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onOpenSource(ref.file_path, ref.start_line)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-1.5 text-left font-mono text-[11px] text-[var(--text-2)] hover:border-[var(--border-accent)]"
              >
                {ref.qualified_name ?? ref.file_path}
              </button>
            ))
          )}
        </div>
      </div>

      {table.referenced_by.length > 0 && (
        <div>
          <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-4)]">
            Referenced by
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {table.referenced_by.map((tid) => (
              <button
                key={tid}
                type="button"
                onClick={() => onSelectTable(tid)}
                className="rounded-md border border-[var(--border)] bg-[var(--panel-2)] px-2 py-1 font-mono text-[10px] text-[var(--text-2)] hover:border-[var(--border-accent)]"
              >
                {tid.replace(/^tbl:/, '')}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2 pt-2 border-t border-[var(--border)]">
        <button
          type="button"
          onClick={() => onOpenSource(table.file_path, table.start_line)}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--panel-2)] px-3 py-2 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel-hover)]"
        >
          <Code2 className="h-3.5 w-3.5" />
          <span>Open {table.file_path.split('/').pop()}</span>
        </button>

        <button
          type="button"
          onClick={() => setHighlightWriters((v) => !v)}
          className="w-full rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-3 py-2 text-xs font-medium text-[var(--text-2)] hover:text-[var(--text)]"
        >
          Show who changes this table
        </button>

        <button
          type="button"
          onClick={() => navigate(`/app/map?node=${encodeURIComponent(table.node_id)}`)}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-medium text-white hover:opacity-90"
        >
          <MapIcon className="h-3.5 w-3.5" />
          <span>Focus in Repo Map</span>
        </button>
      </div>
    </aside>
  )
}
