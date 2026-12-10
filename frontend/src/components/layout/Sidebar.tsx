import { NavLink, useNavigate } from 'react-router-dom'
import { useCallback, useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  ChevronDown,
  ChevronRight,
  Code2,
  FolderGit2,
  LogOut,
  MessageSquare,
  Moon,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Plug,
  Sun,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react'
import { Brand, CypherMark } from '@/components/brand'
import { Avatar } from '@/components/ui'
import { cn, repoDisplayName } from '@/lib/utils'
import { authFetch } from '@/config/api'
import { useAuth } from '@/contexts/AuthContext'
import { useTheme } from '@/contexts/ThemeContext'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { useToast } from '@/contexts/ToastContext'
import { useDeleteRepository, useHealth } from '@/hooks/queries'
import { DeleteRepositoryModal } from '@/features/repositories/DeleteRepositoryModal'
import { getErrorMessage } from '@/lib/api'

function HealthPill() {
  const { data, isError } = useHealth()
  const connected = !isError && data?.status === 'ok' && data?.neo4j === 'connected'
  const degraded = !isError && data?.status === 'degraded'
  return (
    <div
      className={cn(
        'flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[10px] font-medium',
        connected
          ? 'border-[var(--success)]/20 bg-[color-mix(in_srgb,var(--success)_7%,transparent)] text-[var(--success)]'
          : degraded
            ? 'border-[var(--warning)]/20 bg-[color-mix(in_srgb,var(--warning)_7%,transparent)] text-[var(--warning)]'
            : 'border-[var(--border)] bg-[var(--panel-2)] text-[var(--text-3)]',
      )}
      title={
        isError
          ? 'Cannot reach the CYPHER API'
          : connected
            ? 'API and Neo4j are connected'
            : 'API is reachable but the graph database is degraded'
      }
    >
      <span className="relative flex h-1.5 w-1.5">
        <span
          className={cn(
            'absolute inline-flex h-full w-full rounded-full opacity-60',
            connected ? 'bg-[var(--success)]' : degraded ? 'bg-[var(--warning)]' : 'bg-[var(--text-4)]',
          )}
        />
      </span>
      {isError ? 'API offline' : connected ? 'All systems healthy' : degraded ? 'Degraded' : 'Connecting…'}
    </div>
  )
}

function SidebarContent({
  collapsed,
  onToggleCollapse,
  onNavigate,
  mobile,
}: {
  collapsed: boolean
  onToggleCollapse?: () => void
  onNavigate?: () => void
  mobile?: boolean
}) {
  const { user, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const { repositories, selectedRepositoryId, setSelectedRepositoryId, requestUpload } = useWorkspace()
  const { toast } = useToast()
  const deleteRepo = useDeleteRepository()
  const [expandedSelection, setExpandedRepoId] = useState<string | null | undefined>(undefined)
  const expandedRepoId = expandedSelection === undefined ? selectedRepositoryId : expandedSelection
  const [repoToDelete, setRepoToDelete] = useState<{ id: string; name: string } | null>(null)
  const [subChatsByRepo, setSubChatsByRepo] = useState<Record<string, Array<{ id: number; title: string }>>>({})
  const [activeSubChatId, setActiveSubChatId] = useState<number | null>(() => {
    if (!selectedRepositoryId) return null
    const saved = localStorage.getItem(`cypher_active_chat_id_${selectedRepositoryId}`)
    return saved ? Number(saved) : null
  })
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const fetchSessions = useCallback(async (repoId: string) => {
    try {
      const res = await authFetch(`/api/v1/chat/${repoId}/sessions`)
      if (!res.ok) return []
      const data = await res.json()
      const list = Array.isArray(data) ? data : []
      setSubChatsByRepo((prev) => ({ ...prev, [repoId]: list }))
      return list
    } catch {
      return []
    }
  }, [])

  useEffect(() => {
    if (expandedRepoId && repositories.some((repo) => repo.repository_id === expandedRepoId)) {
      void fetchSessions(expandedRepoId)
    }
  }, [expandedRepoId, fetchSessions, repositories])

  const selectChatSession = (repoId: string, chatId: number | null) => {
    setActiveSubChatId(chatId)
    if (chatId !== null) {
      localStorage.setItem(`cypher_active_chat_id_${repoId}`, String(chatId))
    } else {
      localStorage.removeItem(`cypher_active_chat_id_${repoId}`)
    }
    window.dispatchEvent(new CustomEvent('cypher:chat-selected', { detail: { repoId, chatId } }))
  }

  const handleLogout = () => {
    queryClient.clear()
    logout()
    navigate('/auth')
  }

  const handleSelectRepo = (repoId: string, targetPath?: string) => {
    setSelectedRepositoryId(repoId)
    localStorage.setItem('cypher_active_repo_id', repoId)
    onNavigate?.()
    if (targetPath) navigate(targetPath)
  }

  const handleOpenFirstOrActiveChat = async (repoId: string) => {
    let existing = subChatsByRepo[repoId] ?? (await fetchSessions(repoId))
    if (existing.length === 0) {
      try {
        const res = await authFetch(`/api/v1/chat/${repoId}/sessions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Chat 1' }),
        })
        if (res.ok) {
          const created = await res.json()
          existing = [created]
          setSubChatsByRepo((prev) => ({ ...prev, [repoId]: existing }))
        }
      } catch {
        /* ignore */
      }
    }
    const targetId =
      existing.find((c) => c.id === activeSubChatId)?.id ?? existing[0]?.id ?? null
    selectChatSession(repoId, targetId)
    handleSelectRepo(repoId, '/app/chat')
  }

  const handleCreateNewChat = async (repoId: string) => {
    try {
      const res = await authFetch(`/api/v1/chat/${repoId}/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      if (res.ok) {
        const created = await res.json()
        setSubChatsByRepo((prev) => ({
          ...prev,
          [repoId]: [...(prev[repoId] ?? []), created],
        }))
        selectChatSession(repoId, created.id)
        handleSelectRepo(repoId, '/app/chat')
      }
    } catch (err) {
      toast({ title: 'Could not create chat', description: String(err), variant: 'error' })
    }
  }

  const handleDeleteSubChat = async (repoId: string, subChatId: number, title: string) => {
    const confirmed = window.confirm(
      `Delete "${title}" permanently? This will wipe its chat history from the database.`,
    )
    if (!confirmed) return

    try {
      await authFetch(`/api/v1/chat/${repoId}/sessions/${subChatId}`, { method: 'DELETE' })
    } catch {
      /* ignore */
    }

    const updated = (subChatsByRepo[repoId] ?? []).filter((c) => c.id !== subChatId)
    setSubChatsByRepo((prev) => ({ ...prev, [repoId]: updated }))
    if (activeSubChatId === subChatId) {
      const nextId = updated[0]?.id ?? null
      selectChatSession(repoId, nextId)
    }
  }

  const handleConfirmDeleteRepo = async () => {
    if (!repoToDelete) return
    const { id: repoId, name } = repoToDelete
    try {
      await deleteRepo.mutateAsync(repoId)
      const nextSubChats = { ...subChatsByRepo }
      delete nextSubChats[repoId]
      setSubChatsByRepo(nextSubChats)
      localStorage.removeItem(`cypher_active_chat_id_${repoId}`)
      if (localStorage.getItem('cypher_active_repo_id') === repoId) {
        localStorage.removeItem('cypher_active_repo_id')
      }
      window.dispatchEvent(new CustomEvent('cypher:chat-cleared', { detail: { repoId } }))
      toast({ title: `Deleted ${repoDisplayName(name)}`, variant: 'success' })
      setRepoToDelete(null)
      if (selectedRepositoryId === repoId) {
        navigate('/app')
      }
    } catch (err) {
      toast({
        title: 'Delete failed',
        description: getErrorMessage(err),
        variant: 'error',
      })
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div
        className={cn(
          'flex h-[60px] shrink-0 items-center border-b border-[var(--border)] px-3',
          collapsed ? 'justify-center' : 'justify-between',
        )}
      >
        {collapsed ? (
          <NavLink to="/app" onClick={onNavigate} aria-label="CYPHER home">
            <CypherMark className="h-8 w-8" />
          </NavLink>
        ) : (
          <NavLink to="/app" onClick={onNavigate} className="flex items-center" aria-label="CYPHER home">
            <Brand tagline />
          </NavLink>
        )}
        {mobile ? (
          <button
            type="button"
            onClick={onNavigate}
            className="rounded-md p-1.5 text-[var(--text-3)] hover:bg-[var(--panel-3)] hover:text-[var(--text)]"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        ) : onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="rounded-md p-1.5 text-[var(--text-4)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text)]"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        ) : null}
      </div>

      <div className="p-2.5 border-b border-[var(--border)]">
        <button
          type="button"
          onClick={() => {
            onNavigate?.()
            requestUpload()
          }}
          title="New Upload or Paste GitHub URL"
          className={cn(
            'flex items-center justify-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--panel-2)] text-xs font-medium text-[var(--text)] transition-colors hover:bg-[var(--panel-3)] cursor-pointer',
            collapsed ? 'h-9 w-9 mx-auto' : 'w-full px-3 py-2',
          )}
        >
          <UploadCloud className="h-4 w-4 shrink-0 text-[var(--accent)]" />
          {!collapsed && <span>New Upload</span>}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-3">
        {!collapsed && (
          <p className="px-2.5 pb-2 text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--text-4)]">
            Repositories ({repositories.length})
          </p>
        )}

        {repositories.length === 0 ? (
          !collapsed && (
            <p className="px-2.5 py-3 text-xs text-[var(--text-3)]">
              No repositories uploaded yet.
            </p>
          )
        ) : (
          <div className="space-y-1">
            {repositories.map((repo) => {
              const isSelected = repo.repository_id === selectedRepositoryId
              const isExpanded = expandedRepoId === repo.repository_id
              return (
                <div key={repo.repository_id} className="space-y-1">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        handleSelectRepo(repo.repository_id)
                        setExpandedRepoId((prev) =>
                          prev === repo.repository_id ? null : repo.repository_id,
                        )
                      }}
                      title={collapsed ? repoDisplayName(repo.name) : undefined}
                      className={cn(
                        'sidebar-item flex-1 min-w-0 text-left cursor-pointer',
                        isSelected && 'active',
                        collapsed && 'justify-center px-0',
                      )}
                    >
                      <FolderGit2 className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                      {!collapsed && (
                        <>
                          <span className="truncate flex-1">{repoDisplayName(repo.name)}</span>
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-3)]" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-3)]" />
                          )}
                        </>
                      )}
                    </button>
                    {!collapsed && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setRepoToDelete({
                            id: repo.repository_id,
                            name: repoDisplayName(repo.name),
                          })
                        }}
                        className="rounded-md p-1.5 text-[var(--text-4)] hover:bg-[var(--danger)]/10 hover:text-[var(--danger)] transition-colors cursor-pointer shrink-0"
                        title={`Delete ${repoDisplayName(repo.name)}`}
                        aria-label={`Delete ${repoDisplayName(repo.name)}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {!collapsed && isExpanded && (
                    <div className="ml-4 pl-2.5 space-y-0.5">
                      <div className="flex items-center">
                        <button
                          type="button"
                          onClick={() => handleOpenFirstOrActiveChat(repo.repository_id)}
                          className="flex flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-xs text-[var(--text-2)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text)] cursor-pointer min-w-0"
                        >
                          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                          <span className="truncate">Chat with this repo</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleCreateNewChat(repo.repository_id)
                          }}
                          className="rounded-md p-1 text-[var(--text-3)] hover:bg-[var(--panel-3)] hover:text-[var(--text)] cursor-pointer"
                          title="New chat in this repo"
                          aria-label="New chat in this repo"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {(subChatsByRepo[repo.repository_id] ?? []).map((sub) => (
                        <div
                          key={sub.id}
                          className={cn(
                            'group/sub flex items-center justify-between rounded-md pl-5 pr-1 py-1 text-[11px] transition-colors',
                            activeSubChatId === sub.id
                              ? 'bg-[var(--panel-3)] text-[var(--text)] font-medium'
                              : 'text-[var(--text-3)] hover:bg-[var(--panel-3)] hover:text-[var(--text)]',
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              selectChatSession(repo.repository_id, sub.id)
                              handleSelectRepo(repo.repository_id, '/app/chat')
                            }}
                            className="flex flex-1 items-center gap-2 min-w-0 text-left cursor-pointer"
                          >
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                            <span className="truncate">{sub.title}</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleDeleteSubChat(repo.repository_id, sub.id, sub.title)
                            }}
                            className="rounded p-1 text-[var(--text-4)] hover:bg-[var(--danger)]/10 hover:text-[var(--danger)] cursor-pointer"
                            title={`Delete ${sub.title}`}
                            aria-label={`Delete ${sub.title}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => handleSelectRepo(repo.repository_id, '/app/map')}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-[var(--text-2)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text)] cursor-pointer"
                      >
                        <Network className="h-3.5 w-3.5 text-[var(--accent-2)]" />
                        <span>Repository architecture</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectRepo(repo.repository_id, '/app/connect-ai')}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-[var(--text-2)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text)] cursor-pointer"
                      >
                        <Plug className="h-3.5 w-3.5 text-[var(--accent-2)]" />
                        <span>Connect AI</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectRepo(repo.repository_id, '/app/explorer')}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-[var(--text-2)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text)] cursor-pointer"
                      >
                        <Code2 className="h-3.5 w-3.5 text-[var(--success)]" />
                        <span>Explore files</span>
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </nav>

      <div className="shrink-0 border-t border-[var(--border)] p-2.5">
        {!collapsed ? (
          <div className="mb-2 px-0.5">
            <HealthPill />
          </div>
        ) : null}

        <div className={cn('flex items-center gap-1', collapsed ? 'flex-col' : 'justify-between')}>
          <div className={cn('flex min-w-0 items-center gap-2', collapsed && 'justify-center')}>
            <Avatar email={user?.email} size="sm" />
            {!collapsed ? (
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium text-[var(--text)]">
                  {user?.email?.split('@')[0] ?? 'Developer'}
                </p>
                <p className="truncate text-[10px] text-[var(--text-4)]">{user?.email}</p>
              </div>
            ) : null}
          </div>
          <div className={cn('flex items-center gap-0.5', collapsed && 'flex-col')}>
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-md p-1.5 text-[var(--text-3)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text)]"
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
            {!collapsed ? (
              <button
                type="button"
                onClick={() => {
                  onNavigate?.()
                  navigate('/app/settings')
                }}
                className="rounded-md p-1.5 text-[var(--text-3)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text)]"
                title="Account settings"
                aria-label="Account settings"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-md p-1.5 text-[var(--text-3)] transition-colors hover:bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] hover:text-[var(--danger)]"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
      <DeleteRepositoryModal
        open={Boolean(repoToDelete)}
        name={repoToDelete?.name ?? ''}
        loading={deleteRepo.isPending}
        onClose={() => setRepoToDelete(null)}
        onConfirm={handleConfirmDeleteRepo}
      />
    </div>
  )
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: {
  collapsed: boolean
  onToggleCollapse: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
}) {
  return (
    <>
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 hidden border-r border-[var(--border)] glass-chrome transition-[width] duration-200 lg:block',
          collapsed ? 'w-[68px]' : 'w-[252px]',
        )}
      >
        <SidebarContent collapsed={collapsed} onToggleCollapse={onToggleCollapse} />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-[var(--scrim)] backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="animate-fade-in absolute inset-y-0 left-0 w-[280px] border-r border-[var(--border-strong)] glass-chrome shadow-2xl">
            <SidebarContent collapsed={false} onNavigate={onCloseMobile} mobile />
          </aside>
        </div>
      ) : null}
    </>
  )
}

export function SidebarCollapseHint() {
  return (
    <span className="hidden items-center gap-1 text-[10px] text-[var(--text-4)]">
      <PanelLeftClose className="h-3 w-3" /> Collapse
    </span>
  )
}
