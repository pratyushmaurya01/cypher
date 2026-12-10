import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import {
  ArrowUp,
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  Copy,
  FileCode2,
  History,
  Loader2,
  MessageSquareText,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react'
import {
  Badge,
  Button,
  NoRepositoryState,
  Skeleton,
} from '@/components/ui'
import { PageHeader } from '@/components/page-header'
import { Markdown } from '@/components/markdown'
import { StatusPill } from '@/components/status-pill'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { useToast } from '@/contexts/ToastContext'
import { useAskRepository } from '@/hooks/queries'
import type { ChatMessage, RetrievalDiagnostics, SourceCitation } from '@/types'
import { getErrorMessage } from '@/lib/api'
import {
  cn,
  copyToClipboard,
  formatNumber,
  repoDisplayName,
  timeAgo,
  truncate,
} from '@/lib/utils'

interface ChatSession {
  id: string
  title: string
  repositoryId: string | null
  repositoryName: string | null
  createdAt: string
  updatedAt: string
  messages: ChatMessage[]
}

const STORAGE_KEY = 'cypher.chat.sessions.v1'
const MAX_SESSIONS = 25
const MAX_MESSAGES = 80

function newId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

function loadSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item): item is ChatSession => {
        if (!item || typeof item !== 'object') return false
        const value = item as Record<string, unknown>
        return typeof value.id === 'string' && Array.isArray(value.messages)
      })
      .slice(0, MAX_SESSIONS)
  } catch {
    return []
  }
}

const suggestions = [
  'Explain the overall architecture of this repository.',
  'Which modules have the most dependencies?',
  'Where are the HTTP routes defined and what handlers serve them?',
  'List the main classes and describe their responsibilities.',
  'Are there any likely circular imports or risky call chains?',
  'How does authentication flow through this codebase?',
]

function friendlyChatError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.response?.status === 503) {
      return 'AI chat is not configured on the server. Set GEMINI_API_KEY in the backend environment to enable retrieval-grounded answers.'
    }
    if (error.response?.status === 409 || error.response?.status === 400) {
      const detail = (error.response.data as { detail?: unknown } | undefined)?.detail
      if (typeof detail === 'string') return detail
    }
  }
  return getErrorMessage(error)
}

function DiagnosticsRow({ diagnostics }: { diagnostics: RetrievalDiagnostics }) {
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[9.5px] text-[var(--text-4)]">
      <span className="font-mono">{diagnostics.total_latency_ms} ms</span>
      <span>·</span>
      <span>{diagnostics.graph_entities_found} graph entities</span>
      <span>·</span>
      <span>{diagnostics.vector_chunks_found} vector chunks</span>
      <span>·</span>
      <span>{diagnostics.fused_evidence_count} fused evidence</span>
    </div>
  )
}

function SourcesBlock({ sources }: { sources: SourceCitation[] }) {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()

  if (!sources.length) return null

  return (
    <div className="mt-3 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--panel-2)]/60">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-[var(--panel-3)]"
      >
        <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--text-3)]" />
        <span className="flex-1 text-[10.5px] font-semibold text-[var(--text-2)]">
          Sources · {sources.length}
        </span>
        <ChevronDown
          className={cn('h-3.5 w-3.5 text-[var(--text-4)] transition-transform', open && 'rotate-180')}
        />
      </button>
      {open ? (
        <div className="space-y-1.5 border-t border-[var(--border)] p-2">
          {sources.map((source, index) => (
            <div
              key={`${source.file_path}-${source.start_line}-${index}`}
              className="rounded-lg border border-[var(--border)] bg-[var(--panel)] p-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/app/explorer?file=${encodeURIComponent(source.file_path)}&line=${source.start_line}`,
                    )
                  }
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="flex items-center gap-1.5 font-mono text-[10.5px] text-[var(--text-2)] hover:text-[var(--accent)]">
                    <FileCode2 className="h-3 w-3 shrink-0" />
                    <span className="truncate">{source.file_path}</span>
                  </p>
                  <p className="mt-0.5 text-[9.5px] text-[var(--text-4)]">
                    {source.symbol_type} · {source.symbol_name} · lines {source.start_line}–
                    {source.end_line}
                  </p>
                </button>
                <Badge tone="neutral" className="shrink-0 font-mono text-[9px]">
                  {source.score.toFixed(2)}
                </Badge>
              </div>
              {source.snippet ? (
                <pre className="mt-2 max-h-32 overflow-auto rounded-md bg-[var(--bg-deep)] p-2 font-mono text-[10px] leading-relaxed text-[var(--text-3)]">
                  {source.snippet}
                </pre>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function MessageBubble({
  message,
  isLastAssistant,
  pending,
  onRegenerate,
}: {
  message: ChatMessage
  isLastAssistant: boolean
  pending: boolean
  onRegenerate: () => void
}) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await copyToClipboard(message.content)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      /* ignore */
    }
  }

  if (message.role === 'user') {
    return (
      <div className="flex justify-end gap-3">
        <div className="max-w-[85%] rounded-2xl rounded-tr-md border border-[var(--border-accent)] bg-[var(--accent-glow-soft)] px-4 py-3">
          <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-[var(--text)]">
            {message.content}
          </p>
        </div>
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--panel-3)]">
          <User className="h-3.5 w-3.5 text-[var(--text-2)]" />
        </span>
      </div>
    )
  }

  return (
    <div className="flex gap-3">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-accent)] bg-[var(--accent-glow-soft)]">
        <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
      </span>
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            'rounded-2xl rounded-tl-md border px-4 py-3',
            message.error
              ? 'border-[var(--danger)]/25 bg-[color-mix(in_srgb,var(--danger)_6%,transparent)]'
              : 'border-[var(--border)] bg-[var(--panel-2)]',
          )}
        >
          {message.error ? (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--danger)]">
                AI request failed
              </p>
              <p className="mt-1.5 whitespace-pre-wrap text-[12px] leading-relaxed text-[var(--text-2)]">
                {message.content}
              </p>
            </div>
          ) : (
            <Markdown content={message.content} />
          )}

          {message.sources?.length ? <SourcesBlock sources={message.sources} /> : null}
          {message.diagnostics ? <DiagnosticsRow diagnostics={message.diagnostics} /> : null}
        </div>

        <div className="mt-1.5 flex items-center gap-1 px-1">
          <span className="text-[9.5px] text-[var(--text-4)]">{timeAgo(message.createdAt)}</span>
          {message.intent ? (
            <Badge tone="neutral" className="ml-1 font-mono text-[8.5px]">
              intent: {message.intent}
            </Badge>
          ) : null}
          <div className="ml-auto flex items-center gap-0.5">
            {!message.error ? (
              <button
                type="button"
                onClick={() => void copy()}
                className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[9.5px] text-[var(--text-4)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text-2)]"
              >
                {copied ? <Check className="h-2.5 w-2.5 text-[var(--success)]" /> : <Copy className="h-2.5 w-2.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            ) : null}
            {isLastAssistant ? (
              <button
                type="button"
                onClick={onRegenerate}
                disabled={pending}
                className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[9.5px] text-[var(--text-4)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text-2)] disabled:opacity-40"
              >
                <RefreshCw className="h-2.5 w-2.5" />
                Regenerate
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}

export function ChatPage() {
  const {
    selectedRepository,
    selectedRepositoryId,
    isLoading: reposLoading,
  } = useWorkspace()
  const [sessions, setSessions] = useState<ChatSession[]>(() => loadSessions())
  const [activeId, setActiveId] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [pending, setPending] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const askRepository = useAskRepository()
  const toast = useToast()
  const navigate = useNavigate()
  const scrollRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const repository = selectedRepository
  const repositoryId = selectedRepositoryId

  const activeSession = useMemo(
    () => sessions.find((session) => session.id === activeId) ?? null,
    [sessions, activeId],
  )

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions.slice(0, MAX_SESSIONS)))
    } catch {
      /* storage full or unavailable */
    }
  }, [sessions])

  useEffect(() => {
    if (selectedRepositoryId) {
      const latest = sessions.find((session) => session.repositoryId === selectedRepositoryId)
      if (latest) setActiveId(latest.id)
    }
    // Only react to repository changes, not every session mutation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRepositoryId])

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
    }
  }, [activeSession?.messages.length, pending])

  const updateSession = useCallback(
    (id: string, updater: (session: ChatSession) => ChatSession) => {
      setSessions((current) =>
        current.map((session) => (session.id === id ? updater(session) : session)),
      )
    },
    [],
  )

  const ensureSession = useCallback((): string => {
    if (activeId && sessions.some((session) => session.id === activeId)) return activeId
    const id = newId()
    const now = new Date().toISOString()
    const session: ChatSession = {
      id,
      title: 'New conversation',
      repositoryId,
      repositoryName: repository?.name ?? null,
      createdAt: now,
      updatedAt: now,
      messages: [],
    }
    setSessions((current) => [session, ...current])
    setActiveId(id)
    return id
  }, [activeId, sessions, repositoryId, repository?.name])

  const requestAnswer = useCallback(
    async (question: string, sessionId: string) => {
      if (!repositoryId) return
      setPending(true)
      try {
        const response = await askRepository.mutateAsync({
          repositoryId,
          question,
        })
        const assistant: ChatMessage = {
          id: newId(),
          role: 'assistant',
          content: response.answer,
          sources: response.sources,
          diagnostics: response.retrieval_diagnostics,
          intent: response.intent,
          createdAt: new Date().toISOString(),
        }
        updateSession(sessionId, (session) => ({
          ...session,
          messages: [...session.messages, assistant].slice(-MAX_MESSAGES),
          updatedAt: new Date().toISOString(),
        }))
      } catch (error) {
        const failed: ChatMessage = {
          id: newId(),
          role: 'assistant',
          content: friendlyChatError(error),
          createdAt: new Date().toISOString(),
          error: true,
        }
        updateSession(sessionId, (session) => ({
          ...session,
          messages: [...session.messages, failed].slice(-MAX_MESSAGES),
          updatedAt: new Date().toISOString(),
        }))
      } finally {
        setPending(false)
      }
    },
    [askRepository, repositoryId, updateSession],
  )

  const send = useCallback(
    async (raw?: string) => {
      const question = (raw ?? input).trim()
      if (!question || pending) return
      if (!repositoryId) {
        toast.error('Select a repository', 'Choose a repository before asking questions.')
        return
      }
      const sessionId = ensureSession()
      const userMessage: ChatMessage = {
        id: newId(),
        role: 'user',
        content: question,
        createdAt: new Date().toISOString(),
      }
      updateSession(sessionId, (session) => ({
        ...session,
        title: session.messages.length === 0 ? truncate(question, 52) : session.title,
        repositoryId,
        repositoryName: repository?.name ?? session.repositoryName,
        messages: [...session.messages, userMessage].slice(-MAX_MESSAGES),
        updatedAt: new Date().toISOString(),
      }))
      setInput('')
      if (textareaRef.current) textareaRef.current.style.height = 'auto'
      await requestAnswer(question, sessionId)
    },
    [
      input,
      pending,
      repositoryId,
      ensureSession,
      updateSession,
      repository?.name,
      requestAnswer,
      toast,
    ],
  )

  const regenerate = async () => {
    if (!activeSession || pending) return
    const messages = activeSession.messages
    let lastUserIndex = -1
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      if (messages[index].role === 'user') {
        lastUserIndex = index
        break
      }
    }
    if (lastUserIndex < 0) return
    const question = messages[lastUserIndex].content
    updateSession(activeSession.id, (session) => ({
      ...session,
      messages: session.messages.slice(0, lastUserIndex + 1),
    }))
    await requestAnswer(question, activeSession.id)
  }

  const startNewChat = () => {
    const empty = sessions.filter((session) => session.messages.length === 0)
    setSessions((current) => current.filter((session) => session.messages.length > 0))
    void empty
    setActiveId(null)
    setInput('')
    setHistoryOpen(false)
    window.setTimeout(() => textareaRef.current?.focus(), 30)
  }

  const deleteSession = (id: string) => {
    setSessions((current) => current.filter((session) => session.id !== id))
    if (activeId === id) setActiveId(null)
  }

  const messages = activeSession?.messages ?? []
  const lastAssistantIndex = (() => {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      if (messages[index].role === 'assistant') return index
    }
    return -1
  })()

  if (reposLoading) {
    return (
      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <Skeleton className="h-[60vh] w-full" />
        <Skeleton className="h-[60vh] w-full" />
      </div>
    )
  }

  if (!repository || !repositoryId) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Intelligence"
          icon={MessageSquareText}
          title="AI Code Chat"
          description="Ask questions about your codebase. Answers are grounded in graph and vector retrieval with validated source citations."
        />
        <NoRepositoryState
          title="Select a repository to chat"
          description="AI chat is scoped to a single analyzed repository. Choose one from the workspace switcher or upload a codebase."
          actionTo="/app/repositories"
          actionLabel="Choose a repository"
        />
      </div>
    )
  }

  const notAnalyzed = repository.status !== 'analyzed'

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Intelligence"
        icon={MessageSquareText}
        title="AI Code Chat"
        description="Retrieval-grounded answers over your knowledge graph and source snapshot, with citations you can open in the explorer."
        actions={
          <>
            <Badge tone={notAnalyzed ? 'warning' : 'success'} dot>
              {repository.status}
            </Badge>
            <Button
              variant="ghost"
              size="sm"
              icon={<History className="h-3.5 w-3.5" />}
              className="lg:hidden"
              onClick={() => setHistoryOpen((value) => !value)}
            >
              History
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={startNewChat}
            >
              New chat
            </Button>
          </>
        }
      />

      {notAnalyzed ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--warning)]/25 bg-[color-mix(in_srgb,var(--warning)_6%,transparent)] px-4 py-3 text-[11px] text-[var(--text-2)]">
          <StatusPill status={repository.status} />
          <span className="flex-1">
            Chat requires a fully analyzed repository. This repository is currently{' '}
            <span className="font-medium">{repository.status}</span>. Re-run the analysis from the
            repository page.
          </span>
          <button
            type="button"
            onClick={() => navigate(`/app/repositories/${repository.repository_id}`)}
            className="font-semibold text-[var(--warning)] hover:underline"
          >
            Open repository
          </button>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <aside className={cn('space-y-2', historyOpen ? 'block' : 'hidden lg:block')}>
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2.5">
              <span className="text-[11px] font-semibold text-[var(--text)]">Conversations</span>
              <Badge tone="neutral" className="text-[9px]">
                {sessions.length}
              </Badge>
            </div>
            <div className="max-h-[calc(100dvh-330px)] min-h-[220px] overflow-y-auto p-1.5">
              {sessions.length === 0 ? (
                <div className="px-3 py-10 text-center">
                  <MessageSquareText className="mx-auto mb-2 h-4 w-4 text-[var(--text-4)]" />
                  <p className="text-[10.5px] leading-relaxed text-[var(--text-4)]">
                    No conversations yet. Ask your first question to get started.
                  </p>
                </div>
              ) : (
                sessions.map((session) => {
                  const active = session.id === activeId
                  return (
                    <div
                      key={session.id}
                      className={cn(
                        'group mb-0.5 flex items-center gap-1 rounded-lg px-1 transition-colors',
                        active ? 'bg-[var(--accent-glow-soft)]' : 'hover:bg-[var(--panel-3)]',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveId(session.id)
                          setHistoryOpen(false)
                        }}
                        className="min-w-0 flex-1 px-1.5 py-2 text-left"
                      >
                        <p
                          className={cn(
                            'truncate text-[11px] font-medium',
                            active ? 'text-[var(--text)]' : 'text-[var(--text-2)]',
                          )}
                        >
                          {session.title}
                        </p>
                        <p className="mt-0.5 truncate text-[9px] text-[var(--text-4)]">
                          {session.repositoryName
                            ? repoDisplayName(session.repositoryName)
                            : 'No repository'}{' '}
                          · {session.messages.length} msg · {timeAgo(session.updatedAt)}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSession(session.id)}
                        className="shrink-0 rounded p-1 text-[var(--text-4)] opacity-0 transition-all hover:bg-[var(--panel)] hover:text-[var(--danger)] group-hover:opacity-100"
                        aria-label={`Delete ${session.title}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  )
                })
              )}
            </div>
            <div className="border-t border-[var(--border)] px-3 py-2">
              <p className="text-[9px] leading-relaxed text-[var(--text-4)]">
                History is stored in this browser only. The backend does not persist chat sessions
                yet.
              </p>
            </div>
          </div>
        </aside>

        <div className="card flex min-h-[calc(100dvh-300px)] flex-col overflow-hidden lg:h-[calc(100dvh-260px)]">
          <div className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border-accent)] bg-[var(--accent-glow-soft)]">
              <Bot className="h-3.5 w-3.5 text-[var(--accent)]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-semibold text-[var(--text)]">
                {activeSession?.title ?? 'New conversation'}
              </p>
              <p className="truncate text-[9.5px] text-[var(--text-4)]">
                {repoDisplayName(repository.name)} · snapshot v{repository.current_version}
              </p>
            </div>
            <Badge tone="neutral" className="hidden font-mono text-[9px] sm:inline-flex">
              graph + vector RAG
            </Badge>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
            {messages.length === 0 ? (
              <div className="mx-auto max-w-lg py-6 text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-accent)] bg-[var(--accent-glow-soft)]">
                  <Sparkles className="h-5 w-5 text-[var(--accent)]" />
                </div>
                <h2 className="text-base font-semibold text-[var(--text)]">
                  Ask anything about this codebase
                </h2>
                <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-3)]">
                  Questions are answered from the real graph and source snapshot. Every answer
                  includes citations you can open.
                </p>

                <div className="mt-5 grid gap-2 text-left sm:grid-cols-2">
                  {suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => void send(suggestion)}
                      disabled={pending || notAnalyzed}
                      className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-3 py-2.5 text-left text-[11px] leading-relaxed text-[var(--text-2)] transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--panel-3)] hover:text-[var(--text)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>

                {!messages.length && notAnalyzed ? (
                  <p className="mt-4 text-[10px] text-[var(--warning)]">
                    Analyze this repository before sending a question.
                  </p>
                ) : null}
              </div>
            ) : (
              messages.map((message, index) => (
                <MessageBubble
                  key={message.id}
                  message={message}
                  isLastAssistant={index === lastAssistantIndex}
                  pending={pending}
                  onRegenerate={() => void regenerate()}
                />
              ))
            )}

            {pending ? (
              <div className="flex gap-3">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-accent)] bg-[var(--accent-glow-soft)]">
                  <Sparkles className="h-3.5 w-3.5 animate-pulse text-[var(--accent)]" />
                </span>
                <div className="flex items-center gap-2 rounded-2xl rounded-tl-md border border-[var(--border)] bg-[var(--panel-2)] px-4 py-3">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--text-3)]" />
                  <span className="text-[11px] text-[var(--text-3)]">
                    Retrieving evidence and composing an answer…
                  </span>
                </div>
              </div>
            ) : null}
          </div>

          <div className="border-t border-[var(--border)] bg-[var(--panel-2)]/50 p-3">
            <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-deep)] p-2 focus-within:border-[var(--border-accent)] focus-within:shadow-[0_0_0_3px_var(--accent-glow-soft)]">
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(event) => {
                  setInput(event.target.value)
                  const el = event.target
                  el.style.height = 'auto'
                  el.style.height = `${Math.min(el.scrollHeight, 160)}px`
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    void send()
                  }
                }}
                rows={1}
                placeholder={
                  notAnalyzed
                    ? 'Analyze this repository to enable chat…'
                    : `Ask about ${repoDisplayName(repository.name)}…`
                }
                disabled={pending || notAnalyzed}
                className="max-h-40 min-h-[38px] w-full resize-none bg-transparent px-2 py-1.5 text-[13px] leading-relaxed text-[var(--text)] outline-none placeholder:text-[var(--text-4)] disabled:cursor-not-allowed"
              />
              <div className="flex items-center justify-between gap-2 px-1 pt-1">
                <p className="text-[9px] text-[var(--text-4)]">
                  Enter to send · Shift+Enter for a new line. Answers are generated, not fabricated —
                  verify important findings against the cited source.
                </p>
                <button
                  type="button"
                  onClick={() => void send()}
                  disabled={pending || !input.trim() || notAnalyzed}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--on-accent)] transition-opacity hover:opacity-90 disabled:opacity-40"
                  aria-label="Send message"
                >
                  {pending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowUp className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
            <p className="mt-1.5 flex items-center justify-between px-1 text-[9px] text-[var(--text-4)]">
              <span className="flex items-center gap-1">
                <StatusPill status={repository.status} />
              </span>
              <span>Powered by the configured Gemini model · {formatNumber(messages.length)} messages</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
