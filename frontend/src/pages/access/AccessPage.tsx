import { useState } from 'react'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { useAccessMatrix } from '@/hooks/insightsQueries'
import { cn } from '@/lib/utils'
import type { AccessRoute } from '@/types/insights'
import { InsightsTabs } from '@/features/insights/InsightsTabs'
import { InsightsGate } from '@/features/insights/InsightsGate'
import { MonacoDrawer } from '@/features/insights/MonacoDrawer'
import { AccessMatrix } from '@/features/access/AccessMatrix'
import { EvidencePanel } from '@/features/access/EvidencePanel'

export function AccessPage() {
  const { selectedRepositoryId } = useWorkspace()
  const { data, isLoading, error, refetch } = useAccessMatrix(selectedRepositoryId)
  const [selectedRoute, setSelectedRoute] = useState<AccessRoute | null>(null)
  const [roleFilter, setRoleFilter] = useState<string | null>(null)
  const [unknownOnly, setUnknownOnly] = useState(false)
  const [monacoFile, setMonacoFile] = useState<{ path: string; line?: number } | null>(null)

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col overflow-hidden">
      <InsightsTabs />

      <InsightsGate
        repositoryId={selectedRepositoryId}
        isLoading={isLoading}
        error={error}
        onRetry={() => refetch()}
      >
        {data && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--panel-2)] px-4 py-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRoleFilter(null)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs',
                    roleFilter === null
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-[var(--panel-3)] text-[var(--text-3)]',
                  )}
                >
                  All roles
                </button>
                {data.roles.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRoleFilter(r.id === roleFilter ? null : r.id)}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs',
                      roleFilter === r.id
                        ? 'bg-[var(--accent)] text-white'
                        : 'bg-[var(--panel-3)] text-[var(--text-3)]',
                    )}
                  >
                    {r.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setUnknownOnly((v) => !v)}
                  className={cn(
                    'rounded-md border px-2.5 py-1 text-xs',
                    unknownOnly
                      ? 'border-[var(--warning)] bg-[var(--warning)]/15 text-[var(--warning)]'
                      : 'border-[var(--border)] text-[var(--text-3)]',
                  )}
                >
                  Unknown only
                </button>
              </div>
              <span className="font-mono text-[11px] text-[var(--text-3)]">
                {data.summary.roles} roles · {data.summary.endpoints} endpoints · {data.summary.decided} decided, {data.summary.unknown} unknown
              </span>
            </div>

            <div className="flex flex-1 min-h-0 overflow-hidden">
              <aside className="hidden lg:flex h-full w-60 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--panel)] overflow-y-auto p-4 space-y-4">
                <div>
                  <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-4)]">
                    Mechanisms
                  </h3>
                  <div className="space-y-1.5">
                    {data.mechanisms.map((m) => (
                      <div
                        key={m.name}
                        className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-1.5 text-xs"
                      >
                        <span className="font-mono text-[11px] text-[var(--text-2)]">{m.name}</span>
                        <span className="font-mono text-[11px] text-[var(--text-3)]">{m.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </aside>

              <AccessMatrix
                data={data}
                selectedRouteId={selectedRoute?.route_id ?? null}
                roleFilter={roleFilter}
                unknownOnly={unknownOnly}
                onSelectRoute={setSelectedRoute}
              />

              <EvidencePanel
                route={selectedRoute}
                onOpenSource={(path, line) => setMonacoFile({ path, line })}
              />
            </div>
          </>
        )}
      </InsightsGate>

      <MonacoDrawer
        repositoryId={selectedRepositoryId}
        filePath={monacoFile?.path ?? null}
        startLine={monacoFile?.line}
        onClose={() => setMonacoFile(null)}
      />
    </div>
  )
}
