import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { CommandPalette } from './CommandPalette'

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
  const location = useLocation()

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
        <Topbar onOpenMobileNav={() => setMobileOpen(true)} />
        <main className="relative flex-1">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[260px] overflow-hidden opacity-60"
          >
            <div className="absolute -top-40 left-1/3 h-72 w-[38rem] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(124,92,255,0.14),transparent_65%)] blur-2xl" />
            <div className="absolute -top-32 right-0 h-64 w-[26rem] rounded-full bg-[radial-gradient(circle,rgba(77,159,255,0.08),transparent_65%)] blur-2xl" />
          </div>
          <div className="relative mx-auto w-full max-w-[1480px] px-4 py-6 sm:px-6 sm:py-8">
            <Outlet />
          </div>
        </main>
        <footer className="border-t border-[var(--border)] px-6 py-4">
          <div className="flex flex-col items-start justify-between gap-2 text-[10px] text-[var(--text-4)] sm:flex-row sm:items-center">
            <span>CYPHER · Understand your code. Visualize everything.</span>
            <span className="font-mono">
              {import.meta.env.VITE_API_BASE_URL || '/api/v1'} · local workspace
            </span>
          </div>
        </footer>
      </div>
      <CommandPalette />
    </div>
  )
}
