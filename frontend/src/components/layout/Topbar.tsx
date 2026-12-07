import { useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  ChevronDown,
  Command,
  FolderGit2,
  Inbox,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  UserRound,
  Bell,
  ArrowUpRight,
} from 'lucide-react'
import { Avatar, Badge, Dropdown, DropdownItem, DropdownLabel, DropdownSeparator } from '@/components/ui'
import { useAuth } from '@/contexts/AuthContext'
import { useTheme } from '@/contexts/ThemeContext'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { navForPath } from '@/lib/navigation'
import { cn, repoDisplayName, timeAgo } from '@/lib/utils'
import { RepoSwitcher, RepoStatusDot } from './RepoSwitcher'

export function openCommandPalette() {
  window.dispatchEvent(new CustomEvent('cypher:open-command-palette'))
}

export function Topbar({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const { repositories, selectedRepository } = useWorkspace()
  const queryClient = useQueryClient()

  const nav = navForPath(location.pathname)

  const recentRepositories = useMemo(
    () =>
      [...repositories]
        .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
        .slice(0, 6),
    [repositories],
  )

  const recentCount = useMemo(() => {
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000
    return repositories.filter((repo) => new Date(repo.updated_at).getTime() > dayAgo).length
  }, [repositories])

  const handleLogout = () => {
    queryClient.clear()
    logout()
    navigate('/auth')
  }

  return (
    <header className="sticky top-0 z-30 flex h-[60px] items-center gap-3 border-b border-[var(--border)] bg-[var(--bg)]/80 px-4 backdrop-blur-xl sm:px-6">
      <button
        type="button"
        onClick={onOpenMobileNav}
        className="rounded-md p-1.5 text-[var(--text-2)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text)] lg:hidden"
        aria-label="Open navigation"
      >
        <Menu className="h-5 w-5" />
      </button>

      <div className="hidden min-w-0 items-center gap-2 md:flex">
        <span className="text-xs text-[var(--text-4)]">Workspace</span>
        <span className="text-xs text-[var(--text-4)]">/</span>
        <span className="truncate text-xs font-semibold text-[var(--text)]">
          {nav?.label ?? 'Overview'}
        </span>
        {selectedRepository ? (
          <>
            <span className="hidden text-xs text-[var(--text-4)] xl:inline">·</span>
            <span className="hidden max-w-[180px] truncate text-xs text-[var(--text-3)] xl:inline">
              {repoDisplayName(selectedRepository.name)}
            </span>
          </>
        ) : null}
      </div>

      <div className="flex flex-1 items-center justify-end gap-2">
        <button
          type="button"
          onClick={openCommandPalette}
          className="group hidden h-9 w-full max-w-[340px] items-center gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-3 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--panel-3)] sm:flex"
          aria-label="Open search and command palette"
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-4)] transition-colors group-hover:text-[var(--text-2)]" />
          <span className="flex-1 truncate text-xs text-[var(--text-4)]">
            Search repositories, files, symbols…
          </span>
          <span className="flex items-center gap-0.5">
            <kbd className="kbd">Ctrl</kbd>
            <kbd className="kbd">K</kbd>
          </span>
        </button>

        <button
          type="button"
          onClick={openCommandPalette}
          className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-2 text-[var(--text-3)] transition-colors hover:text-[var(--text)] sm:hidden"
          aria-label="Search"
        >
          <Search className="h-4 w-4" />
        </button>

        <div className="hidden md:block">
          <RepoSwitcher />
        </div>

        <Dropdown
          width="w-[min(92vw,360px)]"
          trigger={
            <button
              type="button"
              className="relative rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-2 text-[var(--text-3)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text)]"
              aria-label="Workspace activity"
            >
              <Bell className="h-4 w-4" />
              {recentCount > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[var(--accent)] px-0.5 text-[8px] font-bold text-white">
                  {recentCount > 9 ? '9+' : recentCount}
                </span>
              ) : null}
            </button>
          }
        >
          <div className="flex items-center justify-between px-2.5 py-1.5">
            <span className="text-xs font-semibold text-[var(--text)]">Recent activity</span>
            <Badge tone="neutral" className="text-[9px]">
              {recentCount} in 24h
            </Badge>
          </div>
          <DropdownSeparator />
          {recentRepositories.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-3 py-7 text-center">
              <Inbox className="h-5 w-5 text-[var(--text-4)]" />
              <p className="text-[11px] text-[var(--text-3)]">
                Activity appears here when you analyze a repository.
              </p>
            </div>
          ) : (
            <div className="max-h-[320px] overflow-y-auto">
              {recentRepositories.map((repo) => (
                <button
                  key={repo.repository_id}
                  type="button"
                  onClick={() => navigate(`/app/repositories/${repo.repository_id}`)}
                  className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[var(--panel-3)]"
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--panel-2)]">
                    <FolderGit2 className="h-3 w-3 text-[var(--text-3)]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[11px] font-medium text-[var(--text)]">
                        {repoDisplayName(repo.name)}
                      </span>
                      <RepoStatusDot status={repo.status} />
                    </span>
                    <span className="mt-0.5 block text-[10px] text-[var(--text-4)]">
                      {repo.status === 'analyzed' ? 'Analysis completed' : `Status: ${repo.status}`} ·{' '}
                      {timeAgo(repo.updated_at)}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
          <DropdownSeparator />
          <button
            type="button"
            onClick={() => navigate('/app/repositories')}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[11px] font-medium text-[var(--text-2)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text)]"
          >
            View all repositories
            <ArrowUpRight className="h-3 w-3" />
          </button>
        </Dropdown>

        <Dropdown
          width="w-64"
          trigger={
            <button
              type="button"
              className="flex items-center gap-1.5 rounded-full p-0.5 transition-opacity hover:opacity-90"
              aria-label="Account menu"
            >
              <Avatar email={user?.email} size="md" />
              <ChevronDown className="hidden h-3 w-3 text-[var(--text-4)] sm:block" />
            </button>
          }
        >
          <div className="flex items-center gap-2.5 px-2.5 py-2">
            <Avatar email={user?.email} size="md" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[var(--text)]">
                {user?.email?.split('@')[0] ?? 'Developer'}
              </p>
              <p className="truncate text-[10px] text-[var(--text-4)]">{user?.email}</p>
            </div>
          </div>
          <DropdownSeparator />
          <DropdownLabel>Account</DropdownLabel>
          <DropdownItem
            icon={<UserRound className="h-3.5 w-3.5" />}
            onClick={() => navigate('/app/settings')}
          >
            Profile & settings
          </DropdownItem>
          <DropdownItem
            icon={theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            onClick={toggleTheme}
          >
            {theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          </DropdownItem>
          <DropdownItem
            icon={<Command className="h-3.5 w-3.5" />}
            onClick={openCommandPalette}
          >
            Command palette
          </DropdownItem>
          <DropdownSeparator />
          <DropdownItem icon={<LogOut className="h-3.5 w-3.5" />} danger onClick={handleLogout}>
            Sign out
          </DropdownItem>
        </Dropdown>
      </div>
    </header>
  )
}
