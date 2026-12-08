import { Code2, GitBranch, MessageSquareText, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useNodeDetail } from '@/hooks/insightsQueries'
import { Skeleton } from '@/components/ui'

interface DetailPanelProps {
  repositoryId: string | null
  nodeId: string | null
  onClose: () => void
  onSelectNode: (nodeId: string) => void
  onOpenSource: (filePath: string, startLine?: number) => void
}

export function DetailPanel({
  repositoryId,
  nodeId,
  onClose,
  onSelectNode,
  onOpenSource,
}: DetailPanelProps) {
  const navigate = useNavigate()
  const { data, isLoading } = useNodeDetail(repositoryId, nodeId)

  if (!nodeId) return null

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-[var(--border)] bg-[var(--panel)] overflow-y-auto">
      <div className="flex items-start justify-between gap-2 border-b border-[var(--border)] p-4">
        <div className="min-w-0">
          <p className="truncate font-mono text-xs font-semibold text-[var(--text)]">
            {data?.label ?? nodeId}
          </p>
          {data?.path && (
            <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--text-3)]">{data.path}</p>
          )}
          {data?.layer && (
            <span className="mt-1.5 inline-block rounded-full border border-[var(--border)] bg-[var(--panel-2)] px-2 py-0.5 text-[10px] uppercase tracking-wider text-[var(--text-2)]">
              {data.layer}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close detail panel"
          className="rounded-lg p-1 text-[var(--text-3)] hover:bg-[var(--panel-hover)] hover:text-[var(--text)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {isLoading ? (
        <div className="p-4 space-y-3">
          <Skeleton className="h-16" />
          <Skeleton className="h-24" />
        </div>
      ) : data ? (
        <div className="p-4 space-y-5">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--panel-2)] p-3">
            {data.summary ? (
              <>
                <p className="text-xs leading-relaxed text-[var(--text-2)]">{data.summary}</p>
                <p className="mt-2 text-[10px] text-[var(--text-4)]">
                  AI summary · written once at upload, cached
                </p>
              </>
            ) : (
              <p className="text-xs text-[var(--text-3)]">
                Static module in the {data.layer} layer.
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {Object.entries(data.stats)
              .slice(0, 3)
              .map(([k, v]) => (
                <div
                  key={k}
                  className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-2 text-center"
                >
                  <p className="font-mono text-sm font-semibold text-[var(--text)]">{v}</p>
                  <p className="truncate text-[10px] text-[var(--text-3)]">{k.replace(/_/g, ' ')}</p>
                </div>
              ))}
          </div>

          <div>
            <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-4)]">
              How it connects
            </h3>
            <div className="space-y-1.5">
              {Object.entries(data.connections).flatMap(([rel, items]) =>
                (items ?? []).map((item) => (
                  <button
                    key={`${rel}:${item.id}`}
                    type="button"
                    onClick={() => onSelectNode(item.id)}
                    className="flex w-full items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-1.5 text-left text-xs hover:border-[var(--border-accent)]"
                  >
                    <span className="truncate text-[var(--text-2)]">
                      <span className="text-[var(--text-4)] mr-1">{rel.replace(/_/g, ' ')}:</span>
                      {item.label}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--text-3)]">{item.count}</span>
                  </button>
                )),
              )}
            </div>
          </div>

          {data.routes.length > 0 && (
            <div>
              <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-4)]">
                Routes served
              </h3>
              <div className="space-y-1.5">
                {data.routes.map((r) => (
                  <button
                    key={r.route_id}
                    type="button"
                    onClick={() => navigate(`/app/flow/${encodeURIComponent(r.route_id)}`)}
                    className="flex w-full items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-1.5 text-left text-xs hover:border-[var(--border-accent)]"
                  >
                    <span className="rounded bg-[var(--accent-glow-soft)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent)]">
                      {r.method}
                    </span>
                    <span className="truncate font-mono text-[11px] text-[var(--text-2)]">
                      {r.path}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2 pt-2 border-t border-[var(--border)]">
            {data.source?.file_path && (
              <button
                type="button"
                onClick={() => onOpenSource(data.source!.file_path, data.source!.start_line)}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--panel-2)] px-3 py-2 text-xs font-medium text-[var(--text)] hover:bg-[var(--panel-hover)]"
              >
                <Code2 className="h-3.5 w-3.5" />
                <span>Open source in Monaco</span>
              </button>
            )}
            {data.routes[0] && (
              <button
                type="button"
                onClick={() => navigate(`/app/flow/${encodeURIComponent(data.routes[0].route_id)}`)}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-3 py-2 text-xs font-medium text-[var(--text-2)] hover:text-[var(--text)]"
              >
                <GitBranch className="h-3.5 w-3.5" />
                <span>Trace this in Request flow</span>
              </button>
            )}
            {data.path && (
              <button
                type="button"
                onClick={() =>
                  navigate(`/app/chat?prompt=${encodeURIComponent(`Explain ${data.path}`)}`)
                }
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-medium text-white hover:opacity-90"
              >
                <MessageSquareText className="h-3.5 w-3.5" />
                <span>Ask AI about this file</span>
              </button>
            )}
          </div>
        </div>
      ) : null}
    </aside>
  )
}
