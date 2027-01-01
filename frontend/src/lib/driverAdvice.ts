import type { Checkpoint, RouteOption } from '../types/routing'
import { RISK_COLORS } from './riskColors'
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

/**
 * Plain-English verdict so a driver immediately understands the call to action.
 * Colors come from RISK_COLORS — never inline hex here.
 */
export function buildRouteVerdict(
  route: RouteOption,
  recommended: RouteOption,
  loadWeightLb: number,
): DriverVerdict {
  const b = route.breakdown
  const loadK = `${Number((loadWeightLb / 1000).toFixed(1))}k lb`
  const noTravelColors = RISK_COLORS.no_travel
  const severeColors = RISK_COLORS.severe
  const highColors = RISK_COLORS.high
  const lowColors = RISK_COLORS.low

  if (b.noTravelMiles > 0) {
    const canReroute = recommended.id !== route.id && recommended.breakdown.noTravelMiles === 0
    if (canReroute) {
      const extraMin = Math.max(0, recommended.durationMinutes - route.durationMinutes)
      return {
        code: 'REROUTE',
        headline: `Take ${recommended.corridorCode} instead`,
        detail: `${route.corridorCode} hits ${b.noTravelMiles} mi of No Travel conditions (${Math.round(b.peakWindMph)} mph wind) for your ${loadK} load. ${recommended.corridorCode} adds ${formatDuration(extraMin)} and avoids it.`,
        accentColor: noTravelColors.text,
        bgColor: noTravelColors.tintBg,
        borderColor: noTravelColors.border,
      }
    }
    return {
      code: 'HOLD',
      headline: `Hold departure — ${b.noTravelMiles} mi No Travel`,
      detail: `All corridors cross unsafe conditions (${Math.round(b.peakWindMph)} mph wind, ${b.peakSnowInHr.toFixed(1)}"/hr snow). Delay departure using the 0–48h slider below.`,
      accentColor: noTravelColors.text,
      bgColor: noTravelColors.tintBg,
      borderColor: noTravelColors.border,
    }
  }

  if (b.severeMiles > 0) {
    return {
      code: 'CAUTION',
      headline: `Severe weather on ${b.severeMiles} mi`,
      detail: `Expect peak ${Math.round(b.peakWindMph)} mph winds or heavy precipitation (${b.peakRainInHr.toFixed(2)}"/hr rain, ${b.peakSnowInHr.toFixed(1)}"/hr snow). Verify chain/wind advisories before entering.`,
      accentColor: severeColors.text,
      bgColor: severeColors.tintBg,
      borderColor: severeColors.border,
    }
  }

  if (b.highMiles > 0) {
    return {
      code: 'CAUTION',
      headline: `Safe to roll — watch ${b.highMiles} mi stretch`,
      detail: `No shutdown zones for your ${loadK} load. Reduce speed in ${Math.round(b.peakWindMph)} mph gusts and allow extra braking room.`,
      accentColor: highColors.text,
      bgColor: highColors.tintBg,
      borderColor: highColors.border,
    }
  }

  return {
    code: 'ROLL',
    headline: `Clear corridor — best choice (${route.corridorCode})`,
    detail: `Low/moderate weather across all ${route.distanceMiles.toLocaleString()} mi. Peak wind ${Math.round(b.peakWindMph)} mph stays well inside limits for ${loadK}.`,
    accentColor: lowColors.text,
    bgColor: lowColors.tintBg,
    borderColor: lowColors.border,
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
    return `High hazard for ${Math.round(loadWeightLb / 1000)}k lb trailer. Reduce speed sharply or delay.`
  }
  if (cp.risk.level === 'high') {
    return `Watch crosswinds (${Math.round(cp.weather.windMph)} mph) & wet braking distance.`
  }
  if (cp.risk.level === 'moderate') {
    return `Steady driving — keep both hands on wheel near ${Math.round(cp.weather.windMph)} mph gusts.`
  }
  return `Good highway conditions at MI ${cp.mileMarker}.`
}
