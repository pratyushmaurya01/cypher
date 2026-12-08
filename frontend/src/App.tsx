import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Compass, ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { FullPageLoader } from '@/components/ui'
import { useAuth } from '@/contexts/AuthContext'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { LandingPage } from '@/pages/LandingPage'
import { AuthPage } from '@/pages/auth/AuthPage'
import { OverviewPage } from '@/pages/overview/OverviewPage'
import { RepositoriesPage } from '@/pages/repositories/RepositoriesPage'
import { RepositoryDetailPage } from '@/pages/repositories/RepositoryDetailPage'
import { CodeExplorerPage } from '@/pages/explorer/CodeExplorerPage'
import { ChatPage } from '@/pages/chat/ChatPage'
import { GraphPage } from '@/pages/graph/GraphPage'
import { RepoMapPage } from '@/pages/map/RepoMapPage'
import { RequestFlowPage } from '@/pages/flow/RequestFlowPage'
import { DataModelPage } from '@/pages/data-model/DataModelPage'
import { AccessPage } from '@/pages/access/AccessPage'
import { TourPage } from '@/pages/tour/TourPage'
import { HighlightProvider } from '@/features/insights/HighlightContext'
import { DependenciesPage } from '@/pages/dependencies/DependenciesPage'
import { Brand } from '@/components/brand'
import { ChatWorkspace } from './components/chat/ChatWorkspace'
import { ThemeProvider as LegacyThemeProvider } from './context/ThemeContext'

function ComingSoonPage({ title }: { title: string }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center p-6">
      <h2 className="text-xl font-semibold text-[var(--text)]">{title}</h2>
      <p className="mt-2 text-sm text-[var(--text-3)]">This module is coming soon.</p>
    </div>
  )
}

function ChatWorkspaceRoute() {
  const navigate = useNavigate()
  return (
    <LegacyThemeProvider>
      <ChatWorkspace onBackToLanding={() => navigate('/')} />
    </LegacyThemeProvider>
  )
}

function EmbeddedChatRoute() {
  const navigate = useNavigate()
  const { selectedRepositoryId } = useWorkspace()
  return (
    <LegacyThemeProvider>
      <ChatWorkspace
        embedded
        selectedRepoId={selectedRepositoryId}
        onBackToLanding={() => navigate('/app')}
      />
    </LegacyThemeProvider>
  )
}

function RequireAuth() {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)]">
        <FullPageLoader label="Restoring your session…" />
      </div>
    )
  }

  if (!user) {
    return (
      <Navigate
        to="/auth"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    )
  }

  return <Outlet />
}

function PublicOnly({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)]">
        <FullPageLoader label="Loading CYPHER…" />
      </div>
    )
  }
  if (user) return <Navigate to="/app" replace />
  return <>{children}</>
}

function NotFoundPage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[var(--bg)] px-6 text-center">
      <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--panel-2)]">
        <Compass className="h-5 w-5 text-[var(--text-3)]" />
      </div>
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--text-4)]">
        404 — route not found
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-[var(--text)]">
        This path is not in the graph
      </h1>
      <p className="mt-2 max-w-sm text-sm text-[var(--text-3)]">
        The page you requested does not exist. Return to the workspace and continue exploring.
      </p>
      <div className="mt-6 flex items-center gap-2">
        <Link to="/app" className="btn btn-primary btn-sm">
          Open workspace
        </Link>
        <Link to="/" className="btn btn-secondary btn-sm">
          <ArrowLeft className="h-3.5 w-3.5" />
          Home
        </Link>
      </div>
      <div className="mt-10 opacity-60">
        <Brand compact />
      </div>
    </div>
  )
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/chat" element={<ChatWorkspaceRoute />} />
      <Route
        path="/auth"
        element={
          <PublicOnly>
            <AuthPage />
          </PublicOnly>
        }
      />
      <Route element={<RequireAuth />}>
        <Route
          path="/app"
          element={
            <HighlightProvider>
              <AppLayout />
            </HighlightProvider>
          }
        >
          <Route index element={<OverviewPage />} />
          <Route path="repositories" element={<RepositoriesPage />} />
          <Route path="repositories/:repositoryId" element={<RepositoryDetailPage />} />
          <Route path="explorer" element={<CodeExplorerPage />} />
          <Route path="chat" element={<EmbeddedChatRoute />} />
          <Route path="map" element={<RepoMapPage />} />
          <Route path="flow" element={<RequestFlowPage />} />
          <Route path="flow/:routeId" element={<RequestFlowPage />} />
          <Route path="data-model" element={<DataModelPage />} />
          <Route path="access" element={<AccessPage />} />
          <Route path="tour" element={<TourPage />} />
          <Route path="graph" element={<GraphPage />} />
          <Route path="dependencies" element={<DependenciesPage />} />
          <Route path="api-explorer" element={<ComingSoonPage title="API Explorer" />} />
          <Route path="reports" element={<ComingSoonPage title="Reports" />} />
          <Route path="settings" element={<ComingSoonPage title="Settings" />} />
          <Route path="search" element={<ComingSoonPage title="Search" />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
