import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Editor, { type OnMount } from '@monaco-editor/react'
import {
  AlertCircle,
  Box,
  Braces,
  Code2,
  FileCode2,
  FileSearch,
  Info,
  Layers,
  Loader2,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Input,
  NoRepositoryState,
  Skeleton,
} from '@/components/ui'
import { PageHeader } from '@/components/page-header'
import { FileTree } from '@/features/explorer/FileTree'
import { useTheme } from '@/contexts/ThemeContext'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { useEntities, useFileContent, useRepositoryFiles } from '@/hooks/queries'
import type { EntityItem } from '@/types'
import {
  basename,
  cn,
  formatBytes,
  formatNumber,
  languageFromPath,
  repoDisplayName,
} from '@/lib/utils'

function kindIcon(kind: string) {
  if (kind === 'Class') return Box
  if (kind === 'Module') return FileCode2
  if (kind === 'Function') return Braces
  return Code2
}

export function CodeExplorerPage() {
  const { selectedRepository, isLoading: reposLoading } = useWorkspace()
  const repositoryId = selectedRepository?.repository_id
  const { theme } = useTheme()
  const [searchParams, setSearchParams] = useSearchParams()

  const filesQuery = useRepositoryFiles(repositoryId)
  const [openTabs, setOpenTabs] = useState<string[]>([])
  const [activePath, setActivePath] = useState<string | null>(null)
  const [treeFilter, setTreeFilter] = useState('')
  const [symbolFilter, setSymbolFilter] = useState('')
  const [showTree, setShowTree] = useState(true)
  const [showSymbols, setShowSymbols] = useState(true)
  const [jumpLine, setJumpLine] = useState<number | null>(null)
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null)

  const fileQuery = useFileContent(repositoryId, activePath)
  const symbolsQuery = useEntities(repositoryId, { file_path: activePath ?? undefined })
  const files = filesQuery.data?.files ?? []

  const applyPath = useCallback(
    (path: string, line?: number | null) => {
      setActivePath(path)
      setOpenTabs((current) => (current.includes(path) ? current : [...current, path]))
      setJumpLine(line ?? null)
    },
    [],
  )

  useEffect(() => {
    const requestedFile = searchParams.get('file')
    const requestedLine = searchParams.get('line')
    if (requestedFile) {
      applyPath(requestedFile, requestedLine ? Number(requestedLine) : null)
      const next = new URLSearchParams(searchParams)
      next.delete('file')
      next.delete('line')
      setSearchParams(next, { replace: true })
    }
  }, [applyPath, searchParams, setSearchParams])

  useEffect(() => {
    if (!activePath && files.length > 0) {
      applyPath(files[0].path)
    }
  }, [activePath, applyPath, files])

  useEffect(() => {
    if (jumpLine && editorRef.current && fileQuery.data) {
      const line = Math.min(Math.max(jumpLine, 1), fileQuery.data.total_lines)
      editorRef.current.revealLineInCenter(line)
      editorRef.current.setPosition({ lineNumber: line, column: 1 })
      setJumpLine(null)
    }
  }, [fileQuery.data, jumpLine, activePath])

  const closeTab = (path: string) => {
    setOpenTabs((current) => {
      const index = current.indexOf(path)
      const next = current.filter((item) => item !== path)
      if (path === activePath) {
        const fallback = next[index] ?? next[index - 1] ?? next[0] ?? null
        setActivePath(fallback)
      }
      return next
    })
  }

  const filteredSymbols = useMemo(() => {
    const list = symbolsQuery.data ?? []
    const value = symbolFilter.trim().toLowerCase()
    if (!value) return list
    return list.filter(
      (entity) =>
        entity.name.toLowerCase().includes(value) ||
        entity.qualified_name.toLowerCase().includes(value),
    )
  }, [symbolsQuery.data, symbolFilter])

  const activeFile = files.find((file) => file.path === activePath)
  const currentLineCount = fileQuery.data?.total_lines ?? activeFile?.total_lines ?? 0

  const handleEditorMount: OnMount = (editor) => {
    editorRef.current = editor
  }

  if (reposLoading) {
    return <Skeleton className="h-[70vh] w-full" />
  }

  if (!selectedRepository || !repositoryId) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Intelligence"
          icon={Code2}
          title="Code Explorer"
          description="Browse the source snapshot with a file tree, Monaco editor and symbol outline."
        />
        <NoRepositoryState
          actionTo="/app/repositories"
          actionLabel="Choose a repository"
        />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Intelligence"
        icon={Code2}
        title="Code Explorer"
        description={`Reading the current snapshot of ${repoDisplayName(selectedRepository.name)}. Source is served directly from the server snapshot — no fabricated previews.`}
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              icon={showTree ? <PanelLeftClose className="h-3.5 w-3.5" /> : <PanelLeftOpen className="h-3.5 w-3.5" />}
              onClick={() => setShowTree((value) => !value)}
            >
              {showTree ? 'Hide tree' : 'Show tree'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              icon={showSymbols ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
              onClick={() => setShowSymbols((value) => !value)}
            >
              {showSymbols ? 'Hide symbols' : 'Show symbols'}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<RefreshCw className={cn('h-3.5 w-3.5', fileQuery.isFetching && 'animate-spin')} />}
              onClick={() => void fileQuery.refetch()}
            >
              Reload file
            </Button>
          </>
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-col lg:h-[calc(100dvh-260px)] lg:min-h-[520px] lg:flex-row">
          {showTree ? (
            <aside className="flex w-full shrink-0 flex-col border-b border-[var(--border)] lg:w-[248px] lg:border-b-0 lg:border-r">
              <div className="flex items-center gap-2 border-b border-[var(--border)] px-3 py-2.5">
                <Layers className="h-3.5 w-3.5 shrink-0 text-[var(--text-3)]" />
                <span className="flex-1 text-[11px] font-semibold text-[var(--text)]">Explorer</span>
                <Badge tone="neutral" className="text-[9px]">
                  {formatNumber(files.length)}
                </Badge>
              </div>
              <div className="border-b border-[var(--border)] p-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--text-4)]" />
                  <Input
                    value={treeFilter}
                    onChange={(event) => setTreeFilter(event.target.value)}
                    placeholder="Filter files…"
                    className="h-7 py-0 pl-7 text-[11px]"
                    aria-label="Filter file tree"
                  />
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-1.5">
                {filesQuery.isLoading ? (
                  <div className="space-y-1 p-1">
                    {Array.from({ length: 10 }).map((_, index) => (
                      <Skeleton key={index} className="h-5 w-full" />
                    ))}
                  </div>
                ) : filesQuery.isError ? (
                  <ErrorState
                    compact
                    title="Files unavailable"
                    description={filesQuery.error?.message}
                    onRetry={() => void filesQuery.refetch()}
                  />
                ) : (
                  <FileTree
                    files={files}
                    selectedPath={activePath}
                    onSelect={(path) => applyPath(path)}
                    filter={treeFilter}
                  />
                )}
              </div>
            </aside>
          ) : null}

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="no-scrollbar flex items-center gap-1 overflow-x-auto border-b border-[var(--border)] bg-[var(--panel-2)]/60 px-1.5 py-1.5">
              {openTabs.length === 0 ? (
                <span className="px-2 py-1 text-[11px] text-[var(--text-4)]">No files open</span>
              ) : (
                openTabs.map((path) => {
                  const isActive = path === activePath
                  return (
                    <div
                      key={path}
                      className={cn(
                        'group flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 transition-colors',
                        isActive
                          ? 'border-[var(--border-strong)] bg-[var(--panel)] text-[var(--text)]'
                          : 'border-transparent text-[var(--text-3)] hover:bg-[var(--panel-3)] hover:text-[var(--text-2)]',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setActivePath(path)}
                        className="flex items-center gap-1.5 text-[11px] font-medium"
                        title={path}
                      >
                        <FileCode2 className="h-3 w-3 shrink-0" />
                        <span className="max-w-[160px] truncate">{basename(path)}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => closeTab(path)}
                        className="rounded p-0.5 text-[var(--text-4)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text)]"
                        aria-label={`Close ${basename(path)}`}
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  )
                })
              )}
            </div>

            {activePath ? (
              <div className="flex items-center gap-2 border-b border-[var(--border)] px-3 py-1.5 text-[10px] text-[var(--text-4)]">
                {activePath.split('/').map((segment, index, all) => (
                  <span key={`${segment}-${index}`} className="flex items-center gap-2">
                    {index > 0 ? <span>/</span> : null}
                    <span className={index === all.length - 1 ? 'font-mono text-[var(--text-2)]' : ''}>
                      {segment}
                    </span>
                  </span>
                ))}
                <span className="ml-auto flex items-center gap-2">
                  <span className="font-mono">{currentLineCount} lines</span>
                  {activeFile ? <span>· {formatBytes(activeFile.size_bytes)}</span> : null}
                  {activeFile ? (
                    <Badge tone="neutral" className="font-mono text-[9px]">
                      {activeFile.module_name}
                    </Badge>
                  ) : null}
                </span>
              </div>
            ) : null}

            <div className="relative min-h-[360px] flex-1">
              {!activePath ? (
                <div className="flex h-full items-center justify-center p-8">
                  <EmptyState
                    icon={FileSearch}
                    title="Open a file"
                    description="Choose a Python file from the explorer to read its source and symbols."
                  />
                </div>
              ) : fileQuery.isLoading ? (
                <div className="flex h-full items-center justify-center gap-2 text-[var(--text-3)]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="text-xs">Loading source…</span>
                </div>
              ) : fileQuery.isError ? (
                <div className="flex h-full items-center justify-center p-6">
                  <ErrorState
                    title="Could not load this file"
                    description={fileQuery.error?.message}
                    onRetry={() => void fileQuery.refetch()}
                  />
                </div>
              ) : (
                <Editor
                  height="100%"
                  path={activePath}
                  language={languageFromPath(activePath)}
                  value={fileQuery.data?.content ?? ''}
                  theme={theme === 'dark' ? 'vs-dark' : 'light'}
                  onMount={handleEditorMount}
                  options={{
                    readOnly: true,
                    domReadOnly: true,
                    minimap: { enabled: true, scale: 0.8 },
                    fontSize: 12.5,
                    lineHeight: 20,
                    fontFamily: 'JetBrains Mono Variable, monospace',
                    scrollBeyondLastLine: false,
                    smoothScrolling: true,
                    wordWrap: 'on',
                    renderLineHighlight: 'line',
                    padding: { top: 12, bottom: 12 },
                    scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
                    overviewRulerLanes: 0,
                    contextmenu: false,
                    glyphMargin: false,
                    folding: true,
                  }}
                  loading={
                    <div className="flex h-full items-center justify-center gap-2 text-[var(--text-3)]">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span className="text-xs">Starting editor…</span>
                    </div>
                  }
                />
              )}
            </div>
          </div>

          {showSymbols ? (
            <aside className="flex w-full shrink-0 flex-col border-t border-[var(--border)] lg:w-[252px] lg:border-l lg:border-t-0">
              <div className="flex items-center gap-2 border-b border-[var(--border)] px-3 py-2.5">
                <Network className="h-3.5 w-3.5 shrink-0 text-[var(--text-3)]" />
                <span className="flex-1 text-[11px] font-semibold text-[var(--text)]">
                  Symbols
                </span>
                <Badge tone="neutral" className="text-[9px]">
                  {symbolsQuery.data?.length ?? 0}
                </Badge>
              </div>
              <div className="border-b border-[var(--border)] p-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--text-4)]" />
                  <Input
                    value={symbolFilter}
                    onChange={(event) => setSymbolFilter(event.target.value)}
                    placeholder="Filter symbols…"
                    className="h-7 py-0 pl-7 text-[11px]"
                    aria-label="Filter symbols"
                  />
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-1.5">
                {symbolsQuery.isLoading ? (
                  <div className="space-y-1 p-1">
                    {Array.from({ length: 6 }).map((_, index) => (
                      <Skeleton key={index} className="h-6 w-full" />
                    ))}
                  </div>
                ) : symbolsQuery.isError ? (
                  <p className="px-3 py-4 text-center text-[10.5px] text-[var(--text-4)]">
                    Symbols could not be loaded.
                  </p>
                ) : filteredSymbols.length === 0 ? (
                  <div className="px-3 py-8 text-center">
                    <Info className="mx-auto mb-2 h-4 w-4 text-[var(--text-4)]" />
                    <p className="text-[10.5px] leading-relaxed text-[var(--text-4)]">
                      No indexed symbols in this file.
                    </p>
                  </div>
                ) : (
                  filteredSymbols.map((entity: EntityItem) => {
                    const Icon = kindIcon(entity.kind)
                    return (
                      <button
                        key={entity.id}
                        type="button"
                        onClick={() => {
                          if (entity.line) {
                            setJumpLine(entity.line)
                            if (editorRef.current) {
                              editorRef.current.revealLineInCenter(entity.line)
                              editorRef.current.setPosition({ lineNumber: entity.line, column: 1 })
                            }
                          }
                        }}
                        className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-[var(--panel-3)]"
                        title={entity.qualified_name}
                      >
                        <Icon className="mt-0.5 h-3 w-3 shrink-0 text-[var(--accent-2)]" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-mono text-[10.5px] text-[var(--text-2)]">
                            {entity.name}
                          </span>
                          <span className="mt-0.5 block text-[9px] text-[var(--text-4)]">
                            {entity.kind}
                            {entity.line ? ` · line ${entity.line}` : ''}
                          </span>
                        </span>
                      </button>
                    )
                  })
                )}
              </div>
              {activePath ? (
                <div className="border-t border-[var(--border)] p-3">
                  <p className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-4)]">
                    File info
                  </p>
                  <dl className="mt-2 space-y-1.5 text-[10px]">
                    <div className="flex justify-between gap-2">
                      <dt className="text-[var(--text-4)]">Lines</dt>
                      <dd className="font-mono text-[var(--text-2)]">{currentLineCount}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[var(--text-4)]">Size</dt>
                      <dd className="font-mono text-[var(--text-2)]">
                        {activeFile ? formatBytes(activeFile.size_bytes) : '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[var(--text-4)]">Language</dt>
                      <dd className="font-mono text-[var(--text-2)]">
                        {languageFromPath(activePath)}
                      </dd>
                    </div>
                  </dl>
                </div>
              ) : null}
            </aside>
          ) : null}
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-[var(--border)] bg-[var(--panel)]/50 px-4 py-2.5 text-[10px] text-[var(--text-4)]">
        <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
        <span>
          The editor is read-only. Source content is fetched from the repository snapshot through the
          authorized source API; symbol positions come from the graph projection.
        </span>
      </div>
    </div>
  )
}
