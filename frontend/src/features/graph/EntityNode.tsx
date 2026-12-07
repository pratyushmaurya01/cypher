import { Handle, Position, type NodeProps } from '@xyflow/react'
import { Box, Braces, FileCode2, Package } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface EntityNodeData {
  label: string
  kind: string
  filePath: string | null
  line: number | null
  isExternal: boolean
}

export function graphKindColor(kind: string): string {
  switch (kind) {
    case 'Module':
      return '#7c5cff'
    case 'Class':
      return '#4d9fff'
    case 'Function':
      return '#3ddc97'
    case 'ExternalDependency':
      return '#ffb84d'
    default:
      return '#8b93a8'
  }
}

export function graphKindBg(kind: string): string {
  switch (kind) {
    case 'Module':
      return 'rgba(124,92,255,0.13)'
    case 'Class':
      return 'rgba(77,159,255,0.13)'
    case 'Function':
      return 'rgba(61,220,151,0.12)'
    case 'ExternalDependency':
      return 'rgba(255,184,77,0.12)'
    default:
      return 'rgba(139,147,168,0.12)'
  }
}

function KindIcon({ kind }: { kind: string }) {
  if (kind === 'Module') return <FileCode2 className="h-3 w-3" />
  if (kind === 'Class') return <Box className="h-3 w-3" />
  if (kind === 'Function') return <Braces className="h-3 w-3" />
  return <Package className="h-3 w-3" />
}

export function EntityNode({ data, selected }: NodeProps) {
  const node = data as unknown as EntityNodeData
  const color = graphKindColor(node.kind)

  return (
    <div
      className={cn(
        'graph-node flex w-[176px] items-center gap-2 rounded-lg border bg-[var(--panel)] px-2.5 py-2 shadow-[0_10px_24px_-16px_rgba(0,0,0,0.9)]',
        selected ? 'border-[var(--accent)]' : 'border-[var(--border-strong)]',
      )}
      style={selected ? { boxShadow: `0 0 0 2px ${color}55` } : undefined}
    >
      <Handle type="target" position={Position.Left} className="!h-1.5 !w-1.5 !border-0 !bg-[var(--text-4)]" />
      <span
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border"
        style={{ color, backgroundColor: graphKindBg(node.kind), borderColor: `${color}55` }}
      >
        <KindIcon kind={node.kind} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-mono text-[10.5px] font-medium text-[var(--text)]" title={node.label}>
          {node.label}
        </span>
        <span className="mt-0.5 block truncate text-[8.5px] uppercase tracking-[0.05em] text-[var(--text-4)]">
          {node.kind.replace('ExternalDependency', 'external')}
          {node.filePath ? ` · ${node.filePath.split('/').pop()}` : ''}
        </span>
      </span>
      <Handle type="source" position={Position.Right} className="!h-1.5 !w-1.5 !border-0 !bg-[var(--text-4)]" />
    </div>
  )
}
