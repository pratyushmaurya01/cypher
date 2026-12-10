import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import type { User } from '@/types'
import { useQueryClient } from '@tanstack/react-query'
import { TOKEN_KEY } from '@/config/api'
import { authApi, getToken, setToken } from '@/lib/api'

interface AuthContextValue {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<User>
  register: (email: string, password: string) => Promise<User>
  logout: () => void
  setUser: (user: User | null) => void
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const queryClient = useQueryClient()

  const logout = useCallback(() => {
    setToken(null)
    queryClient.clear()
    setUser(null)
  }, [queryClient])

  const refresh = useCallback(async () => {
    const token = getToken()
    if (!token) {
      setUser(null)
      setLoading(false)
      return
    }
    try {
      const me = await authApi.me()
      if (getToken() === token) setUser(me)
    } catch {
      if (getToken() === token) logout()
    } finally {
      setLoading(false)
    }
  }, [logout])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    const onSessionChange = () => {
      queryClient.clear()
      setUser(null)
      setLoading(true)
      void refresh()
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === TOKEN_KEY || event.key === null) onSessionChange()
    }
    window.addEventListener('cypher:auth-session', onSessionChange)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('cypher:auth-session', onSessionChange)
      window.removeEventListener('storage', onStorage)
    }
  }, [queryClient, refresh])

  const login = useCallback(async (email: string, password: string) => {
    const response = await authApi.login(email, password)
    queryClient.clear()
    setUser(null)
    setToken(response.access_token)
    const me = await authApi.me()
    if (getToken() === response.access_token) setUser(me)
    return me
  }, [queryClient])

  const register = useCallback(
    async (email: string, password: string) => {
      await authApi.signup(email, password)
      return login(email, password)
    },
    [login],
  )

  const value = useMemo(
    () => ({ user, loading, login, register, logout, setUser, refresh }),
    [user, loading, login, register, logout, refresh],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
