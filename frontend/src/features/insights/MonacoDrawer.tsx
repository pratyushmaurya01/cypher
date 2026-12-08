import { useEffect, useState } from 'react'
import Editor from '@monaco-editor/react'
import { ExternalLink, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { http } from '@/lib/api'

interface MonacoDrawerProps {
  repositoryId: string | null
  filePath: string | null
  startLine?: number
  onClose: () => void
}

export function MonacoDrawer({ repositoryId, filePath, startLine = 1, onClose }: MonacoDrawerProps) {
  const [content, setContent] = useState<string>('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!filePath || !repositoryId) return
    let cancelled = false
    setLoading(true)
    http
      .get<{ content?: string }>(`/repositories/${encodeURIComponent(repositoryId)}/files/content`, {
        params: { path: filePath },
      })
      .then((res) => {
        if (!cancelled) setContent(res.data.content ?? '')
      })
      .catch(() => {
        if (!cancelled) {
          setContent(`# ${filePath}\n# (Source preview unavailable in mock/offline mode — line ${startLine})`)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [repositoryId, filePath, startLine])

  useEffect(() => {
    if (!filePath) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [filePath, onClose])

  if (!filePath) return null

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Source viewer for ${filePath}`}
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col border-l border-[var(--border-strong)] bg-[var(--panel)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-mono text-xs font-medium text-[var(--text)]">{filePath}</p>
            <p className="text-[11px] text-[var(--text-3)]">Line {startLine}</p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to={`/app/explorer?file=${encodeURIComponent(filePath)}&line=${startLine}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-1.5 text-xs text-[var(--text-2)] hover:text-[var(--text)]"
            >
              <span>Open in Explorer</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close source drawer"
              className="rounded-lg p-1.5 text-[var(--text-3)] hover:bg-[var(--panel-hover)] hover:text-[var(--text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-hidden">
          {loading ? (
            <div className="flex h-full items-center justify-center text-xs text-[var(--text-3)]">
              Loading source…
            </div>
          ) : (
            <Editor
              height="100%"
              theme="vs-dark"
              path={filePath}
              value={content}
              options={{
                readOnly: true,
                minimap: { enabled: false },
                fontSize: 12,
                scrollBeyondLastLine: false,
              }}
              onMount={(editor) => {
                if (startLine > 1) {
                  editor.revealLineInCenter(startLine)
                  editor.setPosition({ lineNumber: startLine, column: 1 })
                }
              }}
            />
          )}
        </div>
      </div>
    </div>
  )
}
