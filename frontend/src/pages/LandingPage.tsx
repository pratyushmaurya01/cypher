import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Boxes,
  BrainCircuit,
  CheckCircle2,
  Code2,
  Database,
  FileSearch,
  GitBranch,
  Layers,
  Network,
  Radar,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Terminal,
  Workflow,
} from 'lucide-react'
import { Brand } from '@/components/brand'
import { Badge, Button } from '@/components/ui'
import { useAuth } from '@/contexts/AuthContext'
import { useTheme } from '@/contexts/ThemeContext'

const features = [
  {
    icon: ScanSearch,
    title: 'Static analysis, not guesswork',
    description:
      'Python AST parsing extracts modules, classes, functions, parameters, docstrings and line ranges. Source is parsed, never executed.',
  },
  {
    icon: Network,
    title: 'A queryable knowledge graph',
    description:
      'DEFINES, IMPORTS, CALLS, INHERITS, INSTANTIATES and ROUTES_TO relationships are persisted in Neo4j and scoped per repository.',
  },
  {
    icon: BrainCircuit,
    title: 'Retrieval-grounded AI chat',
    description:
      'Ask questions in natural language. Answers are fused from graph traversal and semantic retrieval, with validated file and line citations.',
  },
  {
    icon: GitBranch,
    title: 'Dependency intelligence',
    description:
      'Trace module imports, discover circular dependencies, inspect external packages and follow call chains across your codebase.',
  },
  {
    icon: Code2,
    title: 'A VS Code-style explorer',
    description:
      'Browse the real snapshot with a file tree, Monaco editor, tabs, symbol outlines and exact source ranges served by the API.',
  },
  {
    icon: FileSearch,
    title: 'Evidence-backed reports',
    description:
      'Parsing failures, import cycles, dead-code candidates, HTTP routes and graph totals compiled into a report you can export.',
  },
]

const pipeline = [
  {
    icon: Boxes,
    step: '01',
    title: 'Upload or import',
    description: 'Send a Python ZIP archive or import a public GitHub repository.',
  },
  {
    icon: Terminal,
    step: '02',
    title: 'Parse with AST',
    description: 'Build a repository-wide symbol index and resolve calls, imports and routes.',
  },
  {
    icon: Database,
    step: '03',
    title: 'Persist the graph',
    description: 'Idempotent Cypher ingestion writes a versioned graph projection into Neo4j.',
  },
  {
    icon: Sparkles,
    step: '04',
    title: 'Explore and ask',
    description: 'Walk the graph, read source, inspect dependencies and chat with cited evidence.',
  },
]

const modules = [
  {
    icon: Code2,
    title: 'Code Explorer',
    points: ['File tree from the real snapshot', 'Monaco editor with Python highlighting', 'Symbol outline with line navigation'],
  },
  {
    icon: Network,
    title: 'Knowledge Graph',
    points: ['Bounded node and edge projection', 'Filter by entity and relationship type', 'Entity detail with relationships'],
  },
  {
    icon: Radar,
    title: 'API Explorer',
    points: ['Reads the live OpenAPI schema', 'Search every backend route', 'Send authenticated GET requests'],
  },
]

export function LandingPage() {
  const { user } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const primaryTo = user ? '/app' : '/auth?mode=register'

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-[var(--bg)] selection:bg-[var(--accent)] selection:text-white">
      <div className="aurora" aria-hidden="true" />

      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/78 backdrop-blur-xl">
        <div className="mx-auto flex h-[64px] max-w-6xl items-center justify-between gap-4 px-5">
          <Link to="/" aria-label="CYPHER home">
            <Brand tagline />
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {[
              ['Features', '#features'],
              ['Pipeline', '#pipeline'],
              ['Modules', '#modules'],
              ['Architecture', '#architecture'],
            ].map(([label, href]) => (
              <a
                key={href}
                href={href}
                className="rounded-lg px-3 py-2 text-xs font-medium text-[var(--text-3)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text)]"
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="hidden rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-3)] transition-colors hover:text-[var(--text)] sm:block"
            >
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
            {user ? (
              <Link to="/app" className="btn btn-primary btn-sm">
                Open workspace
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  to="/auth"
                  className="rounded-lg px-3 py-2 text-xs font-semibold text-[var(--text-2)] transition-colors hover:text-[var(--text)]"
                >
                  Sign in
                </Link>
                <Link to={primaryTo} className="btn btn-primary btn-sm">
                  Get started
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="relative">
        <section className="relative mx-auto max-w-6xl px-5 pb-20 pt-16 sm:pt-24">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-6 flex justify-center">
              <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border-accent)] bg-[var(--accent-glow-soft)] px-3.5 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.13em] text-[var(--accent)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] pulse-dot" />
                Code intelligence platform
              </span>
            </div>
            <h1 className="text-[2.6rem] font-semibold leading-[1.04] tracking-[-0.04em] text-[var(--text)] sm:text-[3.8rem]">
              Understand your code.
              <br />
              <span className="text-gradient">Visualize everything.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-[15px] leading-relaxed text-[var(--text-2)] sm:text-base">
              CYPHER turns Python repositories into a queryable knowledge graph — then layers
              retrieval-grounded AI, dependency analysis and a full source explorer on top.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link to={primaryTo} className="btn btn-primary btn-lg w-full sm:w-auto">
                {user ? 'Open workspace' : 'Start analyzing code'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a href="#features" className="btn btn-secondary btn-lg w-full sm:w-auto">
                Explore capabilities
              </a>
            </div>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11px] text-[var(--text-3)]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" /> Source is parsed, never executed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" /> Tenant-isolated graph queries
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" /> Real API data only
              </span>
            </div>
          </div>

          <div className="animate-fade-in relative mx-auto mt-14 max-w-5xl">
            <div className="absolute -inset-x-8 -top-8 bottom-0 rounded-[2rem] bg-[radial-gradient(ellipse_at_top,rgba(124,92,255,0.16),transparent_65%)] blur-2xl" />
            <div className="relative overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9)]">
              <div className="flex items-center gap-2 border-b border-[var(--border)] bg-[var(--panel-2)] px-4 py-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f56]/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#ffbd2e]/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#27c93f]/80" />
                <span className="ml-3 flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--panel-3)] px-2 py-1 font-mono text-[10px] text-[var(--text-3)]">
                  <ShieldCheck className="h-3 w-3" /> cypher / knowledge-graph
                </span>
                <span className="ml-auto hidden items-center gap-1.5 text-[10px] text-[var(--text-4)] sm:flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" /> graph schema
                </span>
              </div>
              <div className="grid gap-0 md:grid-cols-[220px_1fr]">
                <div className="hidden border-r border-[var(--border)] bg-[var(--panel-2)]/50 p-4 md:block">
                  <p className="mb-3 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-4)]">
                    Relationships
                  </p>
                  <div className="space-y-1.5">
                    {[
                      ['DEFINES', 'Module → Class / Function'],
                      ['CALLS', 'Function → Function'],
                      ['IMPORTS', 'Module → Module'],
                      ['INHERITS', 'Class → Class'],
                      ['INSTANTIATES', 'Function → Class'],
                      ['ROUTES_TO', 'Route → Handler'],
                    ].map(([label, path]) => (
                      <div
                        key={label}
                        className="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5"
                      >
                        <p className="font-mono text-[9.5px] font-semibold text-[var(--accent-2)]">{label}</p>
                        <p className="mt-0.5 truncate text-[9px] text-[var(--text-4)]">{path}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="relative min-h-[330px] overflow-hidden p-4 sm:p-6">
                  <div className="dot-bg absolute inset-0 opacity-40" />
                  <svg viewBox="0 0 760 330" className="relative h-[300px] w-full sm:h-[330px]">
                    <defs>
                      <linearGradient id="edge-g" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#8B6BFF" />
                        <stop offset="100%" stopColor="#43C9FF" />
                      </linearGradient>
                    </defs>
                    {[
                      ['380', '165', '160', '82'],
                      ['380', '165', '600', '82'],
                      ['380', '165', '150', '248'],
                      ['380', '165', '608', '248'],
                      ['160', '82', '150', '248'],
                      ['600', '82', '608', '248'],
                    ].map(([x1, y1, x2, y2], index) => (
                      <line
                        key={index}
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="url(#edge-g)"
                        strokeOpacity="0.28"
                        strokeWidth="1.2"
                      />
                    ))}
                    {[
                      { x: 380, y: 165, label: 'auth.py', sub: 'Module', core: true },
                      { x: 160, y: 82, label: 'User', sub: 'Class' },
                      { x: 600, y: 82, label: 'login', sub: 'Function' },
                      { x: 150, y: 248, label: 'verify_password', sub: 'Function' },
                      { x: 608, y: 248, label: 'Session', sub: 'Class' },
                    ].map((node) => (
                      <g key={node.label} transform={`translate(${node.x}, ${node.y})`}>
                        <rect
                          x="-70"
                          y="-24"
                          width="140"
                          height="48"
                          rx="10"
                          fill={node.core ? 'rgba(124,92,255,0.16)' : 'var(--panel-2)'}
                          stroke={node.core ? 'rgba(124,92,255,0.65)' : 'var(--border-strong)'}
                        />
                        <circle cx="-52" cy="0" r="4" fill={node.core ? '#9d86ff' : '#43C9FF'} />
                        <text x="-40" y="4" fill="var(--text)" fontSize="11.5" fontFamily="Inter, sans-serif" fontWeight="600">
                          {node.label}
                        </text>
                        <text x="38" y="4" fill="var(--text-4)" fontSize="9" fontFamily="Inter, sans-serif" textAnchor="end">
                          {node.sub}
                        </text>
                      </g>
                    ))}
                  </svg>
                  <div className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--panel)]/90 px-2 py-1 text-[9px] text-[var(--text-4)] backdrop-blur">
                    <Layers className="h-3 w-3" /> Schema illustration
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="relative border-t border-[var(--border)] bg-[var(--panel)]/30 py-20">
          <div className="mx-auto max-w-6xl px-5">
            <div className="max-w-2xl">
              <Badge tone="accent">Platform capabilities</Badge>
              <h2 className="mt-4 text-2xl font-semibold tracking-[-0.03em] text-[var(--text)] sm:text-3xl">
                Built for the way engineers actually read code
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--text-2)]">
                Every module is backed by a real backend endpoint. No mock dashboards, no
                fabricated graph edges, no placeholder AI answers.
              </p>
            </div>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((feature) => {
                const Icon = feature.icon
                return (
                  <div key={feature.title} className="card card-hover p-5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--panel-2)]">
                      <Icon className="h-4 w-4 text-[var(--accent)]" />
                    </div>
                    <h3 className="mt-4 text-sm font-semibold text-[var(--text)]">{feature.title}</h3>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--text-3)]">
                      {feature.description}
                    </p>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        <section id="pipeline" className="relative py-20">
          <div className="mx-auto max-w-6xl px-5">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl">
                <Badge tone="neutral">The pipeline</Badge>
                <h2 className="mt-4 text-2xl font-semibold tracking-[-0.03em] text-[var(--text)] sm:text-3xl">
                  From repository to reasoning
                </h2>
              </div>
              <p className="max-w-md text-sm leading-relaxed text-[var(--text-3)]">
                Static analysis produces structured graph data. Neo4j stores the projection. The
                API serves it back with authorization checks on every query.
              </p>
            </div>
            <div className="mt-10 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {pipeline.map((item, index) => {
                const Icon = item.icon
                return (
                  <div key={item.step} className="relative rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
                    <div className="flex items-center justify-between">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--panel-2)]">
                        <Icon className="h-4 w-4 text-[var(--accent-2)]" />
                      </span>
                      <span className="font-mono text-[10px] text-[var(--text-4)]">{item.step}</span>
                    </div>
                    <h3 className="mt-4 text-sm font-semibold text-[var(--text)]">{item.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-3)]">
                      {item.description}
                    </p>
                    {index < pipeline.length - 1 ? (
                      <ArrowRight className="absolute -right-3 top-1/2 hidden h-4 w-4 -translate-y-1/2 text-[var(--text-4)] xl:block" />
                    ) : null}
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        <section id="modules" className="relative border-y border-[var(--border)] bg-[var(--panel)]/30 py-20">
          <div className="mx-auto max-w-6xl px-5">
            <div className="max-w-2xl">
              <Badge tone="neutral">Inside the workspace</Badge>
              <h2 className="mt-4 text-2xl font-semibold tracking-[-0.03em] text-[var(--text)] sm:text-3xl">
                Three surfaces, one codebase
              </h2>
            </div>
            <div className="mt-10 grid gap-4 lg:grid-cols-3">
              {modules.map((module) => {
                const Icon = module.icon
                return (
                  <div key={module.title} className="card p-5">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-accent)] bg-[var(--accent-glow-soft)]">
                        <Icon className="h-4 w-4 text-[var(--accent)]" />
                      </span>
                      <h3 className="text-sm font-semibold text-[var(--text)]">{module.title}</h3>
                    </div>
                    <ul className="mt-4 space-y-2">
                      {module.points.map((point) => (
                        <li key={point} className="flex items-start gap-2 text-xs text-[var(--text-3)]">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" />
                          {point}
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        <section id="architecture" className="relative py-20">
          <div className="mx-auto max-w-6xl px-5">
            <div className="grid gap-8 lg:grid-cols-[1fr_1.25fr] lg:items-center">
              <div>
                <Badge tone="accent">Architecture</Badge>
                <h2 className="mt-4 text-2xl font-semibold tracking-[-0.03em] text-[var(--text)] sm:text-3xl">
                  A production backend under a focused interface
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-[var(--text-2)]">
                  FastAPI serves typed endpoints, SQLAlchemy tracks ownership and snapshots, and
                  Neo4j holds the graph. The frontend talks to that contract directly through a
                  typed API client with loading, error and empty states everywhere.
                </p>
                <div className="mt-6 grid grid-cols-2 gap-3">
                  {[
                    { icon: Workflow, label: 'FastAPI + Pydantic' },
                    { icon: Database, label: 'SQLAlchemy + SQLite/Postgres' },
                    { icon: Network, label: 'Neo4j + Cypher' },
                    { icon: BrainCircuit, label: 'Gemini hybrid RAG' },
                  ].map((item) => {
                    const Icon = item.icon
                    return (
                      <div
                        key={item.label}
                        className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-2.5 text-[11px] text-[var(--text-2)]"
                      >
                        <Icon className="h-3.5 w-3.5 text-[var(--accent-2)]" />
                        {item.label}
                      </div>
                    )
                  })}
                </div>
              </div>
              <div className="card overflow-hidden">
                <div className="border-b border-[var(--border)] px-4 py-3">
                  <p className="text-[11px] font-semibold text-[var(--text)]">Request path</p>
                </div>
                <div className="space-y-2 p-4 font-mono text-[10.5px]">
                  {[
                    ['browser', 'React + TanStack Query'],
                    ['client', 'typed Axios · Bearer JWT'],
                    ['api', 'FastAPI /api/v1 · ownership checks'],
                    ['service', 'analysis · source · RAG'],
                    ['data', 'SQLAlchemy · Neo4j · snapshot files'],
                  ].map(([tag, text], index) => (
                    <div key={tag} className="flex items-center gap-3">
                      <span className="w-16 shrink-0 text-right text-[var(--text-4)]">{tag}</span>
                      <span className="flex-1 rounded-md border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-1.5 text-[var(--text-2)]">
                        {text}
                      </span>
                    </div>
                  ))}
                  <p className="pt-2 text-center text-[10px] text-[var(--text-4)]">
                    ↓ responses are typed and validated at every layer
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="relative pb-24">
          <div className="mx-auto max-w-6xl px-5">
            <div className="relative overflow-hidden rounded-2xl border border-[var(--border-accent)] bg-[linear-gradient(120deg,rgba(124,92,255,0.14),rgba(77,159,255,0.06)_55%,transparent)] p-8 sm:p-12">
              <div className="grid-bg absolute inset-0 opacity-40" aria-hidden="true" />
              <div className="relative flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
                <div className="max-w-xl">
                  <h2 className="text-2xl font-semibold tracking-[-0.03em] text-[var(--text)]">
                    Map your codebase today
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-2)]">
                    Create a workspace, upload a Python repository, and explore the graph in
                    minutes.
                  </p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Link to={primaryTo} className="btn btn-primary btn-lg">
                    {user ? 'Open workspace' : 'Create account'}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link to="/auth" className="btn btn-secondary btn-lg">
                    Sign in
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        <footer className="border-t border-[var(--border)] py-8">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <Brand compact />
              <div className="text-[10.5px] leading-relaxed text-[var(--text-4)]">
                <p className="font-medium text-[var(--text-2)]">CYPHER</p>
                <p>Understand your code. Visualize everything.</p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-[10.5px] text-[var(--text-4)]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3 w-3" /> Authorization enforced server-side
              </span>
              <span className="inline-flex items-center gap-1.5">
                <GitBranch className="h-3 w-3" /> {new Date().getFullYear()}
              </span>
            </div>
          </div>
        </footer>
      </main>
    </div>
  )
}
