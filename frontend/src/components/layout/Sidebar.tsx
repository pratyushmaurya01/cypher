import { NavLink, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  X,
  Activity,
} from 'lucide-react'
import { Brand, CypherMark } from '@/components/brand'
import { Avatar, Badge } from '@/components/ui'
import { primaryNav, secondaryNav } from '@/lib/navigation'
import { cn, pluralize } from '@/lib/utils'
import { useAuth } from '@/contexts/AuthContext'
import { useTheme } from '@/contexts/ThemeContext'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { useHealth } from '@/hooks/queries'
import { RepoSwitcher } from './RepoSwitcher'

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
  const { repositories, selectedRepository } = useWorkspace()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const handleLogout = () => {
    queryClient.clear()
    logout()
    navigate('/auth')
  }

  const renderNav = (items: typeof primaryNav) =>
    items.map((item) => {
      const Icon = item.icon
      return (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          title={collapsed ? item.label : undefined}
          className={({ isActive }) =>
            cn('sidebar-item group', isActive && 'active', collapsed && 'justify-center px-0')
          }
        >
          <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} />
          {!collapsed ? <span className="truncate">{item.label}</span> : null}
          {!collapsed && item.label === 'Repositories' && repositories.length > 0 ? (
            <span className="ml-auto rounded-full bg-[var(--panel-3)] px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--text-3)]">
              {repositories.length}
            </span>
          ) : null}
        </NavLink>
      )
    })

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

      {!collapsed ? (
        <div className="border-b border-[var(--border)] px-3 py-3">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-4)]">
              Workspace
            </p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <p className="min-w-0 truncate text-xs font-medium text-[var(--text)]">
                Personal workspace
              </p>
              <Badge tone="neutral" className="shrink-0 text-[10px]">
                {repositories.length} {pluralize(repositories.length, 'repo')}
              </Badge>
            </div>
            <div className="mt-2.5">
              <RepoSwitcher />
            </div>
          </div>
        </div>
      ) : (
        <div className="flex justify-center border-b border-[var(--border)] py-3">
          <RepoSwitcher compact />
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-2 py-3">
        {!collapsed ? (
          <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--text-4)]">
            Code intelligence
          </p>
        ) : null}
        <div className="space-y-0.5">{renderNav(primaryNav)}</div>

        <div className="my-3 h-px bg-[var(--border)]" />
        {!collapsed ? (
          <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--text-4)]">
            Account
          </p>
        ) : null}
        <div className="space-y-0.5">{renderNav(secondaryNav)}</div>

        {!collapsed && selectedRepository ? (
          <div className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-2.5">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-4)]">
              <Activity className="h-3 w-3" />
              Active analysis
            </div>
            <p className="mt-1.5 truncate text-[11px] font-medium text-[var(--text-2)]">
              {selectedRepository.name}
            </p>
            <div className="mt-1.5 flex items-center justify-between text-[10px] text-[var(--text-4)]">
              <span>Snapshot v{selectedRepository.current_version}</span>
              <span className={selectedRepository.status === 'analyzed' ? 'text-[var(--success)]' : 'text-[var(--warning)]'}>
                {selectedRepository.status}
              </span>
            </div>
          </div>
        ) : null}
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
          'fixed inset-y-0 left-0 z-40 hidden border-r border-[var(--border)] bg-[var(--panel)]/80 backdrop-blur-xl transition-[width] duration-200 lg:block',
          collapsed ? 'w-[68px]' : 'w-[252px]',
        )}
      >
        <SidebarContent collapsed={collapsed} onToggleCollapse={onToggleCollapse} />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="animate-fade-in absolute inset-y-0 left-0 w-[280px] border-r border-[var(--border-strong)] bg-[var(--panel)] shadow-2xl">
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
      <ChevronLeft className="h-3 w-3" /> Collapse
    </span>
  )
}
