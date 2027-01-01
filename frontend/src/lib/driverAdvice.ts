import type { Checkpoint, RouteOption } from '../types/routing'
import { formatDuration } from './riskEngine'

export type DriverVerdictCode = 'ROLL' | 'CAUTION' | 'REROUTE' | 'HOLD'

export interface DriverVerdict {
  code: DriverVerdictCode
  headline: string
  detail: string
  accentColor: string
  bgColor: string
  borderColor: string
}

function summarizeHazardCause(route: RouteOption): string {
  const b = route.breakdown
  const parts: string[] = []
  if (b.peakSnowInHr >= 0.5) parts.push(`${b.peakSnowInHr.toFixed(1)}"/hr snow`)
  if (b.peakRainInHr >= 0.1) parts.push(`${b.peakRainInHr.toFixed(2)}"/hr rain`)
  if (b.peakWindMph >= 25) parts.push(`${Math.round(b.peakWindMph)} mph wind`)
  if (parts.length > 0) return parts.join(' + ')
  return `${Math.round(b.peakWindMph)} mph wind`
}

/**
 * Plain-English verdict so a driver immediately understands what they are looking at.
 * Never blames wind when rain/snow triggered No Travel, and never labels a #2/#3 route "best".
 */
export function buildRouteVerdict(
  route: RouteOption,
  recommended: RouteOption,
  loadWeightLb: number,
): DriverVerdict {
  const b = route.breakdown
  const loadK = `${Number((loadWeightLb / 1000).toFixed(1))}k lb`
  const cause = summarizeHazardCause(route)
  const isBest = route.isRecommended || route.id === recommended.id

  if (b.noTravelMiles > 0) {
    const canReroute = !isBest && recommended.breakdown.noTravelMiles === 0
    if (canReroute) {
      const diffMin = recommended.durationMinutes - route.durationMinutes
      const timeNote =
        diffMin > 0
          ? `adds ${formatDuration(diffMin)}`
          : diffMin < 0
            ? `saves ${formatDuration(Math.abs(diffMin))}`
            : 'same travel time'
      return {
        code: 'REROUTE',
        headline: `Take ${recommended.corridorCode} instead`,
        detail: `${route.corridorCode} hits ${b.noTravelMiles} mi of No Travel (${cause}) for your ${loadK} load. ${recommended.corridorCode} ${timeNote} and avoids it.`,
        accentColor: '#5B21B6',
        bgColor: '#F5F3FF',
        borderColor: '#DDD6FE',
      }
    }
    return {
      code: 'HOLD',
      headline: `Hold departure — ${b.noTravelMiles} mi No Travel`,
      detail: `Unsafe conditions (${cause}) affect this corridor. Try shifting departure with the 0–48h slider.`,
      accentColor: '#5B21B6',
      bgColor: '#F5F3FF',
      borderColor: '#DDD6FE',
    }
  }

  if (b.severeMiles > 0) {
    return {
      code: 'CAUTION',
      headline: `Severe weather on ${b.severeMiles} mi`,
      detail: `Peak conditions: ${cause}. Verify DOT chain/wind/flood advisories before entering.`,
      accentColor: '#991B1B',
      bgColor: '#FEF2F2',
      borderColor: '#FECACA',
    }
  }

  if (b.highMiles > 0) {
    return {
      code: 'CAUTION',
      headline: `Safe to roll — watch ${b.highMiles} mi stretch`,
      detail: `No shutdown zones for your ${loadK} load. Slow down for ${cause} and allow extra braking room.`,
      accentColor: '#9A3412',
      bgColor: '#FFF7ED',
      borderColor: '#FED7AA',
    }
  }

  if (!isBest) {
    const diffMin = route.durationMinutes - recommended.durationMinutes
    const timeNote =
      diffMin > 0
        ? `${formatDuration(diffMin)} slower than ${recommended.corridorCode}`
        : `comparable to ${recommended.corridorCode}`
    return {
      code: 'ROLL',
      headline: `Safe alternate — ${route.corridorCode} (#${route.rank})`,
      detail: `No severe weather along ${Math.round(route.distanceMiles).toLocaleString()} mi (${cause}), but ${timeNote} (best option).`,
      accentColor: '#0D9488',
      bgColor: '#F0FDFA',
      borderColor: '#99F6E4',
    }
  }

  return {
    code: 'ROLL',
    headline: `Clear corridor — best choice (${route.corridorCode})`,
    detail: `Low/moderate weather across all ${Math.round(route.distanceMiles).toLocaleString()} mi. Peak ${cause} stays within limits for ${loadK}.`,
    accentColor: '#166534',
    bgColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  }
}

export function describeCheckpointAction(cp: Checkpoint, loadWeightLb: number): string {
  if (cp.risk.level === 'unknown') {
    return 'No forecast data returned — confirm local DOT conditions.'
  }
  if (cp.risk.escalationReason) {
    return `${cp.risk.escalationReason}. Pull off or reroute before MI ${cp.mileMarker}.`
  }
  if (cp.risk.level === 'no_travel') {
    if (cp.weather.snowInHr > 3) return `Whiteout snow (${cp.weather.snowInHr.toFixed(1)}"/hr) — stop advised.`
    if (cp.weather.rainInHr > 1) return `Flash-flood rain (${cp.weather.rainInHr.toFixed(2)}"/hr) — stop advised.`
    return `Extreme wind (${Math.round(cp.weather.windMph)} mph) — stop advised.`
  }
  if (cp.risk.level === 'severe') {
    if (cp.weather.snowInHr >= 2) return `Heavy snow (${cp.weather.snowInHr.toFixed(1)}"/hr) — chains or hold advised.`
    if (cp.weather.rainInHr >= 0.5) return `Heavy rain (${cp.weather.rainInHr.toFixed(2)}"/hr) — hydroplane risk, slow down.`
    return `High hazard for ${Number((loadWeightLb / 1000).toFixed(1))}k lb trailer. Reduce speed or delay.`
  }
  if (cp.risk.level === 'high') {
    if (cp.weather.rainInHr >= 0.25) return `Moderate-heavy rain (${cp.weather.rainInHr.toFixed(2)}"/hr) — wet braking distance up.`
    if (cp.weather.snowInHr >= 1) return `Snow accumulation (${cp.weather.snowInHr.toFixed(1)}"/hr) — reduce speed.`
    return `Watch crosswinds (${Math.round(cp.weather.windMph)} mph) & wet braking distance.`
  }
  if (cp.risk.level === 'moderate') {
    return `Steady driving — keep both hands on wheel near ${Math.round(cp.weather.windMph)} mph gusts.`
  }
  return `Good highway conditions at MI ${cp.mileMarker}.`
}
