import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Background, Controls, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider,
  useNodesInitialized, useReactFlow, type Edge, type Node, type NodeProps,
} from '@xyflow/react'
import { ArrowRight, Database, GitBranch, Monitor, Server, Table2, Users } from 'lucide-react'
import type { BehaviorAction, BehaviorTable, RepositoryBehavior } from './systemMapData'
import './system-map.css'

export type CanvasMode = 'overview' | 'action' | 'schema'
type CardKind = 'actor' | 'feature' | 'client' | 'route' | 'view' | 'store' | 'table'
type Card = {
  id: string
  kind: CardKind
  label: string
  lines?: string[]
  actions?: BehaviorAction[]
  table?: BehaviorTable
}
type CardNode = Node<{ card: Card; vertical: boolean; selected: boolean; select: (id: string) => void }, 'behavior'>
type Link = { source: string; target: string; label?: string }
type Columns = { columns: Card[][]; links: Link[] }
const icons = { actor: Users, feature: GitBranch, client: Monitor, route: Server, view: GitBranch, store: Database, table: Table2 }
const width = 230
const overviewLimit = 5
const schemaLimit = 18
const fitOptions = { padding: '36px', maxZoom: 1.05 } as const

function CanvasCard({ data }: NodeProps<CardNode>) {
  const { card, selected, select, vertical } = data
  const Icon = icons[card.kind]
  return (
    <article className="behavior-node" data-kind={card.kind} data-selected={selected || undefined}>
      <Handle id="input" type="target" position={vertical ? Position.Top : Position.Left} isConnectable={false} />
      <Handle id="output" type="source" position={vertical ? Position.Bottom : Position.Right} isConnectable={false} />
      <Handle id="reverse-input" type="target" position={vertical ? Position.Bottom : Position.Right} isConnectable={false} />
      <Handle id="reverse-output" type="source" position={vertical ? Position.Top : Position.Left} isConnectable={false} />
      <button type="button" className="behavior-node-heading nodrag" onClick={() => select(card.id)} aria-pressed={selected}>
        <Icon size={17} aria-hidden="true" />
        <strong>{card.label}</strong>
        {card.kind === 'feature' || card.kind === 'store' ? <ArrowRight size={13} aria-hidden="true" /> : null}
      </button>
      {card.lines?.length ? <ul className="behavior-node-lines">{card.lines.map((line) => <li key={line}>{line}</li>)}</ul> : null}
      {card.actions?.length ? (
        <ul className="behavior-actions">
          {card.actions.map((action) => <li key={action.id}>
            <button type="button" className="nodrag" onClick={() => select(action.id)}>
              {action.method && <span className="system-method" data-method={action.method}>{action.method}</span>}
              <span>{action.label}</span>
            </button>
          </li>)}
        </ul>
      ) : null}
      {card.table && <ul className="behavior-node-lines behavior-fields">
        {card.table.fields.slice(0, 5).map((field) => <li key={field.name}>
          <code>{field.name}</code><span>{field.pk ? 'PK' : field.fk_to ? 'FK' : field.type}</span>
        </li>)}
        {card.table.fields.length > 5 && <li>+{card.table.fields.length - 5} fields</li>}
      </ul>}
    </article>
  )
}

const nodeTypes = { behavior: CanvasCard }

function overview(behavior: RepositoryBehavior, actorFocus: string | null): Columns {
  const actorIds = new Map<string, Set<string>>()
  const scopedActions = actorFocus ? behavior.actions.filter((action) => action.actor_ids.includes(actorFocus)) : behavior.actions
  const actionsByFeature = new Map<string, BehaviorAction[]>()
  for (const action of scopedActions) {
    const actions = actionsByFeature.get(action.feature_id) ?? []
    actions.push(action)
    actionsByFeature.set(action.feature_id, actions)
  }
  const ranked = behavior.features.filter((feature) => actionsByFeature.has(feature.id))
    .sort((a, b) => {
      const score = (id: string) => {
        const items = actionsByFeature.get(id)!
        const namedActions = items.filter((item) => item.method === 'POST' && !/^(Create|Submit|Sign|Register|Update) /i.test(item.label))
        return items.length + namedActions.length * 3
      }
      return score(b.id) - score(a.id) || a.label.localeCompare(b.label)
    })
  const featureCards = ranked.slice(0, overviewLimit).map<Card>((feature) => {
    const actions = actionsByFeature.get(feature.id)!
    actorIds.set(feature.id, new Set(actions.flatMap((action) => action.actor_ids)))
    const preview = actions.filter((action) => action.method === 'POST').slice(0, 2)
    const read = actions.find((action) => action.method === 'GET')
    if (read) preview.push(read)
    for (const action of actions) {
      if (preview.length >= 3) break
      if (!preview.includes(action)) preview.push(action)
    }
    return { ...feature, kind: 'feature', actions: preview }
  })
  const activeActors = new Set([...actorIds.values()].flatMap((ids) => [...ids]))
  const actors = [...behavior.actors].sort((a, b) => Number(b.id === actorFocus) - Number(a.id === actorFocus)
    || Number(activeActors.has(b.id)) - Number(activeActors.has(a.id))).slice(0, 6)
  const links: Link[] = actors.flatMap((actor) =>
    featureCards.filter((feature) => actorIds.get(feature.id)?.has(actor.id)).map((feature) => ({
      source: actor.id, target: feature.id,
    })))
  const stores: Card[] = []
  if (behavior.schema.tables.length) {
    stores.push({ id: 'schema', kind: 'store', label: 'Database schema', lines: [
      behavior.schema.tables.length + ' models', 'Open the ER diagram',
    ] })
    for (const feature of featureCards) {
      if (actionsByFeature.get(feature.id)?.some((action) => action.operations.length)) {
        links.push({ source: feature.id, target: 'schema' })
      }
    }
  }
  return { columns: [actors.map((actor) => ({ ...actor, kind: 'actor' })), featureCards, stores], links }
}

function describeOperation(operation: BehaviorAction['operations'][number]) {
  const verbs: Record<string, string> = { READ: 'Reads', CREATE: 'Creates', UPDATE: 'Updates', DELETE: 'Deletes', WRITE: 'Writes' }
  return (verbs[operation.operation] ?? operation.operation) + ' ' + operation.model
}

function actionPath(action: BehaviorAction, behavior: RepositoryBehavior): Columns {
  const actors = behavior.actors.filter((actor) => action.actor_ids.includes(actor.id)).map((actor) => actor.label)
  const columns: Card[][] = [
    [{ id: 'action-client', kind: 'client', label: action.label,
      lines: [...actors, action.ui.length ? action.ui[0].file_path.split('/').at(-1)! : 'Client source unresolved'] }],
    [{ id: 'action-route', kind: 'route', label: 'HTTP route', lines: [action.path] }],
    [{ id: 'action-view', kind: 'view', label: action.view.qualified_name?.split('.').at(-1) ?? 'View',
      lines: action.work.length ? [...new Set(action.work)] : ['View behavior unresolved'] }],
  ]
  const links: Link[] = [
    { source: 'action-client', target: 'action-route', label: action.method ?? 'Method unresolved' },
    { source: 'action-route', target: 'action-view', label: 'Dispatches' },
  ]
  if (action.operations.length) {
    columns.push([{ id: 'action-db', kind: 'store', label: 'Database', lines: [...new Set(action.operations.map(describeOperation))].slice(0, 5) }])
    const verbs = [...new Set(action.operations.map((operation) => describeOperation(operation).split(' ')[0]))]
    links.push({ source: 'action-view', target: 'action-db', label: verbs.slice(0, 3).join(' / ') })
  }
  return { columns, links }
}

function schemaGraph(behavior: RepositoryBehavior, tableFocus: string | null): Columns {
  const { tables, relations } = behavior.schema
  const neighbors = new Set(relations.filter((edge) => edge.from_table === tableFocus || edge.to_table === tableFocus)
    .flatMap((edge) => [edge.from_table, edge.to_table]))
  const ranked = [...tables].sort((a, b) => Number(b.id === tableFocus) - Number(a.id === tableFocus)
    || Number(neighbors.has(b.id)) - Number(neighbors.has(a.id)))
  const shown = ranked.slice(0, schemaLimit)
  const ids = new Set(shown.map((table) => table.id))
  const visibleRelations = relations.filter((edge) => ids.has(edge.from_table) && ids.has(edge.to_table))
  const depths = new Map<string, number>()
  const parents = new Map<string, string[]>()
  for (const edge of visibleRelations) {
    if (edge.from_table !== edge.to_table) parents.set(edge.from_table, [...(parents.get(edge.from_table) ?? []), edge.to_table])
  }
  const depth = (id: string, trail: Set<string>): number => {
    if (trail.has(id) || trail.size >= 4) return 0
    if (depths.has(id)) return depths.get(id)!
    const ancestors = parents.get(id)
    const rank = ancestors?.length ? Math.min(3, 1 + Math.max(...ancestors.map((parent) => depth(parent, new Set([...trail, id]))))) : 0
    depths.set(id, rank)
    return rank
  }
  const columns: Card[][] = Array.from({ length: 4 }, () => [])
  shown.forEach((table) => {
    const rank = depth(table.id, new Set())
    columns[rank].push({ id: table.id, kind: 'table', label: table.model_class, table })
  })
  if (columns[0].length > 5 && columns.slice(1).every((column) => column.length === 0)) {
    const independent = columns[0].splice(0)
    independent.forEach((card, index) => columns[index % 3].push(card))
  }
  return { columns, links: visibleRelations.map((edge) => ({
    source: edge.from_table, target: edge.to_table,
    label: (edge.cardinality === 'one_to_one' ? '1' : 'N') + ' · ' + edge.from_field + ' · ' + (edge.cardinality === 'many_to_many' ? 'N' : '1'),
  })) }
}

function height(card: Card) {
  return 60 + (card.lines?.length ?? 0) * 27 + (card.actions?.length ?? 0) * 36
    + (card.table ? Math.min(6, card.table.fields.length) * 24 : 0)
}

function positionCards(columns: Card[][], vertical: boolean) {
  const points = new Map<string, { x: number; y: number }>()
  const used = columns.filter((column) => column.length)
  const size = (column: Card[]) => column.reduce((sum, card) => sum + height(card) + 24, 0) - 24
  const maxHeight = Math.max(0, ...used.map(size))
  const widest = Math.max(0, ...used.map((group) => group.length))
  let nextRow = 0
  used.forEach((column, index) => {
    let y = (maxHeight - size(column)) / 2
    column.forEach((card, row) => {
      points.set(card.id, vertical
        ? { x: (row + (widest - column.length) / 2) * (width + 44), y: nextRow }
        : { x: index * (width + 106), y })
      y += height(card) + 24
    })
    if (vertical) nextRow += Math.max(...column.map(height)) + 64
  })
  return points
}

interface CanvasProps {
  behavior: RepositoryBehavior
  mode: CanvasMode
  action: BehaviorAction | null
  tableFocus: string | null
  selection: string | null
  onSelect: (id: string) => void
}

function BehaviorGraph({ behavior, mode, action, tableFocus, selection, onSelect }: CanvasProps) {
  const actorFocus = selection?.startsWith('actor-') ? selection : null
  const view = useMemo(() => {
    if (mode === 'schema') return schemaGraph(behavior, tableFocus)
    if (mode === 'action' && action) return actionPath(action, behavior)
    return overview(behavior, actorFocus)
  }, [behavior, action, mode, tableFocus, actorFocus])
  const [vertical, setVertical] = useState(false)
  const frame = useRef<HTMLDivElement>(null)
  const { fitView } = useReactFlow()
  const nodesInitialized = useNodesInitialized()
  const points = useMemo(() => positionCards(view.columns, vertical), [view, vertical])
  useEffect(() => {
    if (!frame.current) return
    const observer = new ResizeObserver(([entry]) => {
      setVertical(window.matchMedia('(max-width: 780px)').matches && entry.contentRect.width < 600)
      void fitView(fitOptions)
    })
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [fitView])
  useEffect(() => {
    if (!nodesInitialized) return
    const id = requestAnimationFrame(() => { void fitView(fitOptions) })
    return () => cancelAnimationFrame(id)
  }, [fitView, nodesInitialized, points])
  const nodes = view.columns.flat().map<CardNode>((card) => ({
    id: card.id, position: points.get(card.id)!, type: 'behavior', draggable: false, selectable: false,
    style: { width }, data: { card, vertical, selected: selection === card.id, select: onSelect },
  }))
  const edges = view.links.map<Edge>((link, index) => {
    const axis = vertical ? 'y' : 'x'
    const reverse = points.get(link.source)![axis] > points.get(link.target)![axis]
    return {
      id: 'path-' + index, source: link.source, target: link.target, type: 'smoothstep',
      sourceHandle: reverse ? 'reverse-output' : 'output',
      targetHandle: reverse ? 'reverse-input' : 'input',
      label: link.label,
      markerEnd: { type: MarkerType.ArrowClosed, color: 'var(--accent-2)', width: 14, height: 14 },
      labelStyle: { fill: 'var(--text)', fontSize: 12, fontWeight: 650 },
      labelBgStyle: { fill: 'var(--panel)', fillOpacity: 1 }, labelBgPadding: [6, 4],
      style: { stroke: 'var(--text-4)', strokeWidth: 1.35 },
    }
  })
  return (
    <div className="system-canvas behavior-canvas" ref={frame}>
      <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView fitViewOptions={fitOptions}
        minZoom={0.09} maxZoom={2} nodesConnectable={false} nodesDraggable={false} elementsSelectable={false} deleteKeyCode={null}>
        <Background gap={24} size={1} color="var(--canvas-grid)" />
        <Controls showInteractive={false} fitViewOptions={fitOptions} />
      </ReactFlow>
    </div>
  )
}

export function BehaviorCanvas(props: CanvasProps) {
  return <ReactFlowProvider><BehaviorGraph {...props} /></ReactFlowProvider>
}
