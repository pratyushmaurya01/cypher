import { useMemo, useState } from 'react'
import { ChevronRight, FileCode2, Folder, FolderOpen } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { RepositoryFile } from '@/types'

interface TreeNode {
  name: string
  path: string
  type: 'folder' | 'file'
  children: TreeNode[]
  file?: RepositoryFile
}

function buildTree(files: RepositoryFile[]): TreeNode[] {
  const root: TreeNode[] = []

  const findOrCreateFolder = (nodes: TreeNode[], name: string, path: string): TreeNode => {
    const existing = nodes.find((node) => node.type === 'folder' && node.name === name)
    if (existing) return existing
    const folder: TreeNode = { name, path, type: 'folder', children: [] }
    nodes.push(folder)
    return folder
  }

  files.forEach((file) => {
    const segments = file.path.split('/').filter(Boolean)
    let current = root
    let accumulated = ''
    segments.forEach((segment, index) => {
      accumulated = accumulated ? `${accumulated}/${segment}` : segment
      if (index === segments.length - 1) {
        current.push({
          name: segment,
          path: file.path,
          type: 'file',
          children: [],
          file,
        })
      } else {
        const folder = findOrCreateFolder(current, segment, accumulated)
        current = folder.children
      }
    })
  })

  const sortNodes = (nodes: TreeNode[]): TreeNode[] => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1
      return a.name.localeCompare(b.name)
    })
    nodes.forEach((node) => sortNodes(node.children))
    return nodes
  }

  return sortNodes(root)
}

function TreeRow({
  node,
  depth,
  selectedPath,
  onSelect,
  expandedState,
  toggleExpanded,
}: {
  node: TreeNode
  depth: number
  selectedPath: string | null
  onSelect: (path: string) => void
  expandedState: Record<string, boolean>
  toggleExpanded: (path: string) => void
}) {
  const isFolder = node.type === 'folder'
  const expanded = expandedState[node.path] ?? depth === 0
  const isSelected = !isFolder && node.path === selectedPath

  return (
    <div>
      <button
        type="button"
        onClick={() => (isFolder ? toggleExpanded(node.path) : onSelect(node.path))}
        className={cn(
          'group flex w-full items-center gap-1.5 rounded-md py-1 pr-2 text-left transition-colors',
          isSelected
            ? 'bg-[var(--accent-glow-soft)] text-[var(--text)]'
            : 'text-[var(--text-2)] hover:bg-[var(--panel-3)] hover:text-[var(--text)]',
        )}
        style={{ paddingLeft: `${depth * 12 + 6}px` }}
        title={node.path}
      >
        {isFolder ? (
          <>
            <ChevronRight
              className={cn(
                'h-3 w-3 shrink-0 text-[var(--text-4)] transition-transform',
                expanded && 'rotate-90',
              )}
            />
            {expanded ? (
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[var(--accent-2)]" />
            ) : (
              <Folder className="h-3.5 w-3.5 shrink-0 text-[var(--accent-2)]" />
            )}
          </>
        ) : (
          <>
            <span className="w-3 shrink-0" />
            <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-4)]" />
          </>
        )}
        <span className="min-w-0 flex-1 truncate text-[11.5px]">{node.name}</span>
        {node.file ? (
          <span className="shrink-0 font-mono text-[9px] text-[var(--text-4)] group-hover:text-[var(--text-3)]">
            {node.file.total_lines}
          </span>
        ) : null}
      </button>
      {isFolder && expanded ? (
        <div>
          {node.children.map((child) => (
            <TreeRow
              key={child.path}
              node={child}
              depth={depth + 1}
              selectedPath={selectedPath}
              onSelect={onSelect}
              expandedState={expandedState}
              toggleExpanded={toggleExpanded}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function FileTree({
  files,
  selectedPath,
  onSelect,
  filter,
}: {
  files: RepositoryFile[]
  selectedPath: string | null
  onSelect: (path: string) => void
  filter?: string
}) {
  const [expandedState, setExpandedState] = useState<Record<string, boolean>>({})

  const filtered = useMemo(() => {
    if (!filter?.trim()) return files
    const value = filter.trim().toLowerCase()
    return files.filter(
      (file) =>
        file.path.toLowerCase().includes(value) ||
        file.module_name.toLowerCase().includes(value),
    )
  }, [files, filter])

  const tree = useMemo(() => buildTree(filtered), [filtered])

  const toggleExpanded = (path: string) => {
    setExpandedState((current) => ({ ...current, [path]: !(current[path] ?? false) }))
  }

  if (tree.length === 0) {
    return (
      <p className="px-3 py-6 text-center text-[11px] text-[var(--text-4)]">
        No files match this filter.
      </p>
    )
  }

  return (
    <div className="space-y-0.5">
      {tree.map((node) => (
        <TreeRow
          key={node.path}
          node={node}
          depth={0}
          selectedPath={selectedPath}
          onSelect={onSelect}
          expandedState={expandedState}
          toggleExpanded={toggleExpanded}
        />
      ))}
    </div>
  )
}
