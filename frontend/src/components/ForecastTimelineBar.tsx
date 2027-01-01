import { Pause, Play } from 'lucide-react'
import { useMemo } from 'react'
import { RISK_COLORS } from '../lib/riskColors'
import { formatClockShort } from '../lib/riskEngine'
import type { Checkpoint, HeatmapSlice, RouteOption } from '../types/routing'

interface ForecastTimelineBarProps {
  route: RouteOption
  slices: HeatmapSlice[]
  forecastHour: number
  isPlaying: boolean
  speed: 1 | 2 | 4
  onChangeHour: (hour: number) => void
  onTogglePlay: () => void
  onCycleSpeed: () => void
}

function getTruckCheckpoint(route: RouteOption, hour: number): Checkpoint | null {
  if (route.checkpoints.length === 0) return null
  let nearest = route.checkpoints[0]
  let minDiff = Math.abs(nearest.etaOffsetHours - hour)
  for (const cp of route.checkpoints) {
    const d = Math.abs(cp.etaOffsetHours - hour)
    if (d < minDiff) {
      minDiff = d
      nearest = cp
    }
  }
  return nearest
}

export function ForecastTimelineBar({
  route,
  slices,
  forecastHour,
  isPlaying,
  speed,
  onChangeHour,
  onTogglePlay,
  onCycleSpeed,
}: ForecastTimelineBarProps) {
  const activeSlice = slices[forecastHour] ?? slices[0]
  const truckCp = getTruckCheckpoint(route, forecastHour)
  const routeEtaHours = route.durationMinutes / 60

  const hourlyBars = useMemo(() => {
    return slices.map((s) => {
      let maxScore = 0
      for (const p of s.points) {
        if (p.score > maxScore) maxScore = p.score
      }
      const level =
        maxScore >= 4
          ? 'no_travel'
          : maxScore >= 3
            ? 'severe'
            : maxScore >= 2
              ? 'high'
              : maxScore >= 1
                ? 'moderate'
                : 'low'
      const heightPct = Math.max(22, Math.min(100, 20 + maxScore * 20))
      return { hour: s.hourOffset, heightPct, color: RISK_COLORS[level].solid }
    })
  }, [slices])

  const cpMeta = truckCp ? RISK_COLORS[truckCp.risk.level] : RISK_COLORS.low
  const etaMarkerPct = Math.min(100, (routeEtaHours / 48) * 100)

  return (
    <div
      style={{
        background: '#ffffff',
        border: '1px solid var(--border-strong)',
        borderRadius: 'var(--radius-md)',
        boxShadow: 'var(--shadow-overlay)',
        padding: '10px 14px',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        userSelect: 'none',
      }}
    >
      {/* Top: Playback Controls + Live Plain-English Driver Cab Readout */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause forecast playback' : 'Play 48-hour forecast'}
            style={{
              width: 30,
              height: 30,
              borderRadius: 'var(--radius-sm)',
              border: 'none',
              background: '#0f172a',
              color: '#ffffff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            {isPlaying ? <Pause size={13} /> : <Play size={13} style={{ marginLeft: 1 }} />}
          </button>

          <button
            type="button"
            onClick={onCycleSpeed}
            className="font-data"
            style={{
              height: 30,
              padding: '0 8px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border)',
              background: '#f8fafc',
              fontSize: 11,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {speed}x
          </button>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: 7 }}>
            <span className="font-data" style={{ fontSize: 13.5, fontWeight: 600 }}>
              T+{String(forecastHour).padStart(2, '0')}h
            </span>
            {activeSlice && (
              <span className="font-data" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                {formatClockShort(activeSlice.timestampIso)}
              </span>
            )}
          </div>
        </div>

        {/* Live Driver Position Readout */}
        {truckCp && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 11.5,
              color: 'var(--ink-secondary)',
            }}
          >
            <span className="font-data" style={{ fontWeight: 600, color: 'var(--ink-primary)' }}>
              MI {truckCp.mileMarker}
            </span>
            <span>{truckCp.locationLabel}</span>
            <span className="font-data">{Math.round(truckCp.weather.windMph)} mph wind</span>
            <span
              style={{
                padding: '1px 6px',
                borderRadius: 3,
                fontSize: 10,
                fontWeight: 600,
                background: cpMeta.tintBg,
                color: cpMeta.text,
                border: `1px solid ${cpMeta.border}`,
              }}
            >
              {cpMeta.shortLabel}
            </span>
          </div>
        )}
      </div>

      {/* 48h Hazard Track + Scrubber */}
      <div style={{ position: 'relative' }}>
        <div
          aria-hidden="true"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(49, 1fr)',
            alignItems: 'end',
            gap: 2,
            height: 16,
            marginBottom: 4,
            position: 'relative',
          }}
        >
          {hourlyBars.map((bar) => (
            <div
              key={bar.hour}
              onClick={() => onChangeHour(bar.hour)}
              style={{
                height: `${bar.heightPct}%`,
                background: bar.color,
                opacity: bar.hour === forecastHour ? 1 : bar.hour < forecastHour ? 0.62 : 0.28,
                cursor: 'pointer',
              }}
            />
          ))}
          {routeEtaHours > 0 && routeEtaHours <= 48 && (
            <div
              title={`Destination ETA ~T+${routeEtaHours.toFixed(1)}h`}
              style={{
                position: 'absolute',
                left: `${etaMarkerPct}%`,
                top: -2,
                bottom: -2,
                width: 2,
                background: '#0f172a',
                pointerEvents: 'none',
              }}
            />
          )}
        </div>

        <input
          type="range"
          min={0}
          max={48}
          step={1}
          value={forecastHour}
          onChange={(e) => onChangeHour(Number(e.target.value))}
          className="dispatch-slider"
          aria-label="0 to 48 hour forecast slider"
        />

        <div
          className="font-data"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 10,
            color: 'var(--ink-muted)',
            marginTop: 4,
          }}
        >
          <span>0h Dep</span>
          <span>12h</span>
          <span>24h</span>
          <span>36h</span>
          <span>48h</span>
        </div>
      </div>
    </div>
  )
}
