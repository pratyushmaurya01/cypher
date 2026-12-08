import { memo } from 'react'
import { Handle, Position, useViewport, type NodeProps } from '@xyflow/react'
import { Database, FileCode2, Layers, Package, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CARD_HEIGHT, CARD_WIDTH, type CardNodeData } from '../layout'

function formatMetrics(metrics: Record<string, number>): string {
  const parts: string[] = []
  if (metrics.routes != null) parts.push(`${metrics.routes} routes`)
  if (metrics.functions != null) parts.push(`${metrics.functions} fn`)
  if (metrics.fields != null) parts.push(`${metrics.fields} fields`)
  if (metrics.fk != null) parts.push(`${metrics.fk} FK`)
  if (metrics.tables != null) parts.push(`${metrics.tables} tables`)
  if (metrics.relations != null) parts.push(`${metrics.relations} rel`)
  if (metrics.packages != null) parts.push(`${metrics.packages} pkgs`)
  if (metrics.count != null) parts.push(`${metrics.count} hidden`)
  return parts.slice(0, 2).join(' · ')
}

export const CardNode = memo(function CardNode({ data, selected }: NodeProps) {
  const { node, dimmed, highlighted, expanded, hiddenCount, flashed } = data as CardNodeData
  const { zoom } = useViewport()
  const hideMeta = zoom < 0.5
  const hideLabel = zoom < 0.3

  const isDb = node.kind === 'database'
  const isDashed = node.kind === 'external_group' || node.kind === 'more_group'
  const isChild = node.kind === 'function' || node.kind === 'package'

  const Icon = isDb
    ? Database
    : node.kind === 'external_group' || node.kind === 'package'
      ? Package
      : node.kind === 'more_group'
        ? Layers
        : node.kind === 'model'
          ? Sparkles
          : FileCode2

  return (
    <div
      style={{
        width: isChild ? CARD_WIDTH - 16 : CARD_WIDTH,
        minHeight: isChild ? 46 : isDb ? CARD_HEIGHT + 14 : CARD_HEIGHT,
      }}
      className={cn(
        'relative rounded-xl border px-2.5 py-2 text-left transition-all duration-200',
        isDb
          ? 'border-[var(--layer-db)]/50 bg-[var(--layer-db)]/10'
          : isDashed
            ? 'border-dashed border-[var(--border-strong)] bg-[var(--panel-2)]/70'
            : 'border-[var(--border-strong)] bg-[var(--panel-2)]',
        (selected || highlighted) && 'ring-2 ring-[var(--accent)] border-[var(--accent)] opacity-100',
        flashed && 'ring-2 ring-[var(--warning)]',
        dimmed && 'opacity-50',
      )}
    >
      <Handle type="target" position={Position.Left} className="!opacity-0 !w-1 !h-1" />
      <Handle type="source" position={Position.Right} className="!opacity-0 !w-1 !h-1" />

      {!hideLabel && (
        <div className="flex items-center gap-1.5 min-w-0">
          <Icon
            className={cn(
              'h-3.5 w-3.5 shrink-0',
              isDb ? 'text-[var(--layer-db)]' : 'text-[var(--text-3)]',
            )}
            aria-hidden="true"
          />
          <span className="truncate text-xs font-semibold text-[var(--text)]">{node.label}</span>
        </div>
      )}

      {!hideMeta && node.path && (
        <p className="mt-0.5 truncate font-mono text-[10px] text-[var(--text-3)]">{node.path}</p>
      )}

      {!hideMeta && (
        <div className="mt-1 flex items-center justify-between gap-1">
          <span className="truncate text-[10px] text-[var(--text-4)]">
            {formatMetrics(node.metrics)}
          </span>
          {node.expandable && (
            <span className="rounded bg-[var(--panel-3)] px-1 py-0.5 font-mono text-[9px] text-[var(--text-3)]">
              {expanded ? '−' : '+'}
            </span>
          )}
        </div>
      )}

      {expanded && hiddenCount != null && hiddenCount > 0 && (
        <div className="mt-1 rounded bg-[var(--panel-3)] px-1.5 py-0.5 text-[9px] text-[var(--text-3)]">
          {hiddenCount} helpers hidden
        </div>
      )}
    </div>
  )
})
