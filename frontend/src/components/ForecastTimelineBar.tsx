import { Box, Button, Chip, IconButton, Paper, Slider, Stack, Typography } from '@mui/material'
import { AlertTriangle, Pause, Play } from 'lucide-react'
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
  const isBeyondForecast = !activeSlice || activeSlice.points.length === 0

  const hourlyBars = useMemo(() => {
    return slices.map((s) => {
      if (s.points.length === 0) {
        return { hour: s.hourOffset, heightPct: 24, color: '#CBD5E1', missing: true }
      }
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
      return { hour: s.hourOffset, heightPct, color: RISK_COLORS[level].solid, missing: false }
    })
  }, [slices])

  const cpMeta = truckCp ? RISK_COLORS[truckCp.risk.level] : RISK_COLORS.low
  const etaMarkerPct = Math.min(100, (routeEtaHours / 48) * 100)

  return (
    <Paper
      variant="outlined"
      sx={{ p: '10px 14px', borderColor: '#CBD5E1', boxShadow: 'var(--shadow-overlay)', userSelect: 'none' }}
    >
      <Stack
        direction="row"
        sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 1 }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <IconButton
            size="small"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause forecast playback' : 'Play 48-hour forecast'}
            sx={{ width: 30, height: 30, bgcolor: '#0F172A', color: '#FFFFFF', borderRadius: 1, '&:hover': { bgcolor: '#1E293B' } }}
          >
            {isPlaying ? <Pause size={13} /> : <Play size={13} />}
          </IconButton>

          <Button
            size="small"
            variant="outlined"
            color="inherit"
            onClick={onCycleSpeed}
            sx={{ minWidth: 38, height: 30, fontFamily: 'var(--font-data)', fontSize: 11, borderColor: '#CBD5E1' }}
          >
            {speed}x
          </Button>

          <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 13.5, fontWeight: 600 }}>
            T+{String(forecastHour).padStart(2, '0')}h
          </Typography>
          {activeSlice && (
            <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 11, color: 'text.secondary' }}>
              {formatClockShort(activeSlice.timestampIso)}
            </Typography>
          )}
          <Chip
            size="small"
            label={isBeyondForecast ? 'UNAVAILABLE' : 'CACHED'}
            icon={isBeyondForecast ? <AlertTriangle size={10} /> : undefined}
            sx={{
              height: 18,
              fontFamily: 'var(--font-data)',
              fontSize: 9,
              bgcolor: isBeyondForecast ? '#FEF3C7' : '#F1F5F9',
              color: isBeyondForecast ? '#92400E' : '#475569',
              border: `1px solid ${isBeyondForecast ? '#FCD34D' : '#E2E8F0'}`,
              '& .MuiChip-icon': { color: '#92400E', ml: 0.4 },
            }}
          />
        </Stack>

        {isBeyondForecast ? (
          <Typography variant="caption" sx={{ color: '#92400E', fontWeight: 500 }}>
            Selected time exceeds available Open-Meteo forecast horizon
          </Typography>
        ) : (
          truckCp && (
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', fontSize: 11.5 }}>
              <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 11.5, fontWeight: 600 }}>
                MI {truckCp.mileMarker}
              </Typography>
              <Typography variant="caption" color="text.secondary" noWrap sx={{ maxWidth: 165 }}>
                {truckCp.locationLabel}
              </Typography>
              <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 11, color: 'text.secondary' }}>
                {Math.round(truckCp.weather.windMph)} mph
              </Typography>
              <Chip
                size="small"
                label={cpMeta.shortLabel}
                sx={{
                  height: 20,
                  fontFamily: 'var(--font-data)',
                  fontSize: 10,
                  bgcolor: cpMeta.tintBg,
                  color: cpMeta.text,
                  border: `1px solid ${cpMeta.border}`,
                }}
              />
            </Stack>
          )
        )}
      </Stack>

      <Box sx={{ position: 'relative' }}>
        <Box
          aria-hidden="true"
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(49, 1fr)',
            alignItems: 'end',
            gap: '2px',
            height: 16,
            position: 'relative',
          }}
        >
          {hourlyBars.map((bar) => (
            <Box
              key={bar.hour}
              onClick={() => onChangeHour(bar.hour)}
              sx={{
                height: `${bar.heightPct}%`,
                bgcolor: bar.color,
                opacity: bar.hour === forecastHour ? 1 : bar.hour < forecastHour ? 0.62 : 0.28,
                cursor: 'pointer',
              }}
            />
          ))}
          {routeEtaHours > 0 && routeEtaHours <= 48 && (
            <Box
              title={`Destination ETA ~T+${routeEtaHours.toFixed(1)}h`}
              sx={{ position: 'absolute', left: `${etaMarkerPct}%`, top: -2, bottom: -2, width: 2, bgcolor: '#0F172A', pointerEvents: 'none' }}
            />
          )}
        </Box>

        <Slider
          size="small"
          min={0}
          max={48}
          step={1}
          value={forecastHour}
          onChange={(_, v) => onChangeHour(v as number)}
          aria-label="0 to 48 hour forecast slider"
          sx={{ py: 1, display: 'block' }}
        />

        <Stack direction="row" sx={{ justifyContent: 'space-between', fontFamily: 'var(--font-data)', fontSize: 10, color: 'text.secondary' }}>
          <span>0h Dep</span>
          <span>12h</span>
          <span>24h</span>
          <span>36h</span>
          <span>48h cached</span>
        </Stack>
      </Box>
    </Paper>
  )
}
