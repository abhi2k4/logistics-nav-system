import type {
  Checkpoint,
  EvaluatedRisk,
  RiskLevel,
  RouteBreakdown,
  RouteOption,
  WeatherConditionKind,
  WeatherSample,
} from '../types/routing'

import { RISK_COLORS } from './riskColors'

export const RISK_ORDER: Record<RiskLevel, number> = {
  unknown: -1,
  low: 0,
  moderate: 1,
  high: 2,
  severe: 3,
  no_travel: 4,
}

export const RISK_LABELS: Record<RiskLevel, string> = {
  low: RISK_COLORS.low.label,
  moderate: RISK_COLORS.moderate.label,
  high: RISK_COLORS.high.label,
  severe: RISK_COLORS.severe.label,
  no_travel: RISK_COLORS.no_travel.label,
  unknown: RISK_COLORS.unknown.label,
}

export const RISK_META: Record<
  RiskLevel,
  {
    color: string
    bg: string
    border: string
    text: string
    description: string
  }
> = {
  low: {
    color: RISK_COLORS.low.solid,
    bg: RISK_COLORS.low.tintBg,
    border: RISK_COLORS.low.border,
    text: RISK_COLORS.low.text,
    description: RISK_COLORS.low.description,
  },
  moderate: {
    color: RISK_COLORS.moderate.solid,
    bg: RISK_COLORS.moderate.tintBg,
    border: RISK_COLORS.moderate.border,
    text: RISK_COLORS.moderate.text,
    description: RISK_COLORS.moderate.description,
  },
  high: {
    color: RISK_COLORS.high.solid,
    bg: RISK_COLORS.high.tintBg,
    border: RISK_COLORS.high.border,
    text: RISK_COLORS.high.text,
    description: RISK_COLORS.high.description,
  },
  severe: {
    color: RISK_COLORS.severe.solid,
    bg: RISK_COLORS.severe.tintBg,
    border: RISK_COLORS.severe.border,
    text: RISK_COLORS.severe.text,
    description: RISK_COLORS.severe.description,
  },
  no_travel: {
    color: RISK_COLORS.no_travel.solid,
    bg: RISK_COLORS.no_travel.tintBg,
    border: RISK_COLORS.no_travel.border,
    text: RISK_COLORS.no_travel.text,
    description: RISK_COLORS.no_travel.description,
  },
  unknown: {
    color: RISK_COLORS.unknown.solid,
    bg: RISK_COLORS.unknown.tintBg,
    border: RISK_COLORS.unknown.border,
    text: RISK_COLORS.unknown.text,
    description: RISK_COLORS.unknown.description,
  },
}

/**
 * Exact Spotter PDF thresholds:
 * Wind: <25 | 25-34 | 35-44 | 45-54 | >=55 mph
 */
export function classifyWind(windMph: number): RiskLevel {
  if (windMph >= 55) return 'no_travel'
  if (windMph >= 45) return 'severe'
  if (windMph >= 35) return 'high'
  if (windMph >= 25) return 'moderate'
  return 'low'
}

/**
 * Exact Spotter PDF thresholds:
 * Rain: <0.10 | 0.10-0.25 | 0.25-0.50 | 0.50-1.00 | >1.00 in/hr
 */
export function classifyRain(rainInHr: number): RiskLevel {
  if (rainInHr > 1.0) return 'no_travel'
  if (rainInHr >= 0.5) return 'severe'
  if (rainInHr >= 0.25) return 'high'
  if (rainInHr >= 0.1) return 'moderate'
  return 'low'
}

/**
 * Exact Spotter PDF thresholds:
 * Snow: <0.5 | 0.5-1.0 | 1.0-2.0 | 2.0-3.0 | >3.0 in/hr
 */
export function classifySnow(snowInHr: number): RiskLevel {
  if (snowInHr > 3.0) return 'no_travel'
  if (snowInHr >= 2.0) return 'severe'
  if (snowInHr >= 1.0) return 'high'
  if (snowInHr >= 0.5) return 'moderate'
  return 'low'
}

function maxRisk(a: RiskLevel, b: RiskLevel): RiskLevel {
  return RISK_ORDER[a] >= RISK_ORDER[b] ? a : b
}

/**
 * Evaluates full checkpoint weather risk including Spotter PDF load rules:
 * - >=55 mph -> No Travel for any load
 * - 45-54 mph + >30,000 lb -> No Travel
 * - 35-44 mph + >40,000 lb -> Severe
 */
export function evaluateWeatherRisk(
  weather: WeatherSample,
  loadWeightLb: number,
): EvaluatedRisk {
  const windLevel = classifyWind(weather.windMph)
  const rainLevel = classifyRain(weather.rainInHr)
  const snowLevel = classifySnow(weather.snowInHr)

  let baseLevel = maxRisk(maxRisk(windLevel, rainLevel), snowLevel)
  let level = baseLevel
  let loadEscalated = false
  let escalationReason: string | null = null

  if (weather.windMph >= 55) {
    level = 'no_travel'
    escalationReason = `Wind ${Math.round(weather.windMph)} mph (≥55 mph limit for any load)`
  } else if (weather.windMph >= 45 && loadWeightLb > 30_000) {
    if (RISK_ORDER[level] < RISK_ORDER.no_travel) {
      loadEscalated = true
    }
    level = 'no_travel'
    escalationReason = `${Math.round(weather.windMph)} mph wind + ${loadWeightLb.toLocaleString()} lb (>30k lb) → No Travel`
  } else if (weather.windMph >= 35 && loadWeightLb > 40_000) {
    if (RISK_ORDER[level] < RISK_ORDER.severe) {
      loadEscalated = true
      level = 'severe'
    }
    escalationReason = `${Math.round(weather.windMph)} mph wind + ${loadWeightLb.toLocaleString()} lb (>40k lb) → Severe`
  }

  let dominantFactor: WeatherConditionKind = 'clear'
  const maxOrder = RISK_ORDER[baseLevel]
  if (maxOrder > 0) {
    if (RISK_ORDER[snowLevel] === maxOrder) dominantFactor = 'snow'
    else if (RISK_ORDER[rainLevel] === maxOrder) dominantFactor = 'rain'
    else dominantFactor = 'wind'
  } else if (weather.snowInHr >= 0.1) {
    dominantFactor = 'snow'
  } else if (weather.rainInHr >= 0.03) {
    dominantFactor = 'rain'
  } else if (weather.windMph >= 15) {
    dominantFactor = 'wind'
  }

  // Ensure score reflects load-escalated level cleanly (0..4)
  baseLevel = maxRisk(maxRisk(windLevel, rainLevel), snowLevel)
  const score = RISK_ORDER[level]

  return {
    level,
    baseLevel,
    score,
    windLevel,
    rainLevel,
    snowLevel,
    dominantFactor,
    loadEscalated,
    escalationReason,
  }
}

export function computeRouteBreakdown(checkpoints: Checkpoint[]): RouteBreakdown {
  let lowMiles = 0
  let moderateMiles = 0
  let highMiles = 0
  let severeMiles = 0
  let noTravelMiles = 0
  let weightedScore = 0
  let totalMiles = 0
  let maxRiskLevel: RiskLevel = 'low'
  let peakWindMph = 0
  let peakRainInHr = 0
  let peakSnowInHr = 0
  const factorWeight: Record<WeatherConditionKind, number> = {
    clear: 0,
    wind: 0,
    rain: 0,
    snow: 0,
  }

  for (const cp of checkpoints) {
    const miles = cp.segmentMiles
    totalMiles += miles
    weightedScore += cp.risk.score * miles

    switch (cp.risk.level) {
      case 'low':
        lowMiles += miles
        break
      case 'moderate':
        moderateMiles += miles
        break
      case 'high':
        highMiles += miles
        break
      case 'severe':
        severeMiles += miles
        break
      case 'no_travel':
        noTravelMiles += miles
        break
    }

    if (RISK_ORDER[cp.risk.level] > RISK_ORDER[maxRiskLevel]) {
      maxRiskLevel = cp.risk.level
    }

    peakWindMph = Math.max(peakWindMph, cp.weather.windMph)
    peakRainInHr = Math.max(peakRainInHr, cp.weather.rainInHr)
    peakSnowInHr = Math.max(peakSnowInHr, cp.weather.snowInHr)

    factorWeight[cp.risk.dominantFactor] += miles * (cp.risk.score + 0.5)
  }

  let dominantWeather: WeatherConditionKind = 'clear'
  let bestWeight = -1
  for (const key of ['snow', 'rain', 'wind', 'clear'] as WeatherConditionKind[]) {
    if (factorWeight[key] > bestWeight) {
      bestWeight = factorWeight[key]
      dominantWeather = key
    }
  }

  return {
    lowMiles: Math.round(lowMiles),
    moderateMiles: Math.round(moderateMiles),
    highMiles: Math.round(highMiles),
    severeMiles: Math.round(severeMiles),
    noTravelMiles: Math.round(noTravelMiles),
    averageRiskScore: totalMiles > 0 ? Number((weightedScore / totalMiles).toFixed(2)) : 0,
    maxRiskLevel,
    peakWindMph: Math.round(peakWindMph),
    peakRainInHr: Number(peakRainInHr.toFixed(2)),
    peakSnowInHr: Number(peakSnowInHr.toFixed(2)),
    dominantWeather,
  }
}

/**
 * Ranks routes per Spotter PDF priority:
 * 1. Fewest No Travel miles (safety gate)
 * 2. Fewest Severe miles
 * 3. Fewest High miles
 * 4. Lowest average risk score
 * 5. Shortest travel time
 */
export function rankRoutes(routes: RouteOption[]): RouteOption[] {
  const sorted = [...routes].sort((a, b) => {
    if (a.breakdown.noTravelMiles !== b.breakdown.noTravelMiles) {
      return a.breakdown.noTravelMiles - b.breakdown.noTravelMiles
    }
    if (a.breakdown.severeMiles !== b.breakdown.severeMiles) {
      return a.breakdown.severeMiles - b.breakdown.severeMiles
    }
    if (a.breakdown.highMiles !== b.breakdown.highMiles) {
      return a.breakdown.highMiles - b.breakdown.highMiles
    }
    if (a.breakdown.averageRiskScore !== b.breakdown.averageRiskScore) {
      return a.breakdown.averageRiskScore - b.breakdown.averageRiskScore
    }
    return a.durationMinutes - b.durationMinutes
  })

  const best = sorted[0]
  return sorted.map((route, idx) => {
    const isRecommended = idx === 0
    let reason = 'Fallback alternative'

    if (isRecommended) {
      const next = sorted[1]
      if (!next) {
        reason = 'Only available corridor for selected endpoints.'
      } else if (route.breakdown.noTravelMiles < next.breakdown.noTravelMiles) {
        reason = `Avoids ${next.breakdown.noTravelMiles - route.breakdown.noTravelMiles} No Travel mi vs ${next.corridorCode}.`
      } else if (route.breakdown.severeMiles < next.breakdown.severeMiles) {
        reason = `${next.breakdown.severeMiles - route.breakdown.severeMiles} fewer Severe mi than ${next.corridorCode}.`
      } else if (route.breakdown.highMiles < next.breakdown.highMiles) {
        reason = `${next.breakdown.highMiles - route.breakdown.highMiles} fewer High-risk mi than ${next.corridorCode}.`
      } else if (route.breakdown.averageRiskScore < next.breakdown.averageRiskScore) {
        reason = `Lowest average risk (${route.breakdown.averageRiskScore.toFixed(2)}) across all checkpoints.`
      } else {
        reason = `Tied on risk profile with shortest drive time (${formatDuration(route.durationMinutes)}).`
      }
    } else {
      const extraNoTravel = route.breakdown.noTravelMiles - best.breakdown.noTravelMiles
      const extraSevere = route.breakdown.severeMiles - best.breakdown.severeMiles
      const extraHigh = route.breakdown.highMiles - best.breakdown.highMiles
      const diffMin = route.durationMinutes - best.durationMinutes

      if (extraNoTravel > 0) {
        reason = `+${extraNoTravel} mi No Travel exposure vs recommended`
      } else if (extraSevere > 0) {
        reason = `+${extraSevere} mi Severe exposure vs recommended`
      } else if (extraHigh > 0) {
        reason = `+${extraHigh} mi High-risk exposure vs recommended`
      } else if (diffMin > 0) {
        reason = `${formatDuration(diffMin)} slower at comparable risk`
      } else {
        reason = `Higher avg risk (${route.breakdown.averageRiskScore.toFixed(2)} vs ${best.breakdown.averageRiskScore.toFixed(2)})`
      }
    }

    return {
      ...route,
      rank: idx + 1,
      isRecommended,
      recommendationReason: reason,
    }
  })
}

export function formatDuration(minutes: number): string {
  const hrs = Math.floor(minutes / 60)
  const mins = Math.round(minutes % 60)
  if (hrs === 0) return `${mins}m`
  if (mins === 0) return `${hrs}h`
  return `${hrs}h ${mins}m`
}

export function formatEtaTime(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleString('en-US', {
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function formatClockShort(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

export function getActiveLoadRuleSummary(loadWeightLb: number): {
  label: string
  detail: string
  tier: 'standard' | 'heavy' | 'max'
} {
  if (loadWeightLb > 40_000) {
    return {
      label: 'Heavy Wind Escalation (>40k lb)',
      detail: '35–44 mph → Severe · 45–54 mph → No Travel',
      tier: 'max',
    }
  }
  if (loadWeightLb > 30_000) {
    return {
      label: 'Mid-Heavy Wind Escalation (>30k lb)',
      detail: '45–54 mph → No Travel · ≥55 mph → No Travel',
      tier: 'heavy',
    }
  }
  return {
    label: 'Standard Threshold (≤30k lb)',
    detail: '≥55 mph → No Travel for any load',
    tier: 'standard',
  }
}
