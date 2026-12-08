import { NavLink } from 'react-router-dom'
import { Compass, Database, GitBranch, Map as MapIcon, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'

const TABS = [
  { to: '/app/map', label: 'Repo map', icon: MapIcon },
  { to: '/app/flow', label: 'Request flow', icon: GitBranch },
  { to: '/app/data-model', label: 'Data model', icon: Database },
  { to: '/app/access', label: 'Access', icon: ShieldCheck },
  { to: '/app/tour', label: 'Guided tour', icon: Compass },
]

export function InsightsTabs() {
  return (
    <nav
      aria-label="Visualizer views"
      className="flex items-center gap-1 border-b border-[var(--border)] bg-[var(--panel)] px-4 py-2 overflow-x-auto"
    >
      {TABS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            cn(
              'inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
              isActive
                ? 'bg-[var(--accent-glow-soft)] text-[var(--text)] border border-[var(--border-accent)]'
                : 'text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--panel-hover)] border border-transparent',
            )
          }
        >
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  )
}
