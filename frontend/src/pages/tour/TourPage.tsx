import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { useArchitecture, useInsightsOverview, useTour } from '@/hooks/insightsQueries'
import { InsightsTabs } from '@/features/insights/InsightsTabs'
import { InsightsGate } from '@/features/insights/InsightsGate'
import { MonacoDrawer } from '@/features/insights/MonacoDrawer'
import { MapCanvas } from '@/features/map/MapCanvas'
import { TourCard } from '@/features/tour/TourCard'
import { ReadingOrder } from '@/features/tour/ReadingOrder'
import { OverviewCard } from '@/features/tour/OverviewCard'

export function TourPage() {
  const { selectedRepositoryId } = useWorkspace()
  const navigate = useNavigate()
  const [stepIndex, setStepIndex] = useState(0)
  const [monacoFile, setMonacoFile] = useState<{ path: string; line?: number } | null>(null)

  const { data: tour, isLoading, error, refetch } = useTour(selectedRepositoryId)
  const { data: arch } = useArchitecture(selectedRepositoryId, { level: 'files' })
  const { data: overview } = useInsightsOverview(selectedRepositoryId)

  const steps = tour?.steps ?? []
  const currentStep = steps[stepIndex]

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setStepIndex((i) => Math.min(steps.length - 1, i + 1))
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((i) => Math.max(0, i - 1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [steps.length])

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col overflow-hidden">
      <InsightsTabs />

      <InsightsGate
        repositoryId={selectedRepositoryId}
        isLoading={isLoading}
        error={error}
        onRetry={() => refetch()}
      >
        {tour && (
          <div className="flex flex-1 min-h-0 overflow-hidden">
            {overview && (
              <OverviewCard
                overview={overview}
                onOpenSource={(path, line) => setMonacoFile({ path, line })}
              />
            )}

            <div className="relative flex-1 min-w-0 bg-[var(--bg)]">
              {arch && (
                <MapCanvas
                  architecture={arch}
                  expandedMap={{}}
                  selectedIds={currentStep?.node_ids ?? []}
                  hoverId={null}
                  onSelectNode={() => {}}
                  onHoverNode={() => {}}
                  readOnly
                />
              )}

              {currentStep && (
                <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center px-4">
                  <TourCard
                    step={currentStep}
                    index={stepIndex}
                    total={steps.length}
                    onPrev={() => setStepIndex((i) => Math.max(0, i - 1))}
                    onNext={() => setStepIndex((i) => Math.min(steps.length - 1, i + 1))}
                    onExit={() => navigate('/app/map')}
                  />
                </div>
              )}
            </div>

            <ReadingOrder steps={steps} currentIndex={stepIndex} onSelect={setStepIndex} />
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
