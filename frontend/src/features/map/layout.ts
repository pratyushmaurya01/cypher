import type { Edge, Node } from '@xyflow/react'
import type {
  ArchitectureEdge,
  ArchitectureNode,
  ArchitectureResponse,
  ExpandNodeResponse,
  Layer,
} from '@/types/insights'

export const LANE_WIDTH = 180
export const LANE_GAP = 56
export const LANE_PADDING = 24
export const CARD_WIDTH = 148
export const CARD_HEIGHT = 72
export const TOP_OFFSET = 56
export const GROUP_HEIGHT = 112
export const ROW_HEIGHT = 88

export interface LaneNodeData extends Record<string, unknown> {
  label: string
  layer: Layer
  height: number
}

export interface CardNodeData extends Record<string, unknown> {
  node: ArchitectureNode
  dimmed: boolean
  highlighted: boolean
  expanded: boolean
  hiddenCount?: number
  flashed?: boolean
}

export interface FlowEdgeData extends Record<string, unknown> {
  edge: ArchitectureEdge
  lit: boolean
  dimmed: boolean
  flashed?: boolean
}

export function computeFocusPath(
  edges: ArchitectureEdge[],
  seedIds: string[],
): { nodeIds: Set<string>; edgeIds: Set<string> } {
  const nodeIds = new Set<string>(seedIds)
  const edgeIds = new Set<string>()
  if (seedIds.length === 0) return { nodeIds, edgeIds }

  // Forward BFS (downstream)
  const fwdQueue = [...seedIds]
  const fwdVisited = new Set<string>(seedIds)
  while (fwdQueue.length > 0) {
    const curr = fwdQueue.shift()!
    for (const e of edges) {
      if (e.source === curr) {
        edgeIds.add(e.id)
        nodeIds.add(e.target)
        if (!fwdVisited.has(e.target)) {
          fwdVisited.add(e.target)
          fwdQueue.push(e.target)
        }
      }
    }
  }

  // Backward BFS (upstream)
  const bwdQueue = [...seedIds]
  const bwdVisited = new Set<string>(seedIds)
  while (bwdQueue.length > 0) {
    const curr = bwdQueue.shift()!
    for (const e of edges) {
      if (e.target === curr) {
        edgeIds.add(e.id)
        nodeIds.add(e.source)
        if (!bwdVisited.has(e.source)) {
          bwdVisited.add(e.source)
          bwdQueue.push(e.source)
        }
      }
    }
  }

  return { nodeIds, edgeIds }
}

export function buildMapElements(
  arch: ArchitectureResponse,
  expandedMap: Record<string, ExpandNodeResponse>,
  focusIds: Set<string>,
  focusEdgeIds: Set<string>,
  hasFocus: boolean,
  flashNodeIds?: Set<string>,
  flashEdgeIds?: Set<string>,
): { nodes: Node[]; edges: Edge[] } {
  const layerOrder = new Map<string, number>()
  arch.layers.forEach((l, idx) => layerOrder.set(l.id, l.order ?? idx))

  // Order groups by first appearance
  const groupIndex = new Map<string, number>()
  for (const n of arch.nodes) {
    if (!groupIndex.has(n.group)) {
      groupIndex.set(n.group, groupIndex.size)
    }
  }

  // Compute extra vertical offset per (lane, group) from expanded cards
  const sortedNodes = [...arch.nodes].sort((a, b) => {
    const ga = groupIndex.get(a.group) ?? 0
    const gb = groupIndex.get(b.group) ?? 0
    if (ga !== gb) return ga - gb
    return a.row - b.row
  })

  const laneExtraOffset = new Map<string, number>()
  let maxY = TOP_OFFSET + Math.max(groupIndex.size, 1) * GROUP_HEIGHT + 80

  const cardNodes: Node[] = []
  const extraEdges: ArchitectureEdge[] = []

  for (const n of sortedNodes) {
    const laneIdx = layerOrder.get(n.layer) ?? arch.layers.length - 1
    const gIdx = groupIndex.get(n.group) ?? 0
    const laneKey = `${laneIdx}`
    const extra = laneExtraOffset.get(laneKey) ?? 0

    const x = LANE_PADDING + laneIdx * (LANE_WIDTH + LANE_GAP) + (LANE_WIDTH - CARD_WIDTH) / 2
    const y = TOP_OFFSET + gIdx * GROUP_HEIGHT + n.row * ROW_HEIGHT + extra

    const expanded = expandedMap[n.id]
    const isLit = focusIds.has(n.id)

    cardNodes.push({
      id: n.id,
      type: 'card',
      position: { x, y },
      draggable: false,
      selectable: true,
      data: {
        node: n,
        dimmed: hasFocus && !isLit,
        highlighted: hasFocus && isLit,
        expanded: Boolean(expanded),
        hiddenCount: expanded?.hidden_count,
        flashed: flashNodeIds?.has(n.id) ?? false,
      } satisfies CardNodeData,
    })

    if (y + CARD_HEIGHT + 40 > maxY) maxY = y + CARD_HEIGHT + 40

    if (expanded) {
      let childY = y + CARD_HEIGHT + 12
      for (const child of expanded.nodes) {
        const childArchNode: ArchitectureNode = {
          id: child.id,
          kind: child.kind,
          label: child.label,
          path: child.path,
          layer: n.layer,
          group: n.group,
          row: n.row,
          importance: child.importance,
          metrics: {},
          badges: child.badges,
          expandable: false,
          start_line: child.start_line,
          end_line: child.end_line,
        }
        cardNodes.push({
          id: child.id,
          type: 'card',
          position: { x: x + 8, y: childY },
          draggable: false,
          selectable: true,
          data: {
            node: childArchNode,
            dimmed: hasFocus && !focusIds.has(child.id),
            highlighted: hasFocus && focusIds.has(child.id),
            expanded: false,
          } satisfies CardNodeData,
        })
        childY += 56
      }
      const addedHeight = expanded.nodes.length * 56 + 16
      laneExtraOffset.set(laneKey, extra + addedHeight)
      if (childY + 40 > maxY) maxY = childY + 40
      extraEdges.push(...expanded.edges)
    }
  }

  const laneNodes: Node[] = arch.layers.map((l, idx) => ({
    id: `lane:${l.id}`,
    type: 'lane',
    position: { x: LANE_PADDING + idx * (LANE_WIDTH + LANE_GAP), y: 8 },
    draggable: false,
    selectable: false,
    focusable: false,
    zIndex: -1,
    data: {
      label: l.label,
      layer: l.id,
      height: maxY,
    } satisfies LaneNodeData,
  }))

  const allEdges = [...arch.edges, ...extraEdges]
  const rfEdges: Edge[] = allEdges.map((e) => {
    const lit = hasFocus && focusEdgeIds.has(e.id)
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      type: 'flow',
      data: {
        edge: e,
        lit,
        dimmed: hasFocus && !lit,
        flashed: flashEdgeIds?.has(e.id) ?? false,
      } satisfies FlowEdgeData,
    }
  })

  return {
    nodes: [...laneNodes, ...cardNodes],
    edges: rfEdges,
  }
}
