import { buildPreviewPlan } from '../data/corridors'
import type { PlanRequest, PlanResponse } from '../types/routing'
import apiClient from './client'

/**
 * Checks Django backend health endpoint.
 */
export async function checkBackendHealth(): Promise<'connected' | 'offline'> {
  try {
    const res = await apiClient.get<{ status: string }>('/health/', {
      timeout: 2500,
    })
    return res.data?.status === 'ok' ? 'connected' : 'offline'
  } catch {
    return 'offline'
  }
}

/**
 * Calls Django POST /api/routes/ + /api/heatmap/ when implemented.
 * Falls back cleanly to the exact client-side Spotter PDF risk engine
 * over realistic interstate corridor data when the API returns 501 or is offline.
 */
export async function planWeatherRoutes(
  req: PlanRequest,
): Promise<PlanResponse> {
  try {
    const res = await apiClient.post<PlanResponse>('/routes/', req, {
      timeout: 4000,
    })
    if (res.data && Array.isArray(res.data.routes) && res.data.routes.length > 0) {
      return {
        ...res.data,
        dataSource: 'live',
      }
    }
  } catch {
    // Graceful fallback while backend endpoints remain stubbed (501)
  }
  return buildPreviewPlan(req)
}
