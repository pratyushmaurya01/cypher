import { useCallback, useEffect, useMemo, useRef } from 'react'
import {
  Background,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import type { ArchitectureResponse, ExpandNodeResponse } from '@/types/insights'
import { buildMapElements, computeFocusPath } from './layout'
import { CardNode } from './nodes/CardNode'
import { LaneNode } from './nodes/LaneNode'
import { FlowEdge } from './edges/FlowEdge'

const nodeTypes = {
  card: CardNode,
  lane: LaneNode,
}

const edgeTypes = {
  flow: FlowEdge,
}

interface MapCanvasProps {
  architecture: ArchitectureResponse
  expandedMap: Record<string, ExpandNodeResponse>
  selectedIds: string[]
  hoverId: string | null
  flashNodeIds?: Set<string>
  flashEdgeIds?: Set<string>
  onSelectNode: (nodeId: string | null) => void
  onHoverNode: (nodeId: string | null) => void
  onToggleExpand?: (nodeId: string) => void
  focusTargetId?: string | null
  readOnly?: boolean
}

function MapCanvasInner({
  architecture,
  expandedMap,
  selectedIds,
  hoverId,
  flashNodeIds,
  flashEdgeIds,
  onSelectNode,
  onHoverNode,
  onToggleExpand,
  focusTargetId,
  readOnly = false,
}: MapCanvasProps) {
  const { fitView } = useReactFlow()
  const hoverTimerRef = useRef<number | null>(null)

  const seedIds = useMemo(() => {
    if (selectedIds.length > 0) return selectedIds
    if (hoverId) return [hoverId]
    return []
  }, [selectedIds, hoverId])

  const allEdges = useMemo(() => {
    const extra = Object.values(expandedMap).flatMap((e) => e.edges)
    return [...architecture.edges, ...extra]
  }, [architecture.edges, expandedMap])

  const { nodeIds: focusIds, edgeIds: focusEdgeIds } = useMemo(
    () => computeFocusPath(allEdges, seedIds),
    [allEdges, seedIds],
  )

  const { nodes, edges } = useMemo(
    () =>
      buildMapElements(
        architecture,
        expandedMap,
        focusIds,
        focusEdgeIds,
        seedIds.length > 0,
        flashNodeIds,
        flashEdgeIds,
      ),
    [architecture, expandedMap, focusIds, focusEdgeIds, seedIds.length, flashNodeIds, flashEdgeIds],
  )

  useEffect(() => {
    if (!focusTargetId) return
    fitView({ nodes: [{ id: focusTargetId }], duration: 400, padding: 1.2 })
  }, [focusTargetId, fitView])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onSelectNode(null)
      } else if (e.key === 'Enter' && selectedIds.length === 1 && onToggleExpand) {
        onToggleExpand(selectedIds[0])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onSelectNode, onToggleExpand, selectedIds])

  const handleNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (readOnly || node.type === 'lane') return
      onSelectNode(node.id)
    },
    [onSelectNode, readOnly],
  )

  const handleNodeDoubleClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (readOnly || node.type === 'lane' || !onToggleExpand) return
      onToggleExpand(node.id)
    },
    [onToggleExpand, readOnly],
  )

  const handleNodeMouseEnter = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (readOnly || node.type === 'lane') return
      if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current)
      hoverTimerRef.current = window.setTimeout(() => {
        onHoverNode(node.id)
      }, 120)
    },
    [onHoverNode, readOnly],
  )

  const handleNodeMouseLeave = useCallback(() => {
    if (hoverTimerRef.current) {
      window.clearTimeout(hoverTimerRef.current)
      hoverTimerRef.current = null
    }
    onHoverNode(null)
  }, [onHoverNode])

  const handlePaneClick = useCallback(() => {
    if (!readOnly) onSelectNode(null)
  }, [onSelectNode, readOnly])

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges as Edge[]}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={!readOnly}
      onlyRenderVisibleElements
      fitView
      minZoom={0.2}
      maxZoom={1.8}
      onNodeClick={handleNodeClick}
      onNodeDoubleClick={handleNodeDoubleClick}
      onNodeMouseEnter={handleNodeMouseEnter}
      onNodeMouseLeave={handleNodeMouseLeave}
      onPaneClick={handlePaneClick}
      proOptions={{ hideAttribution: true }}
    >
      <Background color="rgba(255,255,255,0.04)" gap={20} />
      <Controls showInteractive={false} />
    </ReactFlow>
  )
}

export function MapCanvas(props: MapCanvasProps) {
  return (
    <ReactFlowProvider>
      <MapCanvasInner {...props} />
    </ReactFlowProvider>
  )
}
