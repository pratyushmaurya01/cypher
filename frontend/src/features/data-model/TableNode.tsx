import { memo } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import { cn } from '@/lib/utils'
import type { DataModelTable } from '@/types/insights'

export interface TableNodeData extends Record<string, unknown> {
  table: DataModelTable
}

export const TableNode = memo(function TableNode({ data, selected }: NodeProps) {
  const { table } = data as TableNodeData

  return (
    <div
      className={cn(
        'w-[210px] rounded-xl border bg-[var(--panel-2)] shadow-md transition-colors',
        selected ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/40' : 'border-[var(--border-strong)]',
      )}
    >
      <Handle type="target" position={Position.Top} className="!opacity-0 !w-2 !h-2" />
      <Handle type="source" position={Position.Bottom} className="!opacity-0 !w-2 !h-2" />

      <div className="border-b border-[var(--border)] bg-[var(--panel-3)] px-3 py-2 rounded-t-xl">
        <p className="truncate font-mono text-xs font-semibold text-[var(--text)]">{table.name}</p>
        <p className="truncate text-[10px] text-[var(--text-3)]">{table.model_class}</p>
      </div>

      <div className="divide-y divide-[var(--border)]/50">
        {table.fields.map((f) => (
          <div key={f.name} className="flex h-[26px] items-center justify-between px-3 text-[11px]">
            <span className="flex items-center gap-1.5 min-w-0">
              {f.pk && (
                <span className="rounded bg-[var(--warning)]/20 px-1 text-[9px] font-semibold text-[var(--warning)]">
                  PK
                </span>
              )}
              {f.fk_to && (
                <span className="rounded bg-[var(--info)]/20 px-1 text-[9px] font-semibold text-[var(--info)]">
                  FK
                </span>
              )}
              <span className="truncate font-mono text-[var(--text-2)]">{f.name}</span>
            </span>
            <span className="shrink-0 font-mono text-[10px] text-[var(--text-4)]">{f.type}</span>
          </div>
        ))}
      </div>
    </div>
  )
})
