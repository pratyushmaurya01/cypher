import axios from 'axios'
import { http } from '@/lib/api'
import type { InsightsNotReadyError, InsightsStatus } from '@/types/insights'

export function isInsightsNotReady(err: unknown): err is InsightsNotReadyError {
  if (axios.isAxiosError(err) && err.response?.status === 409) {
    return (err.response.data?.detail ?? err.response.data)?.code === 'INSIGHTS_NOT_READY'
  }
  return false
}

export function getNotReadyStage(err: unknown): string {
  if (axios.isAxiosError(err) && err.response?.status === 409) {
    return (err.response.data?.detail ?? err.response.data)?.stage ?? 'analyzing'
  }
  return 'analyzing'
}

export const insightsApi = {
  async getStatus(repositoryId: string): Promise<InsightsStatus> {
    const { data } = await http.get<InsightsStatus>('/graph/insights/status', {
      params: { repository_id: repositoryId },
    })
    return data
  },
}
