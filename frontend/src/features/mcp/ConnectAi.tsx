import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, Copy, Plug, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ErrorState, NoRepositoryState, Skeleton } from '@/components/ui'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { API_BASE_URL, getErrorMessage, http } from '@/lib/api'

interface Grant {
  id: string
  name: string
  created_at: string
  expires_at: string
}

type CreatedGrant = Grant & { token: string }

function RepositoryConnections({ repositoryId }: { repositoryId: string }) {
  const [name, setName] = useState('AI client')
  const [days, setDays] = useState(7)
  const [created, setCreated] = useState<CreatedGrant | null>(null)
  const [copyStatus, setCopyStatus] = useState('')
  const [currentTime, setCurrentTime] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const queryClient = useQueryClient()
  const queryKey = ['mcp-grants', repositoryId]
  const path = '/repository/' + encodeURIComponent(repositoryId) + '/mcp-grants'
  const url = new URL(API_BASE_URL + '/mcp', window.location.origin).href
  const grants = useQuery({ queryKey, queryFn: () => http.get<Grant[]>(path).then(({ data }) => data) })
  const create = useMutation({
    mutationFn: () => http.post<CreatedGrant>(path, { name, days }).then(({ data }) => data),
    onSuccess: (grant) => {
      setCreated(grant)
      setCopyStatus('')
      void queryClient.invalidateQueries({ queryKey })
    },
  })
  const revoke = useMutation({
    mutationFn: (id: string) => http.delete(path + '/' + encodeURIComponent(id)),
    onSuccess: (_, id) => {
      if (created?.id === id) setCreated(null)
      void queryClient.invalidateQueries({ queryKey })
    },
  })
  const config = created && JSON.stringify({
    mcpServers: { cypher: { type: 'http', url, headers: { Authorization: 'Bearer ' + created.token } } },
  }, null, 2)
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopyStatus('Copied.')
    } catch {
      setCopyStatus('Select the configuration to copy it manually.')
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
      <section className="panel p-5">
        <h2 className="font-semibold">Create a connection</h2>
        <p className="mt-2 text-sm text-[var(--text-2)]">
          Grants read-only access to this repository’s architecture, flows and indexed source excerpts.
        </p>
        <form className="mt-4 grid gap-3" onSubmit={(event) => { event.preventDefault(); create.mutate() }}>
          <label className="grid gap-1.5 text-xs text-[var(--text-2)]">Client name
            <input className="input" value={name} maxLength={80} required onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="grid gap-1.5 text-xs text-[var(--text-2)]">Expires after
            <select className="input" value={days} onChange={(event) => setDays(Number(event.target.value))}>
              <option value={1}>1 day</option><option value={7}>7 days</option><option value={30}>30 days</option>
            </select>
          </label>
          <button className="btn btn-primary btn-sm justify-self-start" type="submit" disabled={create.isPending}>
            <Plug size={15} /> {create.isPending ? 'Creating…' : 'Create access'}
          </button>
          {create.error && <p role="alert" className="text-sm text-[var(--danger)]">{getErrorMessage(create.error)}</p>}
        </form>
        {config && (
          <div className="mt-5 border-t border-[var(--border)] pt-4">
            <h3 className="text-sm font-semibold">MCP configuration</h3>
            <p className="mt-1 text-xs text-[var(--text-2)]">Copy this into a client that supports HTTP MCP servers with custom Authorization headers. The credential is shown once.</p>
            <textarea aria-label="MCP client configuration" className="input mt-3 min-h-48 w-full font-mono text-xs"
              value={config} readOnly spellCheck={false} />
            <div className="mt-2 flex items-center gap-2">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void copy(config)}>
                <Copy size={14} /> Copy configuration
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCreated(null)}>
                <X size={14} /> Hide credential
              </button>
              {copyStatus && <span className="text-xs text-[var(--text-2)]" role="status">{copyStatus}</span>}
            </div>
          </div>
        )}
      </section>

      <section className="panel p-5">
        <h2 className="font-semibold">Repository connections</h2>
        <p className="mt-2 text-sm text-[var(--text-2)]">A revoked connection loses access immediately.</p>
        {grants.isLoading && <Skeleton className="mt-4 h-14" />}
        {grants.error && <ErrorState className="mt-4" compact description={getErrorMessage(grants.error)}
          onRetry={() => void grants.refetch()} />}
        <div className="mt-4 grid gap-2">
          {grants.data?.map((grant) => (
            <div key={grant.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-3">
              <div>
                <p className="text-sm font-medium">{grant.name}</p>
                <p className="text-xs text-[var(--text-2)]">
                  {Date.parse(grant.expires_at) <= currentTime ? 'Expired' : 'Expires ' + new Date(grant.expires_at).toLocaleDateString()}
                </p>
              </div>
              <button className="btn btn-secondary btn-sm" type="button" disabled={revoke.isPending}
                onClick={() => revoke.mutate(grant.id)}>Revoke</button>
            </div>
          ))}
          {grants.data?.length === 0 && <p className="text-sm text-[var(--text-2)]">No connections added yet.</p>}
          {revoke.error && <p className="text-sm text-[var(--danger)]" role="alert">{getErrorMessage(revoke.error)}</p>}
        </div>
        <div className="mt-5 border-t border-[var(--border)] pt-4">
          <h3 className="text-sm font-semibold">Try asking your AI</h3>
          <p className="mt-2 text-sm text-[var(--text-2)]">Which file should I start with? Trace one main flow and cite the code.</p>
        </div>
      </section>
    </div>
  )
}

export function ConnectAi() {
  const { selectedRepository, repositories, setSelectedRepositoryId, isLoading, error, refetch } = useWorkspace()
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-xl font-semibold">Connect AI</h1>
          <p className="mt-1 text-sm text-[var(--text-2)]">Give an MCP client access to the repository you choose.</p></div>
        {selectedRepository && <Link className="btn btn-secondary btn-sm" to="/app/map">Repository architecture <ArrowUpRight size={14} /></Link>}
      </header>
      {isLoading && <Skeleton className="h-32" />}
      {error && <ErrorState compact description={getErrorMessage(error)} onRetry={refetch} />}
      {!isLoading && !error && !selectedRepository &&
        <NoRepositoryState actionTo="/app/repositories" description="Upload or select a repository to connect an AI client." />}
      {selectedRepository && (
        <>
          <label className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-2)]">Repository
            <select className="input max-w-full" value={selectedRepository.repository_id}
              onChange={(event) => setSelectedRepositoryId(event.target.value)}>
              {repositories.map((repo) => <option key={repo.repository_id} value={repo.repository_id}>{repo.name}</option>)}
            </select>
          </label>
          <RepositoryConnections key={selectedRepository.repository_id} repositoryId={selectedRepository.repository_id} />
        </>
      )}
    </div>
  )
}
