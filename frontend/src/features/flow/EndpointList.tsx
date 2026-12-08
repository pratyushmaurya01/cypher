import { useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import type { FlowRouteSummary } from '@/types/insights'

const METHOD_STYLE: Record<string, string> = {
  GET: 'bg-[var(--info)]/15 text-[var(--info)]',
  POST: 'bg-[var(--success)]/15 text-[var(--success)]',
  PUT: 'bg-[var(--warning)]/15 text-[var(--warning)]',
  PATCH: 'bg-[var(--warning)]/15 text-[var(--warning)]',
  DELETE: 'bg-[var(--danger)]/15 text-[var(--danger)]',
}

interface EndpointListProps {
  routes: FlowRouteSummary[]
  selectedRouteId: string | null
  onSelect: (routeId: string) => void
}

export function EndpointList({ routes, selectedRouteId, onSelect }: EndpointListProps) {
  const [query, setQuery] = useState('')

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = routes.filter(
      (r) =>
        !q ||
        r.path.toLowerCase().includes(q) ||
        r.method.toLowerCase().includes(q) ||
        r.app.toLowerCase().includes(q),
    )
    const map = new Map<string, FlowRouteSummary[]>()
    for (const r of filtered) {
      const list = map.get(r.app) ?? []
      list.push(r)
      map.set(r.app, list)
    }
    return Array.from(map.entries())
  }, [routes, query])

  return (
    <aside className="flex h-full w-72 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--panel)]">
      <div className="border-b border-[var(--border)] p-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter endpoints…"
          aria-label="Filter endpoints"
          className="w-full rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-1.5 text-xs text-[var(--text)] placeholder:text-[var(--text-4)] focus:border-[var(--accent)] focus:outline-none"
        />
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {grouped.map(([app, items]) => (
          <div key={app}>
            <p className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-4)]">
              {app}
            </p>
            <div className="space-y-1">
              {items.map((r) => {
                const active = r.route_id === selectedRouteId
                return (
                  <button
                    key={r.route_id}
                    type="button"
                    onClick={() => onSelect(r.route_id)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors',
                      active
                        ? 'bg-[var(--accent-glow-soft)] border border-[var(--border-accent)] text-[var(--text)]'
                        : 'border border-transparent text-[var(--text-2)] hover:bg-[var(--panel-hover)]',
                    )}
                  >
                    <span
                      className={cn(
                        'shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold',
                        METHOD_STYLE[r.method] ?? 'bg-[var(--panel-3)] text-[var(--text-2)]',
                      )}
                    >
                      {r.method}
                    </span>
                    <span className="truncate font-mono text-[11px]">{r.path}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </aside>
  )
}
