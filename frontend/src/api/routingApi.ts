import { buildPreviewPlan } from '../data/corridors'
import type { PlanRequest, PlanResponse } from '../types/routing'
import apiClient from './client'

export async function checkBackendHealth(): Promise<'connected' | 'offline'> {
  try {
    const res = await apiClient.get<{ status: string }>('/health/', {
      // Render free tier cold start can take ~30s; probe long enough to see it wake.
      timeout: 35_000,
    })
    return res.data?.status === 'ok' ? 'connected' : 'offline'
  } catch {
    return 'offline'
  }
}

/**
 * Calls the live Django POST /api/routes/ endpoint (Nominatim + OSRM + batched Open-Meteo).
 * If the live third-party services are unreachable/offline, falls back with an explicit notice.
 */
export async function planWeatherRoutes(
  req: PlanRequest,
): Promise<PlanResponse> {
  try {
    const res = await apiClient.post<PlanResponse>('/routes/', req, {
      // 45s covers the ~30s Render free-tier cold start plus route + weather fetches.
      timeout: 45_000,
    })
    if (res.data && Array.isArray(res.data.routes) && res.data.routes.length > 0) {
      return {
        ...res.data,
        truckLengthFt: req.truckLengthFt,
        dataSource: 'live',
      }
    }
    throw new Error('Backend returned an empty route list.')
  } catch (err) {
    const detail =
      err instanceof Error ? err.message : 'Live routing backend unavailable'
    const preview = buildPreviewPlan(req)
    return {
      ...preview,
      truckLengthFt: req.truckLengthFt,
      dataSource: 'preview',
      statusNotice: `Live API unavailable (${detail}) — showing scored preview corridor.`,
    }
  }
}
