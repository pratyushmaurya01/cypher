import { useMemo, useState } from 'react'
import { FileCode2, Eye, EyeOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ArchitectureNode } from '@/types/insights'

interface FileTreePanelProps {
  nodes: ArchitectureNode[]
  selectedId: string | null
  hiddenCounts: { tests: number; migrations: number; init_files: number }
  includeHidden: boolean
  onToggleHidden: () => void
  onSelectFile: (nodeId: string) => void
}

const ROLE_LABEL: Record<string, string> = {
  url: 'URL',
  view: 'View',
  service: 'Service',
  model: 'Model',
  database: 'DB',
}

export function FileTreePanel({
  nodes,
  selectedId,
  hiddenCounts,
  includeHidden,
  onToggleHidden,
  onSelectFile,
}: FileTreePanelProps) {
  const [query, setQuery] = useState('')

  const fileNodes = useMemo(() => {
    const q = query.trim().toLowerCase()
    return nodes.filter((n) => {
      if (!n.path) return false
      if (!q) return true
      return n.path.toLowerCase().includes(q) || n.label.toLowerCase().includes(q)
    })
  }, [nodes, query])

  const totalHidden = hiddenCounts.tests + hiddenCounts.migrations + hiddenCounts.init_files

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--panel)]">
      <div className="border-b border-[var(--border)] p-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter files…"
          aria-label="Filter files in map"
          className="w-full rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-1.5 text-xs text-[var(--text)] placeholder:text-[var(--text-4)] focus:border-[var(--accent)] focus:outline-none"
        />
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {fileNodes.map((n) => {
          const active = n.id === selectedId
          return (
            <button
              key={n.id}
              type="button"
              onClick={() => onSelectFile(n.id)}
              className={cn(
                'flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors',
                active
                  ? 'bg-[var(--accent-glow-soft)] text-[var(--text)] border border-[var(--border-accent)]'
                  : 'text-[var(--text-2)] hover:bg-[var(--panel-hover)] border border-transparent',
              )}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-3)]" aria-hidden="true" />
                <span className="truncate font-mono text-[11px]">{n.path}</span>
              </span>
              {ROLE_LABEL[n.layer] && (
                <span className="shrink-0 rounded bg-[var(--panel-3)] px-1.5 py-0.5 text-[9px] font-medium text-[var(--text-3)]">
                  {ROLE_LABEL[n.layer]}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div className="border-t border-dashed border-[var(--border-strong)] p-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium text-[var(--text-2)]">Hidden by default</p>
            <p className="text-[10px] text-[var(--text-4)]">
              {totalHidden} tests, migrations, __init__
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleHidden}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--panel-2)] px-2 py-1 text-[11px] text-[var(--text-2)] hover:text-[var(--text)]"
          >
            {includeHidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            <span>{includeHidden ? 'Hide' : 'Show'}</span>
          </button>
        </div>
      </div>
    </aside>
  )
}
