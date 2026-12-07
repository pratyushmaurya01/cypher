import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { Repository } from '@/types'
import { useRepositories } from '@/hooks/queries'

interface WorkspaceContextValue {
  repositories: Repository[]
  selectedRepository: Repository | null
  selectedRepositoryId: string | null
  setSelectedRepositoryId: (id: string) => void
  isLoading: boolean
  isError: boolean
  error: Error | null
  refetch: () => void
  openUploadSignal: number
  requestUpload: () => void
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null)
const ACTIVE_REPO_KEY = 'cypher.activeRepository'

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { data, isLoading, isError, error, refetch } = useRepositories()
  const repositories = useMemo(() => data ?? [], [data])
  const [selectedRepositoryId, setSelectedId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_REPO_KEY)
    } catch {
      return null
    }
  })
  const [openUploadSignal, setOpenUploadSignal] = useState(0)

  useEffect(() => {
    if (repositories.length === 0) {
      if (selectedRepositoryId !== null) setSelectedId(null)
      return
    }
    const exists = repositories.some((repo) => repo.repository_id === selectedRepositoryId)
    if (!exists) {
      setSelectedId(repositories[0].repository_id)
    }
  }, [repositories, selectedRepositoryId])

  useEffect(() => {
    try {
      if (selectedRepositoryId) localStorage.setItem(ACTIVE_REPO_KEY, selectedRepositoryId)
      else localStorage.removeItem(ACTIVE_REPO_KEY)
    } catch {
      /* ignore */
    }
  }, [selectedRepositoryId])

  const setSelectedRepositoryId = useCallback((id: string) => setSelectedId(id), [])
  const requestUpload = useCallback(() => setOpenUploadSignal((value) => value + 1), [])

  const selectedRepository = useMemo(
    () =>
      repositories.find((repo) => repo.repository_id === selectedRepositoryId) ?? null,
    [repositories, selectedRepositoryId],
  )

  const value = useMemo(
    () => ({
      repositories,
      selectedRepository,
      selectedRepositoryId,
      setSelectedRepositoryId,
      isLoading,
      isError,
      error: error as Error | null,
      refetch: () => {
        void refetch()
      },
      openUploadSignal,
      requestUpload,
    }),
    [
      repositories,
      selectedRepository,
      selectedRepositoryId,
      setSelectedRepositoryId,
      isLoading,
      isError,
      error,
      refetch,
      openUploadSignal,
      requestUpload,
    ],
  )

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) throw new Error('useWorkspace must be used within WorkspaceProvider')
  return ctx
}
