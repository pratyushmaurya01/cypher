import { memo } from 'react'
import type { NodeProps } from '@xyflow/react'
import { LANE_WIDTH, type LaneNodeData } from '../layout'
import type { Layer } from '@/types/insights'

const LAYER_COLOR: Partial<Record<Layer, string>> = {
  url: 'var(--layer-url)',
  view: 'var(--layer-view)',
  service: 'var(--layer-service)',
  model: 'var(--layer-model)',
  database: 'var(--layer-db)',
}

export const LaneNode = memo(function LaneNode({ data }: NodeProps) {
  const { label, layer, height } = data as LaneNodeData
  const color = LAYER_COLOR[layer] ?? 'var(--text-3)'

  return (
    <div
      style={{ width: LANE_WIDTH, height }}
      className="pointer-events-none select-none rounded-xl border border-[var(--border)] bg-[var(--panel)]/45 px-3 py-2.5"
    >
      <div className="flex items-center gap-2">
        <span
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: color }}
          aria-hidden="true"
        />
        <span
          className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em]"
          style={{ color }}
        >
          {label}
        </span>
      </div>
    </div>
  )
})
