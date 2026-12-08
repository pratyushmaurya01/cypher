import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { useFlowDetail, useFlowRoutes } from '@/hooks/insightsQueries'
import { InsightsTabs } from '@/features/insights/InsightsTabs'
import { InsightsGate } from '@/features/insights/InsightsGate'
import { MonacoDrawer } from '@/features/insights/MonacoDrawer'
import { EndpointList } from '@/features/flow/EndpointList'
import { JourneyStepper } from '@/features/flow/JourneyStepper'
import { ShapePanel } from '@/features/flow/ShapePanel'

export function RequestFlowPage() {
  const { selectedRepositoryId } = useWorkspace()
  const { routeId } = useParams<{ routeId?: string }>()
  const navigate = useNavigate()
  const [monacoFile, setMonacoFile] = useState<{ path: string; line?: number } | null>(null)

  const { data: routesData, isLoading, error, refetch } = useFlowRoutes(selectedRepositoryId)
  const activeRouteId = routeId
    ? decodeURIComponent(routeId)
    : routesData?.routes[0]?.route_id ?? null

  const { data: detail } = useFlowDetail(selectedRepositoryId, activeRouteId)

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col overflow-hidden">
      <InsightsTabs />

      <InsightsGate
        repositoryId={selectedRepositoryId}
        isLoading={isLoading}
        error={error}
        onRetry={() => refetch()}
      >
        {routesData && (
          <div className="flex flex-1 min-h-0 overflow-hidden">
            <EndpointList
              routes={routesData.routes}
              selectedRouteId={activeRouteId}
              onSelect={(id) => navigate(`/app/flow/${encodeURIComponent(id)}`)}
            />

            {detail ? (
              <>
                <JourneyStepper
                  steps={detail.steps}
                  onOpenStepSource={(path, line) => setMonacoFile({ path, line })}
                />
                <ShapePanel detail={detail} />
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center text-xs text-[var(--text-3)]">
                Select an endpoint to trace its request flow.
              </div>
            )}
          </div>
        )}
      </InsightsGate>

      <MonacoDrawer
        repositoryId={selectedRepositoryId}
        filePath={monacoFile?.path ?? null}
        startLine={monacoFile?.line}
        onClose={() => setMonacoFile(null)}
      />
    </div>
  )
}
