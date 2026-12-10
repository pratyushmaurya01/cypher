import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { Repository } from '@/types'
import { useRepositories } from '@/hooks/queries'
import { useAuth } from './AuthContext'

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
  const { user, loading } = useAuth()
  const userId = user?.id
  const storageKey = userId === undefined ? null : `${ACTIVE_REPO_KEY}.${userId}`
  const { data, isLoading, isError, error, refetch } = useRepositories(userId)
  const repositories = useMemo(() => data ?? [], [data])
  const [selection, setSelection] = useState<{ key: string; id: string } | null>(null)
  const [openUploadSignal, setOpenUploadSignal] = useState(0)

  const preferredId = useMemo(() => {
    if (!storageKey) return null
    if (selection?.key === storageKey) return selection.id
    try {
      return localStorage.getItem(storageKey) ?? localStorage.getItem(ACTIVE_REPO_KEY)
    } catch {
      return null
    }
  }, [selection, storageKey])
  const selectedRepository = repositories.find((repo) => repo.repository_id === preferredId) ?? repositories[0] ?? null
  const selectedRepositoryId = selectedRepository?.repository_id ?? null

  const setSelectedRepositoryId = useCallback((id: string) => {
    if (!storageKey) return
    setSelection({ key: storageKey, id })
    try {
      localStorage.setItem(storageKey, id)
    } catch {
      /* ignore */
    }
  }, [storageKey])
  const requestUpload = useCallback(() => setOpenUploadSignal((value) => value + 1), [])

  const value = useMemo(
    () => ({
      repositories,
      selectedRepository,
      selectedRepositoryId,
      setSelectedRepositoryId,
      isLoading: loading || isLoading,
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
      loading,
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
