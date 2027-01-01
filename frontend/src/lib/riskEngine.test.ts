import { describe, expect, it } from 'vitest'
import {
  classifyRain,
  classifySnow,
  classifyWind,
  evaluateWeatherRisk,
} from './riskEngine'

describe('Spotter PDF risk thresholds', () => {
  it('classifies wind thresholds accurately', () => {
    expect(classifyWind(24.9)).toBe('low')
    expect(classifyWind(25)).toBe('moderate')
    expect(classifyWind(34.9)).toBe('moderate')
    expect(classifyWind(35)).toBe('high')
    expect(classifyWind(44.9)).toBe('high')
    expect(classifyWind(45)).toBe('severe')
    expect(classifyWind(54.9)).toBe('severe')
    expect(classifyWind(55)).toBe('no_travel')
  })

  it('classifies rain thresholds accurately', () => {
    expect(classifyRain(0.09)).toBe('low')
    expect(classifyRain(0.1)).toBe('moderate')
    expect(classifyRain(0.25)).toBe('high')
    expect(classifyRain(0.5)).toBe('severe')
    expect(classifyRain(1.01)).toBe('no_travel')
  })

  it('classifies snow thresholds accurately', () => {
    expect(classifySnow(0.49)).toBe('low')
    expect(classifySnow(0.5)).toBe('moderate')
    expect(classifySnow(1.0)).toBe('high')
    expect(classifySnow(2.0)).toBe('severe')
    expect(classifySnow(3.01)).toBe('no_travel')
  })

  it('applies load weight wind escalations accurately', () => {
    // 55 mph -> No Travel for ANY load
    expect(
      evaluateWeatherRisk({ windMph: 55, rainInHr: 0, snowInHr: 0, temperatureF: 50 }, 10_000).level,
    ).toBe('no_travel')

    // 48 mph + 25k lb -> Severe (not escalated)
    const light = evaluateWeatherRisk({ windMph: 48, rainInHr: 0, snowInHr: 0, temperatureF: 50 }, 25_000)
    expect(light.level).toBe('severe')
    expect(light.loadEscalated).toBe(false)

    // 48 mph + 35k lb (>30,000 lb) -> No Travel (escalated)
    const mid = evaluateWeatherRisk({ windMph: 48, rainInHr: 0, snowInHr: 0, temperatureF: 50 }, 35_000)
    expect(mid.level).toBe('no_travel')
    expect(mid.loadEscalated).toBe(true)

    // 40 mph + 42k lb (>40,000 lb) -> Severe (escalated)
    const heavy = evaluateWeatherRisk({ windMph: 40, rainInHr: 0, snowInHr: 0, temperatureF: 50 }, 42_000)
    expect(heavy.level).toBe('severe')
    expect(heavy.loadEscalated).toBe(true)
  })
})
