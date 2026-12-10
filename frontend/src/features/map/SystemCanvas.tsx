import { useEffect, useMemo, useRef } from 'react'
import {
  Background, Controls, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider,
  useReactFlow, type Edge, type Node, type NodeProps,
} from '@xyflow/react'
import { Boxes, Database, Monitor, Server } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { GuideComponent, RepositoryGuide } from './systemMapData'
import { layout, nodeWidth, rankedLinks } from './systemMapDiagram'
import '@xyflow/react/dist/style.css'
import './system-map.css'

type CanvasNode = Node<{ component: GuideComponent; active: boolean; onSelect: (id: string) => void }, 'guide'>
const icons = { client: Monitor, api: Server, module: Boxes, store: Database }
const viewport = { padding: '48px', maxZoom: 1.15 } as const

function GuideNode({ data }: NodeProps<CanvasNode>) {
  const { component, active, onSelect } = data
  const Icon = icons[component.kind]
  const count = component.files.length
  return (
    <div className={cn('guide-node', active && 'guide-node-active')} data-kind={component.kind}>
      <Handle id="top" type="target" position={Position.Top} isConnectable={false} />
      <Handle id="bottom" type="source" position={Position.Bottom} isConnectable={false} />
      <Handle id="right" type="source" position={Position.Right} isConnectable={false} />
      <Handle id="left" type="target" position={Position.Left} isConnectable={false} />
      <Handle id="back" type="source" position={Position.Left} isConnectable={false} />
      <Handle id="back-target" type="target" position={Position.Right} isConnectable={false} />
      <button type="button" onClick={() => onSelect(component.id)} aria-pressed={active}>
        <span className="guide-node-icon"><Icon size={18} aria-hidden="true" /></span>
        <span><strong>{component.label}</strong>
          <small>{count} {component.kind === 'store' ? (count === 1 ? 'source reference' : 'source references') : (count === 1 ? 'file' : 'files')}</small>
        </span>
      </button>
    </div>
  )
}

const nodeTypes = { guide: GuideNode }

interface CanvasProps {
  guide: RepositoryGuide
  selection: string | null
  onSelect: (id: string | null) => void
}

function CanvasContent({ guide, selection, onSelect }: CanvasProps) {
  const points = useMemo(() => layout(guide.components), [guide.components])
  const links = useMemo(() => rankedLinks(guide), [guide])
  const { fitView } = useReactFlow()
  const canvas = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!canvas.current) return
    const observer = new ResizeObserver(() => { void fitView(viewport) })
    observer.observe(canvas.current)
    return () => observer.disconnect()
  }, [fitView])

  const nodes: CanvasNode[] = guide.components.map((component) => ({
    id: component.id, type: 'guide', position: points[component.id], draggable: false,
    selectable: false, style: { width: nodeWidth },
    data: { component, active: selection === component.id, onSelect },
  }))

  const visibleLinks = links.slice(0, 32)
  const selectedLink = guide.connections.find((link) => link.id === selection && link.source !== link.target)
  if (selectedLink && !visibleLinks.some((link) => link.id === selectedLink.id)) visibleLinks.push(selectedLink)
  const edges: Edge[] = visibleLinks.map((link) => {
    const active = selection === link.id
    const color = active ? 'var(--accent-2)' : 'var(--text-3)'
    const src = points[link.source]
    const target = points[link.target]
    const lateral = src.y >= target.y
    const leftward = src.x > target.x
    return {
      id: link.id, source: link.source, target: link.target, type: 'smoothstep', label: link.label,
      sourceHandle: lateral ? (leftward ? 'back' : 'right') : 'bottom',
      targetHandle: lateral ? (leftward ? 'back-target' : 'left') : 'top',
      interactionWidth: 24,
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
      style: { stroke: color, strokeWidth: active ? 2.6 : 1.3, opacity: 0.85 },
      labelStyle: { fill: 'var(--text-2)', fontSize: 10, fontWeight: 600 },
      labelBgStyle: { fill: 'var(--bg)', fillOpacity: 0.92 },
      labelBgPadding: [5, 3],
    }
  })

  return (
    <div className="system-canvas" ref={canvas} onKeyDown={(event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      const id = (event.target as Element).closest('.react-flow__edge')?.getAttribute('data-id')
      if (id) { event.preventDefault(); onSelect(id) }
    }}>
      <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView fitViewOptions={viewport}
        minZoom={0.14} maxZoom={2} nodesConnectable={false} nodesDraggable={false} deleteKeyCode={null}
        onEdgeClick={(_, edge) => onSelect(edge.id)} onPaneClick={() => onSelect(null)}>
        <Background gap={24} size={1} color="var(--canvas-grid)" />
        <Controls showInteractive={false} fitViewOptions={viewport} />
      </ReactFlow>
    </div>
  )
}

export function SystemCanvas(props: CanvasProps) {
  if (!props.guide.components.length) {
    return <div className="system-canvas grid place-items-center p-6 text-sm text-[var(--text-2)]">No components were resolved in this snapshot.</div>
  }
  return <ReactFlowProvider><CanvasContent {...props} /></ReactFlowProvider>
}
