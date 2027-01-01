import { useMutation, useQuery } from '@tanstack/react-query'
import { checkBackendHealth, planWeatherRoutes } from '../api/routingApi'
import type { PlanRequest, PlanResponse } from '../types/routing'

export function useBackendHealthQuery() {
  return useQuery({
    queryKey: ['backend-health'],
    queryFn: checkBackendHealth,
    refetchInterval: 60_000,
  })
}

export function usePlanRoutesMutation(onSuccess?: (data: PlanResponse) => void) {
  return useMutation({
    mutationFn: (request: PlanRequest) => planWeatherRoutes(request),
    onSuccess,
  })
}
