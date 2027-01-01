import { describe, expect, it } from 'vitest'
import {
  classifyRain,
  classifySnow,
  classifyWind,
  evaluateWeatherRisk,
  rankRoutes,
} from './riskEngine'
import type { RouteOption } from '../types/routing'

// ---------------------------------------------------------------------------
// Weather threshold boundary tests (§1.1 — every boundary must be explicit)
// ---------------------------------------------------------------------------

describe('classifyWind — Spotter PDF thresholds', () => {
  it('24.9 mph → low', () => expect(classifyWind(24.9)).toBe('low'))
  it('25 mph → moderate (lower boundary)', () => expect(classifyWind(25)).toBe('moderate'))
  it('34.9 mph → moderate (upper boundary)', () => expect(classifyWind(34.9)).toBe('moderate'))
  it('35 mph → high (lower boundary)', () => expect(classifyWind(35)).toBe('high'))
  it('44.9 mph → high (upper boundary)', () => expect(classifyWind(44.9)).toBe('high'))
  it('45 mph → severe (lower boundary)', () => expect(classifyWind(45)).toBe('severe'))
  it('54.9 mph → severe (upper boundary)', () => expect(classifyWind(54.9)).toBe('severe'))
  it('55 mph → no_travel (lower boundary)', () => expect(classifyWind(55)).toBe('no_travel'))
  it('100 mph → no_travel', () => expect(classifyWind(100)).toBe('no_travel'))
})

describe('classifyRain — Spotter PDF thresholds', () => {
  it('0.09 in/hr → low', () => expect(classifyRain(0.09)).toBe('low'))
  it('0.10 in/hr → moderate (lower boundary)', () => expect(classifyRain(0.1)).toBe('moderate'))
  it('0.24 in/hr → moderate (upper boundary)', () => expect(classifyRain(0.24)).toBe('moderate'))
  it('0.25 in/hr → high (lower boundary)', () => expect(classifyRain(0.25)).toBe('high'))
  it('0.49 in/hr → high (upper boundary)', () => expect(classifyRain(0.49)).toBe('high'))
  it('0.50 in/hr → severe (lower boundary)', () => expect(classifyRain(0.5)).toBe('severe'))
  // PDF uses > 1.00 for no_travel, so exactly 1.00 is still severe
  it('1.00 in/hr → severe (boundary — PDF uses > 1.00 for no_travel)', () => expect(classifyRain(1.0)).toBe('severe'))
  it('1.01 in/hr → no_travel (strictly above boundary)', () => expect(classifyRain(1.01)).toBe('no_travel'))
})

describe('classifySnow — Spotter PDF thresholds', () => {
  it('0.49 in/hr → low', () => expect(classifySnow(0.49)).toBe('low'))
  it('0.50 in/hr → moderate (lower boundary)', () => expect(classifySnow(0.5)).toBe('moderate'))
  it('0.99 in/hr → moderate (upper boundary)', () => expect(classifySnow(0.99)).toBe('moderate'))
  it('1.0 in/hr → high (lower boundary)', () => expect(classifySnow(1.0)).toBe('high'))
  it('1.99 in/hr → high (upper boundary)', () => expect(classifySnow(1.99)).toBe('high'))
  it('2.0 in/hr → severe (lower boundary)', () => expect(classifySnow(2.0)).toBe('severe'))
  // PDF uses > 3.0 for no_travel, so exactly 3.0 is still severe
  it('3.0 in/hr → severe (boundary — PDF uses > 3.0 for no_travel)', () => expect(classifySnow(3.0)).toBe('severe'))
  it('3.01 in/hr → no_travel (strictly above boundary)', () => expect(classifySnow(3.01)).toBe('no_travel'))
})

// ---------------------------------------------------------------------------
// Load-weight override tests (§1.1 — all three override tiers must be covered)
// ---------------------------------------------------------------------------

describe('evaluateWeatherRisk — load override rules', () => {
  const clear = { rainInHr: 0, snowInHr: 0, temperatureF: 55 }

  it('55 mph → no_travel for any load (universal gate)', () => {
    for (const lb of [5_000, 20_000, 35_000, 48_000]) {
      const r = evaluateWeatherRisk({ windMph: 55, ...clear }, lb)
      expect(r.level).toBe('no_travel')
      expect(r.loadEscalated).toBe(false) // universal rule, not a load escalation
    }
  })

  it('48 mph + 25,000 lb → severe (below 30k lb threshold — no escalation)', () => {
    const r = evaluateWeatherRisk({ windMph: 48, ...clear }, 25_000)
    expect(r.level).toBe('severe')
    expect(r.loadEscalated).toBe(false)
  })

  it('48 mph + 30,001 lb → no_travel (first load override tier)', () => {
    const r = evaluateWeatherRisk({ windMph: 48, ...clear }, 30_001)
    expect(r.level).toBe('no_travel')
    expect(r.loadEscalated).toBe(true)
  })

  it('40 mph + 40,001 lb → severe (second load override tier)', () => {
    const r = evaluateWeatherRisk({ windMph: 40, ...clear }, 40_001)
    expect(r.level).toBe('severe')
    expect(r.loadEscalated).toBe(true)
  })

  it('40 mph + 40,000 lb → high (exactly at threshold — override does NOT apply)', () => {
    const r = evaluateWeatherRisk({ windMph: 40, ...clear }, 40_000)
    expect(r.level).toBe('high')
    expect(r.loadEscalated).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// rankRoutes tie-break tests (§1.1 — all four priority levels must be explicit)
// ---------------------------------------------------------------------------

function makeRoute(id: string, overrides: Partial<RouteOption['breakdown']> & { durationMinutes?: number }): RouteOption {
  const { durationMinutes = 600, ...breakdown } = overrides
  return {
    id,
    name: id,
    corridorCode: id,
    viaSummary: '',
    distanceMiles: 500,
    durationMinutes,
    geometry: [],
    checkpoints: [],
    breakdown: {
      lowMiles: 500,
      moderateMiles: 0,
      highMiles: 0,
      severeMiles: 0,
      noTravelMiles: 0,
      averageRiskScore: 0,
      maxRiskLevel: 'low',
      peakWindMph: 10,
      peakRainInHr: 0,
      peakSnowInHr: 0,
      dominantWeather: 'clear',
      ...breakdown,
    },
    isRecommended: false,
    rank: 0,
    recommendationReason: '',
  }
}

describe('rankRoutes — sort priority', () => {
  it('tier 1: fewer No Travel miles wins regardless of other stats', () => {
    const a = makeRoute('a', { noTravelMiles: 0, severeMiles: 100 })
    const b = makeRoute('b', { noTravelMiles: 1, severeMiles: 0 })
    const [first] = rankRoutes([b, a])
    expect(first.id).toBe('a')
    expect(first.isRecommended).toBe(true)
  })

  it('tier 2: equal no-travel — fewer severe miles wins', () => {
    const a = makeRoute('a', { noTravelMiles: 0, severeMiles: 5, highMiles: 100 })
    const b = makeRoute('b', { noTravelMiles: 0, severeMiles: 10, highMiles: 0 })
    const [first] = rankRoutes([b, a])
    expect(first.id).toBe('a')
  })

  it('tier 3: equal no-travel + severe — fewer high miles wins', () => {
    const a = makeRoute('a', { noTravelMiles: 0, severeMiles: 0, highMiles: 20, averageRiskScore: 2 })
    const b = makeRoute('b', { noTravelMiles: 0, severeMiles: 0, highMiles: 50, averageRiskScore: 0 })
    const [first] = rankRoutes([b, a])
    expect(first.id).toBe('a')
  })

  it('tier 4: equal mile counts — lower average risk score wins', () => {
    const a = makeRoute('a', { noTravelMiles: 0, severeMiles: 0, highMiles: 0, averageRiskScore: 0.4 })
    const b = makeRoute('b', { noTravelMiles: 0, severeMiles: 0, highMiles: 0, averageRiskScore: 0.8 })
    const [first] = rankRoutes([b, a])
    expect(first.id).toBe('a')
  })

  it('tier 5: identical risk profile — shorter duration wins', () => {
    const a = makeRoute('a', { noTravelMiles: 0, severeMiles: 0, highMiles: 0, averageRiskScore: 0.5, durationMinutes: 540 })
    const b = makeRoute('b', { noTravelMiles: 0, severeMiles: 0, highMiles: 0, averageRiskScore: 0.5, durationMinutes: 600 })
    const [first] = rankRoutes([b, a])
    expect(first.id).toBe('a')
  })

  it('assigns isRecommended=true only to rank-1 route', () => {
    const routes = rankRoutes([
      makeRoute('a', { severeMiles: 20 }),
      makeRoute('b', { severeMiles: 5 }),
      makeRoute('c', { severeMiles: 40 }),
    ])
    const recommended = routes.filter((r) => r.isRecommended)
    expect(recommended).toHaveLength(1)
    expect(recommended[0].id).toBe('b')
  })
})
