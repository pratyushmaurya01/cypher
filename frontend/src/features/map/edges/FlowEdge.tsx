import { memo } from 'react'
import { BaseEdge, EdgeLabelRenderer, getBezierPath, type EdgeProps } from '@xyflow/react'
import type { FlowEdgeData } from '../layout'
import type { EdgeType } from '@/types/insights'

const EDGE_COLOR: Record<EdgeType, string> = {
  routes_to: 'var(--edge-routes)',
  calls: 'var(--edge-calls)',
  orm: 'var(--edge-orm)',
  stored_in: 'var(--edge-stored)',
  imports: 'var(--edge-imports)',
  inherits: 'var(--edge-imports)',
}

const EDGE_LABEL: Record<EdgeType, string> = {
  routes_to: 'routes to',
  calls: 'calls',
  orm: 'uses model',
  stored_in: 'stored in',
  imports: 'imports',
  inherits: 'inherits',
}

export const FlowEdge = memo(function FlowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps) {
  const { edge, lit, dimmed, flashed } = (data ?? {}) as FlowEdgeData
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  })

  const edgeType: EdgeType = edge?.type ?? 'calls'
  const weight = edge?.weight ?? 1
  const strokeWidth = Math.min(5, Math.max(1.8, 1.8 + Math.log2(Math.max(1, weight)) * 1.2))
  const stroke = EDGE_COLOR[edgeType] ?? 'var(--edge-calls)'
  const opacity = dimmed ? 0.14 : lit || flashed ? 1 : 0.85
  const markerId = `arrow-${id.replace(/[^a-zA-Z0-9_-]/g, '_')}`
  const labelText = edge?.label || EDGE_LABEL[edgeType] || edgeType

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  return (
    <g style={{ opacity, transition: 'opacity 150ms ease' }}>
      <defs>
        <marker
          id={markerId}
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={stroke} />
        </marker>
      </defs>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={`url(#${markerId})`}
        style={{
          stroke,
          strokeWidth: lit ? strokeWidth + 0.8 : strokeWidth,
        }}
      />
      {!dimmed && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'none',
            }}
            className="rounded-full border border-[var(--border)] bg-[var(--panel)]/95 px-2 py-0.5 text-[10px] font-medium text-[var(--text-2)] shadow-sm backdrop-blur-sm"
          >
            {labelText}
            {weight > 1 ? ` ×${weight}` : ''}
          </div>
        </EdgeLabelRenderer>
      )}
      {lit && !prefersReducedMotion && (
        <>
          <circle r="3" fill="#ffffff">
            <animateMotion dur="3.5s" repeatCount="indefinite" path={edgePath} />
          </circle>
          <circle r="3" fill="#ffffff">
            <animateMotion dur="3.5s" begin="1.75s" repeatCount="indefinite" path={edgePath} />
          </circle>
        </>
      )}
    </g>
  )
})
