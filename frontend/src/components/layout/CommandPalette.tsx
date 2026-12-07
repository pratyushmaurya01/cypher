import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Box,
  Code2,
  FileCode2,
  FolderGit2,
  Moon,
  Plus,
  Search,
  Sun,
  UploadCloud,
} from 'lucide-react'
import { Modal } from '@/components/ui'
import { useTheme } from '@/contexts/ThemeContext'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { useEntities } from '@/hooks/queries'
import { allNav } from '@/lib/navigation'
import { cn, repoDisplayName, shortId } from '@/lib/utils'

interface PaletteItem {
  key: string
  section: string
  label: string
  hint?: string
  icon: React.ReactNode
  run: () => void
}

export function CommandPalette() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const { repositories, selectedRepository, setSelectedRepositoryId } = useWorkspace()
  const { theme, toggleTheme } = useTheme()

  const { data: entities } = useEntities(selectedRepository?.repository_id, { limit: 600 })

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen((value) => !value)
      }
    }
    const onOpen = () => setOpen(true)
    window.addEventListener('keydown', onKey)
    window.addEventListener('cypher:open-command-palette', onOpen)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('cypher:open-command-palette', onOpen)
    }
  }, [])

  useEffect(() => {
    if (open) {
      setQuery('')
      setActive(0)
      window.setTimeout(() => inputRef.current?.focus(), 30)
    }
  }, [open])

  const items = useMemo<PaletteItem[]>(() => {
    const base: PaletteItem[] = []

    base.push({
      key: 'nav-overview',
      section: 'Navigate',
      label: 'Overview',
      hint: 'Workspace intelligence',
      icon: <ArrowRight className="h-3.5 w-3.5" />,
      run: () => navigate('/app'),
    })

    allNav.forEach((item) => {
      const Icon = item.icon
      base.push({
        key: `nav-${item.to}`,
        section: 'Navigate',
        label: item.label,
        hint: item.description,
        icon: <Icon className="h-3.5 w-3.5" />,
        run: () => navigate(item.to),
      })
    })

    base.push(
      {
        key: 'action-upload',
        section: 'Actions',
        label: 'Upload a repository',
        hint: 'Analyze a Python ZIP archive',
        icon: <UploadCloud className="h-3.5 w-3.5" />,
        run: () => navigate('/app/repositories?upload=1'),
      },
      {
        key: 'action-import',
        section: 'Actions',
        label: 'Import from GitHub',
        hint: 'Analyze a public GitHub repository',
        icon: <Plus className="h-3.5 w-3.5" />,
        run: () => navigate('/app/repositories?github=1'),
      },
      {
        key: 'action-theme',
        section: 'Actions',
        label: theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
        icon: theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />,
        run: toggleTheme,
      },
    )

    repositories.forEach((repo) => {
      base.push({
        key: `repo-${repo.repository_id}`,
        section: 'Repositories',
        label: repoDisplayName(repo.name),
        hint: `${shortId(repo.repository_id)} · ${repo.status}`,
        icon: <FolderGit2 className="h-3.5 w-3.5" />,
        run: () => {
          setSelectedRepositoryId(repo.repository_id)
          navigate(`/app/repositories/${repo.repository_id}`)
        },
      })
    })

    if (selectedRepository) {
      ;(entities ?? []).slice(0, 150).forEach((entity) => {
        const icon =
          entity.kind === 'Class' ? (
            <Box className="h-3.5 w-3.5" />
          ) : entity.kind === 'Module' ? (
            <FileCode2 className="h-3.5 w-3.5" />
          ) : (
            <Code2 className="h-3.5 w-3.5" />
          )
        base.push({
          key: `entity-${entity.id}`,
          section: `Symbols · ${repoDisplayName(selectedRepository.name)}`,
          label: entity.qualified_name || entity.name,
          hint: entity.file_path ? `${entity.file_path}${entity.line ? `:${entity.line}` : ''}` : undefined,
          icon,
          run: () => {
            const params = new URLSearchParams()
            if (entity.file_path) params.set('file', entity.file_path)
            if (entity.line) params.set('line', String(entity.line))
            navigate(`/app/explorer?${params.toString()}`)
          },
        })
      })
    }

    const value = query.trim().toLowerCase()
    if (!value) return base.slice(0, 24)
    return base
      .filter(
        (item) =>
          item.label.toLowerCase().includes(value) ||
          item.section.toLowerCase().includes(value) ||
          item.hint?.toLowerCase().includes(value),
      )
      .slice(0, 30)
  }, [entities, navigate, query, repositories, selectedRepository, setSelectedRepositoryId, theme, toggleTheme])

  useEffect(() => {
    setActive((current) => Math.min(current, Math.max(items.length - 1, 0)))
  }, [items.length])

  const grouped = useMemo(() => {
    const groups: { section: string; items: PaletteItem[] }[] = []
    items.forEach((item) => {
      const existing = groups.find((group) => group.section === item.section)
      if (existing) existing.items.push(item)
      else groups.push({ section: item.section, items: [item] })
    })
    return groups
  }, [items])

  const runAt = (index: number) => {
    const item = items[index]
    if (!item) return
    setOpen(false)
    item.run()
  }

  let flatIndex = -1

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      size="lg"
      className="overflow-hidden"
    >
      <div className="-mx-5 -my-4">
        <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-[var(--text-3)]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActive(0)
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                setActive((current) => Math.min(current + 1, items.length - 1))
              } else if (event.key === 'ArrowUp') {
                event.preventDefault()
                setActive((current) => Math.max(current - 1, 0))
              } else if (event.key === 'Enter') {
                event.preventDefault()
                runAt(active)
              }
            }}
            placeholder="Search commands, repositories, symbols…"
            className="h-6 w-full bg-transparent text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-4)]"
            aria-label="Command palette search"
          />
          <kbd className="kbd">esc</kbd>
        </div>

        <div className="max-h-[min(62vh,520px)] overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <p className="text-sm font-medium text-[var(--text-2)]">No matches</p>
              <p className="mt-1 text-xs text-[var(--text-4)]">
                Try a repository name, symbol, or navigation command.
              </p>
            </div>
          ) : (
            grouped.map((group) => (
              <div key={group.section} className="mb-1.5">
                <p className="px-2.5 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-4)]">
                  {group.section}
                </p>
                {group.items.map((item) => {
                  flatIndex += 1
                  const index = flatIndex
                  const selected = index === active
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onMouseEnter={() => setActive(index)}
                      onClick={() => runAt(index)}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors',
                        selected
                          ? 'bg-[var(--accent-glow-soft)] text-[var(--text)]'
                          : 'text-[var(--text-2)] hover:bg-[var(--panel-3)]',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-6 w-6 shrink-0 items-center justify-center rounded-md border',
                          selected
                            ? 'border-[var(--border-accent)] bg-[var(--panel-2)] text-[var(--accent)]'
                            : 'border-[var(--border)] bg-[var(--panel-2)] text-[var(--text-3)]',
                        )}
                      >
                        {item.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium">{item.label}</span>
                        {item.hint ? (
                          <span className="mt-0.5 block truncate text-[10px] text-[var(--text-4)]">
                            {item.hint}
                          </span>
                        ) : null}
                      </span>
                      {selected ? (
                        <span className="kbd shrink-0">↵</span>
                      ) : null}
                    </button>
                  )
                })}
              </div>
            ))
          )}
        </div>
        <div className="flex items-center justify-between border-t border-[var(--border)] px-4 py-2 text-[10px] text-[var(--text-4)]">
          <span className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd className="kbd">↑</kbd>
              <kbd className="kbd">↓</kbd> navigate
            </span>
            <span className="flex items-center gap-1">
              <kbd className="kbd">↵</kbd> open
            </span>
          </span>
          <span>
            {selectedRepository
              ? `Symbols scoped to ${repoDisplayName(selectedRepository.name)}`
              : 'Select a repository to search symbols'}
          </span>
        </div>
      </div>
    </Modal>
  )
}
