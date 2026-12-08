import { useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Menu } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Sidebar } from './Sidebar'
import { CommandPalette } from './CommandPalette'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { UploadModal } from '@/components/chat/UploadModal'

const SIDEBAR_KEY = 'cypher.sidebarCollapsed'

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === '1'
    } catch {
      return false
    }
  })
  const [mobileOpen, setMobileOpen] = useState(false)
  const [uploadOpen, setUploadOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { openUploadSignal, refetch, setSelectedRepositoryId } = useWorkspace()

  useEffect(() => {
    if (openUploadSignal > 0) {
      setUploadOpen(true)
    }
  }, [openUploadSignal])

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0')
    } catch {
      /* ignore */
    }
  }, [collapsed])

  useEffect(() => {
    setMobileOpen(false)
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [location.pathname])

  return (
    <div className="min-h-dvh bg-[var(--bg)]">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((value) => !value)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div
        className={cn(
          'flex min-h-dvh flex-col transition-[padding] duration-200',
          collapsed ? 'lg:pl-[68px]' : 'lg:pl-[252px]',
        )}
      >
        <main className="relative flex-1">
          <div className="flex items-center px-4 pt-3 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-2 text-[var(--text-2)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text)]"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[260px] overflow-hidden opacity-60"
          >
            <div className="absolute -top-40 left-1/3 h-72 w-[38rem] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(124,92,255,0.14),transparent_65%)] blur-2xl" />
            <div className="absolute -top-32 right-0 h-64 w-[26rem] rounded-full bg-[radial-gradient(circle,rgba(77,159,255,0.08),transparent_65%)] blur-2xl" />
          </div>
          <div className="relative w-full px-4 py-5 sm:px-6 sm:py-6">
            <Outlet />
          </div>
        </main>
      </div>
      <CommandPalette />
      <UploadModal
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploadSuccess={(repo) => {
          setUploadOpen(false)
          refetch()
          if (repo?.id) {
            setSelectedRepositoryId(repo.id)
            localStorage.setItem('cypher_active_repo_id', repo.id)
          }
          navigate('/app/chat')
        }}
      />
    </div>
  )
}
