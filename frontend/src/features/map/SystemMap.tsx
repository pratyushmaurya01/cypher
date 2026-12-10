import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, ArrowUpRight, Database, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { getErrorMessage, sourceApi } from '@/lib/api'
import { InsightsGate } from '@/features/insights/InsightsGate'
import { ErrorState, Skeleton } from '@/components/ui'
import type { CodeRef } from '@/types/insights'
import { SystemCanvas } from './SystemCanvas'
import { BehaviorCanvas, type CanvasMode } from './BehaviorCanvas'
import { type BehaviorAction, type GuideConnection, type RepositoryBehavior, type RepositoryGuide, useSystemMap } from './systemMapData'

type OpenSource = (ref: CodeRef) => void

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="system-section"><h3>{title}</h3>{children}</section>
}

function Reference({ reference, onSource, children }: {
  reference: CodeRef
  onSource: OpenSource
  children?: ReactNode
}) {
  return (
    <button className="system-reference" type="button" onClick={() => onSource(reference)}>
      <span>
        {children ?? (reference.qualified_name && <strong>{reference.qualified_name}</strong>)}
        <code>{reference.file_path}{reference.start_line ? `:${reference.start_line}` : ''}</code>
      </span>
      <ArrowUpRight size={14} aria-hidden="true" />
    </button>
  )
}

function SourcePreview({ repositoryId, reference, guide, onSource }: {
  repositoryId: string; reference: CodeRef; guide: RepositoryGuide; onSource: OpenSource
}) {
  const start = Math.max(reference.start_line ?? 1, 1)
  const end = Math.max(start, Math.min(reference.end_line ?? start + 39, start + 79))
  const { data, isLoading, error } = useQuery({
    queryKey: ['system-map-source', repositoryId, guide.version, reference.file_path, start, end],
    queryFn: () => sourceApi.range(repositoryId, reference.file_path, start, end),
  })
  const file = guide.components.flatMap((component) => component.files)
    .find((item) => item.file_path === reference.file_path)
  const connections = guide.connections.flatMap((link) => link.evidence.map((item) => ({ ...item, label: link.label })))
  const incoming = connections.filter((item) => item.to?.file_path === reference.file_path)
  const outgoing = connections.filter((item) => item.from.file_path === reference.file_path)
  const github = guide.github
  const githubUrl = github && 'https://github.com/' + github.slug + '/blob/' + github.commit + '/' +
    reference.file_path.split('/').map(encodeURIComponent).join('/') + '#L' + start
  return <Section title={reference.qualified_name ?? 'Source'}>
    <p className="break-all"><code>{reference.file_path}</code></p>
    {file && <p className="mt-2">{file.role}</p>}
    {isLoading && <Skeleton className="h-36" />}
    {error && <p role="alert">{getErrorMessage(error)}</p>}
    {data && (
      <pre className="system-source">
        {data.lines.map((line, index) => (
          <span key={index}><span aria-hidden="true">{data.start_line + index}</span><code>{line}</code>{'\n'}</span>
        ))}
      </pre>
    )}
    {githubUrl && <a className="system-text-button mr-3" href={githubUrl} target="_blank" rel="noreferrer">
      Open GitHub source <ArrowUpRight size={14} />
    </a>}
    <Link className="system-text-button" to={`/app/explorer?file=${encodeURIComponent(reference.file_path)}&line=${start}`}>
      Open in Code Explorer <ArrowUpRight size={14} />
    </Link>
    <div className="guide-related">
      <h3>Incoming references</h3>
      {incoming.length ? incoming.slice(0, 8).map((item, i) =>
        <Reference key={i} reference={item.from} onSource={onSource}><strong>{item.label}</strong></Reference>)
        : <p>No incoming references resolved.</p>}
      <h3>Outgoing references</h3>
      {outgoing.length ? outgoing.slice(0, 8).map((item, i) =>
        item.to ? <Reference key={i} reference={item.to} onSource={onSource}><strong>{item.label}</strong></Reference>
          : <p key={i}>{item.label} · Datastore</p>)
        : <p>No outgoing references resolved.</p>}
    </div>
  </Section>
}

function ConnectionEvidence({ connection, onSource }: { connection: GuideConnection; onSource: OpenSource }) {
  return <Section title={connection.label}>
    {connection.evidence.map((item, index) => (
      <div className="guide-evidence" key={index}>
        <p>{item.certainty === 'static' ? 'Source evidence' : 'Inferred relationship'}</p>
        <Reference reference={item.from} onSource={onSource} />
        {item.to && <Reference reference={item.to} onSource={onSource} />}
      </div>
    ))}
  </Section>
}

function SystemMapContent({ repositoryId, guide }: { repositoryId: string; guide: RepositoryGuide }) {
  const [selection, setSelection] = useState<string | null>(null)
  const [source, setSource] = useState<CodeRef | null>(null)
  const [fileFilter, setFileFilter] = useState('')
  const component = guide.components.find((item) => item.id === selection)
  const connection = guide.connections.find((item) => item.id === selection)

  const chooseNode = (id: string | null) => {
    setSource(null)
    setFileFilter('')
    setSelection(id)
  }
  const closeInspector = () => {
    if (source) setSource(null)
    else chooseNode(null)
  }

  return (
    <div className="system-workspace" onKeyDown={(event) => {
      if (event.key === 'Escape') closeInspector()
    }}>
      <SystemCanvas guide={guide} selection={selection} onSelect={chooseNode} />
      {(source || component || connection) && (
        <aside className="system-inspector" aria-label="Architecture inspector">
          <header>
            <h2 className="system-inspector-heading guide-inspector-title">
              {source ? 'Source evidence' : component?.label ?? connection?.label}
            </h2>
            <button type="button" className="system-close" aria-label={source ? 'Back to details' : 'Close inspector'}
              onClick={closeInspector}>{source ? <ArrowLeft size={18} /> : <X size={18} />}</button>
          </header>
          <div className="system-inspector-content">
            {source ? <SourcePreview repositoryId={repositoryId} reference={source} guide={guide} onSource={setSource} /> : null}
            {!source && component && (
              <>
                <Section title={component.kind === 'store' ? 'Datastore evidence' : 'Files'}>
                  {component.files.length > 6 && <input className="guide-search" aria-label="Filter component files" placeholder="Filter files"
                    value={fileFilter} onChange={(event) => setFileFilter(event.target.value)} />}
                  {component.files.filter((file) => file.file_path.toLowerCase().includes(fileFilter.toLowerCase())).map((file, index) =>
                    <Reference key={file.file_path + ':' + file.start_line + ':' + index} reference={file} onSource={setSource}>
                      <strong>{file.role}</strong>
                    </Reference>)}
                </Section>
                <Section title="Connections">
                  {guide.connections.filter((link) => link.source !== link.target &&
                    (link.source === component.id || link.target === component.id)).slice(0, 20).map((link) => {
                    const otherId = link.source === component.id ? link.target : link.source
                    return <button type="button" className="system-reference" key={link.id} onClick={() => chooseNode(link.id)}>
                      {link.source === component.id ? '→ ' : '← '}{link.label} · {guide.components.find((item) => item.id === otherId)?.label}
                    </button>
                  })}
                </Section>
              </>
            )}
            {!source && connection && <ConnectionEvidence connection={connection} onSource={setSource} />}
          </div>
        </aside>
      )}
    </div>
  )
}

const actionPanels: Record<string, string> = {
  'action-client': 'User interaction', 'action-route': 'HTTP route',
  'action-view': 'View behavior', 'action-db': 'Database operations',
}

function ActionDetails({ action, selection, onSource, onSchema }: {
  action: BehaviorAction
  selection: string
  onSource: OpenSource
  onSchema: (table?: string) => void
}) {
  if (selection === 'action-client') {
    return <>
      <Section title="Client source">
        {action.ui.map((ref) => <Reference key={ref.file_path + ':' + ref.start_line} reference={ref} onSource={onSource} />)}
        {!action.ui.length && <p>A matching form, link or HTTP caller could not be resolved from source.</p>}
      </Section>
      <Section title="Access">
        {action.policies.length ? action.policies.map((policy) => <p key={policy}>{policy}</p>)
          : <p>Access rules could not be resolved from the view.</p>}
        {action.role_evidence.map((ref, index) => <Reference key={index} reference={ref} onSource={onSource} />)}
      </Section>
    </>
  }
  if (selection === 'action-route') {
    return <Section title="Route declaration">
      <p><span className="system-method" data-method={action.method ?? undefined}>{action.method ?? 'Method unresolved'}</span> <code>{action.path}</code></p>
      <Reference reference={action.route} onSource={onSource} />
      <Reference reference={action.view} onSource={onSource}><strong>View handler</strong></Reference>
    </Section>
  }
  if (selection === 'action-view') {
    return <>
      <Section title="What the view does">
        {action.work.map((item, index) => <p key={index}>{item}</p>)}
        {!action.work.length && <p>Downstream behavior could not be resolved from source.</p>}
        <Reference reference={action.view} onSource={onSource} />
      </Section>
      {!!action.templates.length && <Section title="Templates">{action.templates.map((ref) =>
        <Reference key={ref.file_path} reference={ref} onSource={onSource} />)}</Section>}
      {!!action.services.length && <Section title="Called code">{action.services.map((ref) =>
        <Reference key={ref.file_path + ':' + ref.start_line} reference={ref} onSource={onSource} />)}</Section>}
    </>
  }
  return <>
    <Section title="Data access">
      {action.operations.map((operation, index) => <div className="guide-evidence" key={index}>
        <p><strong>{operation.operation}</strong> <code>{operation.table}</code></p>
        {operation.inferred && <p>Inferred from the framework base class.</p>}
        <Reference reference={operation.source} onSource={onSource}>{operation.expression}</Reference>
        <button type="button" className="system-text-button" onClick={() => onSchema(operation.table)}>View model in ER diagram <ArrowRight size={13} /></button>
      </div>)}
    </Section>
  </>
}

function BehaviorWorkspace({ repositoryId, name, guide, behavior }: {
  repositoryId: string
  name: string
  guide: RepositoryGuide
  behavior: RepositoryBehavior
}) {
  const [mode, setMode] = useState<CanvasMode>('overview')
  const [action, setAction] = useState<BehaviorAction | null>(null)
  const [selection, setSelection] = useState<string | null>(null)
  const [source, setSource] = useState<CodeRef | null>(null)
  const [tableFocus, setTableFocus] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const selectedFeature = behavior.features.find((feature) => feature.id === selection)
  const actor = behavior.actors.find((item) => item.id === selection)
  const table = behavior.schema.tables.find((item) => item.id === selection)
  const term = search.trim().toLowerCase()
  const close = () => {
    if (source) setSource(null)
    else setSelection(null)
  }
  const openSchema = (name?: string) => {
    const table = behavior.schema.tables.find((item) => item.name === name)
    setTableFocus(table?.id ?? null)
    setSelection(table?.id ?? null)
    setSource(null)
    setSearch('')
    setMode('schema')
  }
  const select = (id: string) => {
    if (id === 'schema') { openSchema(); return }
    const nextAction = behavior.actions.find((item) => item.id === id)
    setSearch('')
    setSource(null)
    if (nextAction) {
      setAction(nextAction)
      setMode('action')
      setSelection(null)
    } else {
      setSelection(id)
      if (id.startsWith('tbl:')) setTableFocus(id)
    }
  }
  const back = () => {
    setSource(null)
    setSelection(null)
    setSearch('')
    setMode(mode === 'schema' && action ? 'action' : 'overview')
    if (mode === 'action') setAction(null)
  }
  const availableActions = behavior.actions.filter((item) =>
    (!selectedFeature || item.feature_id === selectedFeature.id) && (!actor || item.actor_ids.includes(actor.id))
    && (item.label + ' ' + item.path).toLowerCase().includes(term),
  )
  const showInspector = Boolean(selection || source)
  return (
    <div className="system-workspace behavior-workspace" onKeyDown={(event) => { if (event.key === 'Escape') close() }}>
      <div className="behavior-stage">
        <div className="behavior-toolbar">
          <div className="behavior-caption">
            {mode !== 'overview' && <button className="system-close" type="button" aria-label="Back to previous view" onClick={back}><ArrowLeft size={17} /></button>}
            <h1>{mode === 'schema' ? 'ER diagram' : mode === 'action' ? action?.label : name}</h1>
          </div>
          <div className="behavior-tools">
            {mode === 'overview' && behavior.actions.length > 0 && <button type="button" className="system-close" onClick={() => select('features')}>All actions</button>}
            {behavior.schema.tables.length > 0 && (mode === 'schema'
              ? <button type="button" className="system-close" onClick={() => select('tables')}>Find a model</button>
              : <button type="button" className="system-close" onClick={() => openSchema()}><Database size={14} /> ER diagram</button>)}
          </div>
        </div>
        {!behavior.actions.length && mode === 'overview' ? (
          <div className="behavior-empty">
            <p>No HTTP action could be resolved from this snapshot.</p>
            {behavior.schema.tables.length > 0 && <button type="button" className="system-close" onClick={() => openSchema()}>Open database schema</button>}
          </div>
        ) : <BehaviorCanvas behavior={behavior} mode={mode} action={action} tableFocus={tableFocus} selection={selection} onSelect={select} />}
      </div>
      {showInspector && <aside className="system-inspector" aria-label="Architecture inspector">
        <header>
          <h2 className="guide-inspector-title">{source ? 'Source evidence'
            : selectedFeature?.label ?? actor?.label ?? table?.model_class
              ?? actionPanels[selection ?? ''] ?? (selection === 'tables' ? 'Models' : 'Actions')}</h2>
          <button type="button" className="system-close" aria-label={source ? 'Back to details' : 'Close inspector'} onClick={close}>
            {source ? <ArrowLeft size={18} /> : <X size={18} />}
          </button>
        </header>
        <div className="system-inspector-content">
          {source ? <SourcePreview repositoryId={repositoryId} reference={source} guide={guide} onSource={setSource} />
            : mode === 'overview' ? <>
              <Section title="Available actions">
                {availableActions.length > 6 || search ? <input className="guide-search" aria-label="Filter actions"
                  placeholder="Find an action" value={search} onChange={(event) => setSearch(event.target.value)} /> : null}
                {availableActions.map((item) => <button type="button" className="system-reference behavior-action-item" key={item.id} onClick={() => select(item.id)}>
                  <span><strong>{item.label}</strong><code>{item.method ?? 'Method unresolved'} {item.path}</code></span><ArrowRight size={14} />
                </button>)}
                {!availableActions.length && <p>No matching actions.</p>}
                {behavior.limited && <p>Showing actions within the source analysis limit.</p>}
              </Section>
              {!!actor?.evidence.length && <Section title="Access evidence">{actor.evidence.map((ref, index) =>
                <Reference key={index} reference={ref} onSource={setSource} />)}</Section>}
            </> : mode === 'action' && action && selection ? <ActionDetails action={action} selection={selection} onSource={setSource} onSchema={openSchema} />
              : table ? <>
                <Section title={table.name}>
                  {table.external && <p>Framework model. The repository references this table.</p>}
                  <Reference reference={table} onSource={setSource}><strong>{table.external ? 'Repository reference' : 'Model declaration'}</strong></Reference>
                  <ul className="behavior-fields">
                    {table.fields.map((field) => <li key={field.name}>
                      <code>{field.name}</code><span>{field.pk ? 'PK · ' : field.fk_to ? 'FK · ' : ''}{field.type}{field.nullable ? ' · nullable' : ''}</span>
                    </li>)}
                  </ul>
                </Section>
                <Section title="Relationships">
                  {behavior.schema.relations.filter((relation) => relation.from_table === table.id || relation.to_table === table.id)
                    .map((relation, index) => {
                      const other = behavior.schema.tables.find((item) => item.id === (relation.from_table === table.id ? relation.to_table : relation.from_table))
                      return other && <button type="button" className="system-reference" key={index} onClick={() => select(other.id)}>
                        <span><strong>{other.model_class}</strong><code>{relation.from_field} · {relation.cardinality.replaceAll('_', ' ')}</code></span>
                        <ArrowRight size={14} />
                      </button>
                    })}
                </Section>
              </> : <Section title="Database models">
                <input className="guide-search" aria-label="Filter models" placeholder="Find a model" value={search} onChange={(event) => setSearch(event.target.value)} />
                {behavior.schema.tables.filter((item) => (item.name + ' ' + item.model_class).toLowerCase().includes(term))
                  .map((item) => <button type="button" className="system-reference" key={item.id} onClick={() => select(item.id)}>
                    <span><strong>{item.model_class}</strong><code>{item.name}</code></span><ArrowRight size={14} />
                  </button>)}
              </Section>}
        </div>
      </aside>}
    </div>
  )
}

export function SystemMap() {
  const { selectedRepository, selectedRepositoryId, isLoading, error, refetch } = useWorkspace()
  const query = useSystemMap(selectedRepositoryId)
  return (
    <section className="system-map" aria-label="Repository architecture">
      {error && !selectedRepositoryId ? (
        <div className="p-6"><ErrorState title="Could not load your repositories"
          description={getErrorMessage(error)} onRetry={refetch} /></div>
      ) : (
        <InsightsGate repositoryId={selectedRepositoryId} isLoading={isLoading || query.isLoading} error={query.error}
          onRetry={() => query.refetch()}>
          {query.data?.guide && selectedRepositoryId && (query.data.guide.behavior ?
            <BehaviorWorkspace key={selectedRepositoryId + ':' + query.data.guide.version} repositoryId={selectedRepositoryId}
              name={selectedRepository?.name ?? 'Repository'} guide={query.data.guide} behavior={query.data.guide.behavior} />
            : <SystemMapContent key={selectedRepositoryId + ':' + query.data.guide.version} repositoryId={selectedRepositoryId} guide={query.data.guide} />)}
        </InsightsGate>
      )}
    </section>
  )
}
