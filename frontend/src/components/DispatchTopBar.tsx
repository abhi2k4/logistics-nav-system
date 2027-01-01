import {
  AppBar,
  Autocomplete,
  Box,
  Button,
  Chip,
  IconButton,
  Slider,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Toolbar,
  Typography,
} from '@mui/material'
import { ArrowLeft, ArrowLeftRight, BookOpen, Navigation } from 'lucide-react'
import { CORRIDOR_PRESETS, FREIGHT_HUBS } from '../data/corridors'
import type { CorridorPreset, SampleIntervalMiles } from '../types/routing'

const HUB_LABELS = FREIGHT_HUBS.map((h) => h.label)

interface DispatchTopBarProps {
  origin: string
  destination: string
  departureLocal: string
  loadWeightLb: number
  truckLengthFt: number
  sampleIntervalMiles: SampleIntervalMiles
  loading: boolean
  backendStatus: 'connected' | 'offline' | 'checking'
  onBackToSetup: () => void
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
  truckLengthFt,
  sampleIntervalMiles,
  loading,
  backendStatus,
  onBackToSetup,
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
  return (
    <AppBar position="static" sx={{ zIndex: 20 }}>
      <Toolbar
        variant="dense"
        sx={{ minHeight: 42, px: 1.75, gap: 1, borderBottom: '1px solid #F1F5F9', flexWrap: 'wrap' }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexGrow: 1 }}>
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            startIcon={<ArrowLeft size={13} />}
            onClick={onBackToSetup}
            sx={{ height: 26, fontSize: 11.5, borderColor: '#CBD5E1', px: 1 }}
          >
            Home
          </Button>
          <svg width="20" height="14" viewBox="0 0 24 18" aria-hidden="true">
            <circle cx="5" cy="5" r="3.4" fill="#EF4444" />
            <circle cx="11.5" cy="11.5" r="3.4" fill="#0F172A" />
            <circle cx="19" cy="11.5" r="3.4" fill="#2563EB" />
          </svg>
          <Typography variant="subtitle2" sx={{ fontWeight: 600, letterSpacing: '-0.015em' }}>
            Weather-Aware Truck Routing
          </Typography>
          <Chip
            size="small"
            label={
              backendStatus === 'connected'
                ? 'API Connected'
                : backendStatus === 'checking'
                  ? 'Checking API…'
                  : 'Preview Mode'
            }
            sx={{
              height: 20,
              fontFamily: 'var(--font-data)',
              fontSize: 10,
              bgcolor: backendStatus === 'connected' ? '#F0FDF4' : '#F1F5F9',
              color: backendStatus === 'connected' ? '#166534' : '#475569',
              border: `1px solid ${backendStatus === 'connected' ? '#BBF7D0' : '#E2E8F0'}`,
            }}
          />
          {backendStatus !== 'connected' && (
            <Chip
              size="small"
              icon={
                <svg
                  width="11"
                  height="11"
                  viewBox="0 0 12 12"
                  fill="none"
                  aria-hidden="true"
                  style={{ flexShrink: 0 }}
                >
                  <circle cx="6" cy="6" r="5.25" stroke="#92400E" strokeWidth="1.25" />
                  <path d="M6 3.5v3" stroke="#92400E" strokeWidth="1.25" strokeLinecap="round" />
                  <circle cx="6" cy="8.5" r="0.65" fill="#92400E" />
                </svg>
              }
              label={
                backendStatus === 'checking'
                  ? 'Backend waking up — first request may take ~30s'
                  : 'Backend offline — showing scored preview data · first request may take ~30s to wake Render'
              }
              sx={{
                height: 20,
                fontFamily: 'var(--font-data)',
                fontSize: 10,
                bgcolor: '#FFFBEB',
                color: '#92400E',
                border: '1px solid #FDE68A',
                maxWidth: 420,
                '& .MuiChip-label': { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
                '& .MuiChip-icon': { ml: '6px', mr: '-2px' },
              }}
            />
          )}
        </Stack>

        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          {CORRIDOR_PRESETS.slice(0, 3).map((p) => {
            const active = origin === p.origin && destination === p.destination
            return (
              <Chip
                key={p.id}
                size="small"
                label={`${p.origin.split(',')[0]} → ${p.destination.split(',')[0]}`}
                onClick={() => onPickPreset(p)}
                color={active ? 'secondary' : 'default'}
                variant={active ? 'filled' : 'outlined'}
                sx={{ height: 24, fontFamily: 'var(--font-data)', fontSize: 10.5, cursor: 'pointer' }}
              />
            )
          })}
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            startIcon={<BookOpen size={12} />}
            onClick={onOpenRules}
            sx={{ height: 24, fontSize: 11, borderColor: '#CBD5E1', px: 1 }}
          >
            Risk Rules
          </Button>
        </Stack>
      </Toolbar>

      <Box
        component="form"
        onSubmit={(e: React.FormEvent) => {
          e.preventDefault()
          onSubmit()
        }}
        sx={{ px: 1.75, py: 1, display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}
      >
        <Autocomplete
          freeSolo
          size="small"
          options={HUB_LABELS}
          inputValue={origin}
          onInputChange={(_, val) => onChangeOrigin(val)}
          sx={{ flex: '1 1 160px', minWidth: 145 }}
          renderInput={(params) => (
            <TextField {...params} aria-label="Origin" placeholder="Origin city" size="small" />
          )}
        />

        <IconButton
          size="small"
          onClick={onSwap}
          aria-label="Swap origin and destination"
          sx={{ border: '1px solid #CBD5E1', borderRadius: 1, width: 32, height: 34 }}
        >
          <ArrowLeftRight size={13} />
        </IconButton>

        <Autocomplete
          freeSolo
          size="small"
          options={HUB_LABELS}
          inputValue={destination}
          onInputChange={(_, val) => onChangeDestination(val)}
          sx={{ flex: '1 1 160px', minWidth: 145 }}
          renderInput={(params) => (
            <TextField {...params} aria-label="Destination" placeholder="Destination city" size="small" />
          )}
        />

        <TextField
          type="datetime-local"
          size="small"
          aria-label="Departure date and time"
          value={departureLocal}
          onChange={(e) => onChangeDeparture(e.target.value)}
          sx={{ width: 196, '& input': { fontFamily: 'var(--font-data)', fontSize: 11.5 } }}
        />

        <Stack
          direction="row"
          spacing={1.25}
          sx={{
            alignItems: 'center',
            px: 1.25,
            height: 36,
            border: '1px solid #CBD5E1',
            borderRadius: 1,
            bgcolor: loadWeightLb > 40000 ? '#FEF2F2' : loadWeightLb > 30000 ? '#FFF7ED' : '#F8FAFC',
          }}
        >
          <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 10, color: 'text.secondary' }}>
            LOAD
          </Typography>
          <Slider
            size="small"
            min={5000}
            max={48000}
            step={500}
            value={loadWeightLb}
            onChange={(_, v) => onChangeLoadWeight(v as number)}
            aria-label="Load weight in pounds"
            sx={{ width: 88 }}
          />
          <Typography
            sx={{
              fontFamily: 'var(--font-data)',
              fontSize: 11,
              fontWeight: 600,
              whiteSpace: 'nowrap',
              color: loadWeightLb > 40000 ? '#991B1B' : loadWeightLb > 30000 ? '#9A3412' : '#0F172A',
            }}
          >
            {loadWeightLb.toLocaleString()} lb · {truckLengthFt} ft
          </Typography>
        </Stack>

        <ToggleButtonGroup
          exclusive
          size="small"
          value={sampleIntervalMiles}
          onChange={(_, val) => {
            if (val === 10 || val === 25 || val === 50) onChangeInterval(val)
          }}
          sx={{ height: 36 }}
        >
          {([10, 25, 50] as SampleIntervalMiles[]).map((val) => (
            <ToggleButton key={val} value={val} sx={{ fontFamily: 'var(--font-data)', fontSize: 11, px: 1.15 }}>
              {val}m
            </ToggleButton>
          ))}
        </ToggleButtonGroup>

        <Button
          type="submit"
          variant="contained"
          disabled={loading}
          startIcon={<Navigation size={13} />}
          sx={{ height: 36, px: 2 }}
        >
          {loading ? 'Routing…' : 'Route'}
        </Button>
      </Box>
    </AppBar>
  )
}
