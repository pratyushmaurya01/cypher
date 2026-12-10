import { useQuery } from '@tanstack/react-query'
import { insightsApi } from '@/lib/insightsApi'

const STALE_TIME = 5 * 60 * 1000

export function useInsightsStatus(repositoryId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['insights', 'status', repositoryId],
    queryFn: () => insightsApi.getStatus(repositoryId!),
    enabled: Boolean(repositoryId) && enabled,
    refetchInterval: (query) => {
      const stage = query.state.data?.stage
      return stage === 'pending' || stage === 'running' ? 3000 : false
    },
  })
}
