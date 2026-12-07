import {
  Boxes,
  Code2,
  FileBarChart2,
  FolderGit2,
  LayoutDashboard,
  MessageSquareText,
  Network,
  Radar,
  Settings,
  Share2,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  end?: boolean
  description: string
}

export const primaryNav: NavItem[] = [
  {
    label: 'Overview',
    to: '/app',
    icon: LayoutDashboard,
    end: true,
    description: 'Workspace intelligence at a glance',
  },
  {
    label: 'Repositories',
    to: '/app/repositories',
    icon: FolderGit2,
    description: 'Upload, import and manage codebases',
  },
  {
    label: 'Code Explorer',
    to: '/app/explorer',
    icon: Code2,
    description: 'Browse source files and symbols',
  },
  {
    label: 'AI Code Chat',
    to: '/app/chat',
    icon: MessageSquareText,
    description: 'Ask questions about your codebase',
  },
  {
    label: 'Knowledge Graph',
    to: '/app/graph',
    icon: Network,
    description: 'Explore nodes and relationships',
  },
  {
    label: 'Dependencies',
    to: '/app/dependencies',
    icon: Share2,
    description: 'Imports, cycles and external packages',
  },
  {
    label: 'API Explorer',
    to: '/app/api-explorer',
    icon: Radar,
    description: 'Inspect the live CYPHER API',
  },
  {
    label: 'Analysis Reports',
    to: '/app/reports',
    icon: FileBarChart2,
    description: 'Evidence-backed repository reports',
  },
]

export const secondaryNav: NavItem[] = [
  {
    label: 'Settings',
    to: '/app/settings',
    icon: Settings,
    description: 'Profile, appearance and workspace',
  },
]

export const allNav = [...primaryNav, ...secondaryNav]

export function navForPath(pathname: string): NavItem | undefined {
  if (pathname === '/app' || pathname === '/app/') return primaryNav[0]
  return allNav.find((item) => item.to !== '/app' && pathname.startsWith(item.to))
}

export const appIcon = Boxes
