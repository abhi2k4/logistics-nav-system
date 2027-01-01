import { ArrowLeftRight, BookOpen, Navigation } from 'lucide-react'
import { useState } from 'react'
import { CORRIDOR_PRESETS, FREIGHT_HUBS } from '../data/corridors'
import type { CorridorPreset, SampleIntervalMiles } from '../types/routing'

interface DispatchTopBarProps {
  origin: string
  destination: string
  departureLocal: string
  loadWeightLb: number
  sampleIntervalMiles: SampleIntervalMiles
  loading: boolean
  backendStatus: 'connected' | 'offline' | 'checking'
  onChangeOrigin: (v: string) => void
  onChangeDestination: (v: string) => void
  onSwap: () => void
  onChangeDeparture: (v: string) => void
  onChangeLoadWeight: (v: number) => void
  onChangeInterval: (v: SampleIntervalMiles) => void
  onSubmit: () => void
  onPickPreset: (p: CorridorPreset) => void
  onOpenRules: () => void
}

export function DispatchTopBar({
  origin,
  destination,
  departureLocal,
  loadWeightLb,
  sampleIntervalMiles,
  loading,
  backendStatus,
  onChangeOrigin,
  onChangeDestination,
  onSwap,
  onChangeDeparture,
  onChangeLoadWeight,
  onChangeInterval,
  onSubmit,
  onPickPreset,
  onOpenRules,
}: DispatchTopBarProps) {
  const [openList, setOpenList] = useState<'origin' | 'dest' | null>(null)

  const filterHubs = (q: string) => {
    const query = q.trim().toLowerCase()
    if (!query) return FREIGHT_HUBS.slice(0, 6)
    return FREIGHT_HUBS.filter((h) => h.label.toLowerCase().includes(query)).slice(0, 6)
  }

  return (
    <header
      style={{
        background: '#ffffff',
        borderBottom: '1px solid var(--border)',
        padding: '8px 14px',
        display: 'flex',
        flexDirection: 'column',
        gap: 7,
        zIndex: 20,
      }}
    >
      {/* Row 1: Brand + Live API Status + Quick Corridor Switchers + Rules */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <svg width="20" height="14" viewBox="0 0 24 18" aria-hidden="true">
            <circle cx="5" cy="5" r="3.4" fill="#EF4444" />
            <circle cx="11.5" cy="11.5" r="3.4" fill="#0f172a" />
            <circle cx="19" cy="11.5" r="3.4" fill="#2563EB" />
          </svg>
          <span style={{ fontSize: 14, fontWeight: 600, letterSpacing: '-0.02em' }}>
            Weather-Aware Truck Routing
          </span>
          <span
            className="font-data"
            style={{
              fontSize: 10,
              fontWeight: 500,
              padding: '2px 6px',
              borderRadius: 2,
              background: backendStatus === 'connected' ? '#f0fdf4' : '#f1f5f9',
              color: backendStatus === 'connected' ? '#166534' : '#475569',
              border: `1px solid ${backendStatus === 'connected' ? '#bbf7d0' : '#e2e8f0'}`,
            }}
          >
            {backendStatus === 'connected'
              ? 'API Connected'
              : backendStatus === 'checking'
                ? 'Checking API'
                : 'Preview Mode'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span className="font-data" style={{ fontSize: 10, color: 'var(--ink-muted)', marginRight: 2 }}>
            CORRIDORS:
          </span>
          {CORRIDOR_PRESETS.slice(0, 3).map((p) => {
            const active = origin === p.origin && destination === p.destination
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onPickPreset(p)}
                className="font-data"
                style={{
                  height: 24,
                  padding: '0 8px',
                  borderRadius: 3,
                  border: active ? '1px solid #0f172a' : '1px solid var(--border)',
                  background: active ? '#0f172a' : '#f8fafc',
                  color: active ? '#ffffff' : 'var(--ink-secondary)',
                  fontSize: 10.5,
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                {p.origin.split(',')[0]} → {p.destination.split(',')[0]}
              </button>
            )
          })}

          <button
            type="button"
            onClick={onOpenRules}
            style={{
              height: 24,
              padding: '0 8px',
              borderRadius: 3,
              border: '1px solid var(--border-strong)',
              background: '#ffffff',
              color: 'var(--ink-primary)',
              fontSize: 11,
              fontWeight: 500,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              cursor: 'pointer',
              marginLeft: 4,
            }}
          >
            <BookOpen size={12} />
            Risk Rules
          </button>
        </div>
      </div>

      {/* Row 2: Compact Dispatch Input Strip */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSubmit()
        }}
        className="dispatch-form-row"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        {/* Origin */}
        <div style={{ position: 'relative', flex: '1 1 155px', minWidth: 140 }}>
          <input
            aria-label="Origin"
            type="text"
            value={origin}
            onFocus={() => setOpenList('origin')}
            onBlur={() => window.setTimeout(() => setOpenList(null), 150)}
            onChange={(e) => onChangeOrigin(e.target.value)}
            placeholder="Origin city"
            style={{
              width: '100%',
              height: 32,
              padding: '0 9px',
              border: '1px solid var(--border-strong)',
              borderRadius: 'var(--radius-sm)',
              background: '#f8fafc',
              fontSize: 12.5,
              fontWeight: 500,
            }}
          />
          {openList === 'origin' && (
            <div style={dropdownStyle}>
              {filterHubs(origin).map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault()
                    onChangeOrigin(h.label)
                    setOpenList(null)
                  }}
                  style={dropdownItemStyle}
                >
                  {h.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onSwap}
          aria-label="Swap origin and destination"
          style={{
            width: 28,
            height: 32,
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-sm)',
            background: '#ffffff',
            color: 'var(--ink-secondary)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <ArrowLeftRight size={13} />
        </button>

        {/* Destination */}
        <div style={{ position: 'relative', flex: '1 1 155px', minWidth: 140 }}>
          <input
            aria-label="Destination"
            type="text"
            value={destination}
            onFocus={() => setOpenList('dest')}
            onBlur={() => window.setTimeout(() => setOpenList(null), 150)}
            onChange={(e) => onChangeDestination(e.target.value)}
            placeholder="Destination city"
            style={{
              width: '100%',
              height: 32,
              padding: '0 9px',
              border: '1px solid var(--border-strong)',
              borderRadius: 'var(--radius-sm)',
              background: '#f8fafc',
              fontSize: 12.5,
              fontWeight: 500,
            }}
          />
          {openList === 'dest' && (
            <div style={dropdownStyle}>
              {filterHubs(destination).map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault()
                    onChangeDestination(h.label)
                    setOpenList(null)
                  }}
                  style={dropdownItemStyle}
                >
                  {h.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Departure */}
        <input
          aria-label="Departure date and time"
          type="datetime-local"
          value={departureLocal}
          onChange={(e) => onChangeDeparture(e.target.value)}
          className="font-data"
          style={{
            height: 32,
            padding: '0 8px',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-sm)',
            background: '#f8fafc',
            fontSize: 11.5,
          }}
        />

        {/* Load Weight Control */}
        <div
          style={{
            height: 32,
            padding: '0 10px',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-sm)',
            background: loadWeightLb > 40000 ? '#fef2f2' : loadWeightLb > 30000 ? '#fff7ed' : '#f8fafc',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <span className="font-data" style={{ fontSize: 10, color: 'var(--ink-muted)' }}>
            LOAD
          </span>
          <input
            aria-label="Load weight in pounds"
            type="range"
            min={5000}
            max={48000}
            step={500}
            value={loadWeightLb}
            onChange={(e) => onChangeLoadWeight(Number(e.target.value))}
            className="dispatch-slider"
            style={{ width: 84 }}
          />
          <span
            className="font-data"
            style={{
              fontSize: 11.5,
              fontWeight: 600,
              minWidth: 58,
              textAlign: 'right',
              color: loadWeightLb > 40000 ? '#991b1b' : loadWeightLb > 30000 ? '#9a3412' : '#0f172a',
            }}
          >
            {loadWeightLb.toLocaleString()} lb
          </span>
        </div>

        {/* 10 / 25 / 50 mi interval */}
        <div
          style={{
            display: 'inline-flex',
            height: 32,
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-sm)',
            overflow: 'hidden',
            background: '#f8fafc',
          }}
          role="radiogroup"
          aria-label="Sampling interval"
        >
          {([10, 25, 50] as SampleIntervalMiles[]).map((val) => {
            const active = sampleIntervalMiles === val
            return (
              <button
                key={val}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChangeInterval(val)}
                className="font-data"
                style={{
                  padding: '0 9px',
                  border: 'none',
                  borderRight: val !== 50 ? '1px solid var(--border)' : 'none',
                  background: active ? '#0f172a' : 'transparent',
                  color: active ? '#ffffff' : 'var(--ink-secondary)',
                  fontSize: 11,
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                {val}m
              </button>
            )
          })}
        </div>

        <button
          type="submit"
          disabled={loading}
          style={{
            height: 32,
            padding: '0 14px',
            border: 'none',
            borderRadius: 'var(--radius-sm)',
            background: '#2563EB',
            color: '#ffffff',
            fontSize: 12.5,
            fontWeight: 500,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            cursor: loading ? 'wait' : 'pointer',
          }}
        >
          <Navigation size={13} />
          {loading ? 'Routing…' : 'Route'}
        </button>
      </form>
    </header>
  )
}

const dropdownStyle: React.CSSProperties = {
  position: 'absolute',
  left: 0,
  right: 0,
  top: '100%',
  marginTop: 3,
  background: '#ffffff',
  border: '1px solid #cbd5e1',
  borderRadius: 4,
  boxShadow: '0 8px 20px rgba(15,23,42,0.12)',
  zIndex: 50,
  overflow: 'hidden',
}

const dropdownItemStyle: React.CSSProperties = {
  width: '100%',
  textAlign: 'left',
  padding: '7px 10px',
  border: 'none',
  borderBottom: '1px solid #f1f5f9',
  background: '#ffffff',
  fontSize: 12,
  cursor: 'pointer',
}
