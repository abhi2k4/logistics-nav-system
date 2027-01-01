import {
  Autocomplete,
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  Paper,
  Slider,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { motion } from 'framer-motion'
import { ArrowLeftRight, BookOpen, Navigation, Ruler, Scale } from 'lucide-react'
import { CORRIDOR_PRESETS, FREIGHT_HUBS } from '../data/corridors'
import { RISK_COLORS } from '../lib/riskColors'
import { getActiveLoadRuleSummary } from '../lib/riskEngine'
import { getPreviewDistanceMiles, getRigConfiguration } from '../lib/rigConfig'
import type { CorridorPreset, SampleIntervalMiles } from '../types/routing'
import { PreviewCorridorMap } from './PreviewCorridorMap'
import { TruckRig3D } from './TruckRig3D'

const TRAILER_PRESETS = [
  { ft: 28, label: '28 ft', wheels: '10w' },
  { ft: 40, label: '40 ft', wheels: '14w' },
  { ft: 48, label: '48 ft', wheels: '18w' },
  { ft: 53, label: '53 ft', wheels: '18w' },
  { ft: 60, label: '60 ft', wheels: '22w' },
]

const BOUNCE_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 22,
  mass: 0.85,
}

const HUB_LABELS = FREIGHT_HUBS.map((h) => h.label)

interface TruckSetupScreenProps {
  origin: string
  destination: string
  departureLocal: string
  loadWeightLb: number
  truckLengthFt: number
  sampleIntervalMiles: SampleIntervalMiles
  loading: boolean
  backendStatus: 'connected' | 'offline' | 'checking'
  onChangeOrigin: (v: string) => void
  onChangeDestination: (v: string) => void
  onSwap: () => void
  onChangeDeparture: (v: string) => void
  onChangeLoadWeight: (v: number) => void
  onChangeTruckLength: (v: number) => void
  onChangeInterval: (v: SampleIntervalMiles) => void
  onSubmit: () => void
  onPickPreset: (p: CorridorPreset) => void
  onOpenRules: () => void
}

export function TruckSetupScreen({
  origin,
  destination,
  departureLocal,
  loadWeightLb,
  truckLengthFt,
  sampleIntervalMiles,
  loading,
  backendStatus,
  onChangeOrigin,
  onChangeDestination,
  onSwap,
  onChangeDeparture,
  onChangeLoadWeight,
  onChangeTruckLength,
  onChangeInterval,
  onSubmit,
  onPickPreset,
  onOpenRules,
}: TruckSetupScreenProps) {
  const rule = getActiveLoadRuleSummary(loadWeightLb)
  const rigCfg = getRigConfiguration(truckLengthFt)
  const preview = getPreviewDistanceMiles(origin, destination)

  const rulePalette =
    rule.tier === 'max'
      ? RISK_COLORS.severe
      : rule.tier === 'heavy'
        ? RISK_COLORS.high
        : RISK_COLORS.low

  return (
    <Box
      sx={{
        position: 'relative',
        width: '100vw',
        height: '100svh',
        overflow: 'hidden',
        bgcolor: '#E5EBF1',
      }}
    >
      {/* 1. Full-Bleed Living 3D Map Background */}
      <PreviewCorridorMap originQuery={origin} destinationQuery={destination} />

      {/* 2. Minimal Floating Top Bar (No full solid wall — map breathes behind it!) */}
      <Box
        component="header"
        sx={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          px: { xs: 2, md: 3 },
          py: 1.75,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          zIndex: 20,
          pointerEvents: 'none',
        }}
      >
        <Stack
          direction="row"
          spacing={1.25}
          sx={{
            alignItems: 'center',
            pointerEvents: 'auto',
            bgcolor: 'rgba(255,255,255,0.9)',
            border: '1px solid #CBD5E1',
            borderRadius: 1,
            px: 1.5,
            py: 0.75,
            boxShadow: 'var(--shadow-overlay)',
          }}
        >
          <svg width="22" height="15" viewBox="0 0 24 18" aria-hidden="true">
            <circle cx="5" cy="5" r="3.4" fill="#EF4444" />
            <circle cx="11.5" cy="11.5" r="3.4" fill="#0F172A" />
            <circle cx="19" cy="11.5" r="3.4" fill="#2563EB" />
          </svg>
          <Typography variant="subtitle2" sx={{ fontWeight: 600, letterSpacing: '-0.02em' }}>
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

        <Stack
          direction="row"
          spacing={0.75}
          sx={{
            alignItems: 'center',
            pointerEvents: 'auto',
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
          }}
        >
          {CORRIDOR_PRESETS.slice(0, 3).map((p) => {
            const active = origin === p.origin && destination === p.destination
            return (
              <Chip
                key={p.id}
                label={`${p.origin.split(',')[0]} → ${p.destination.split(',')[0]}`}
                onClick={() => onPickPreset(p)}
                size="small"
                variant="filled"
                sx={{
                  height: 28,
                  fontFamily: 'var(--font-data)',
                  fontSize: 11,
                  bgcolor: active ? '#0F172A' : 'rgba(255,255,255,0.92)',
                  color: active ? '#FFFFFF' : '#0F172A',
                  border: `1px solid ${active ? '#0F172A' : '#CBD5E1'}`,
                  boxShadow: '0 2px 6px rgba(15,23,42,0.08)',
                  cursor: 'pointer',
                  '&:hover': { bgcolor: active ? '#1E293B' : '#FFFFFF' },
                }}
              />
            )
          })}

          <Button
            size="small"
            variant="contained"
            color="secondary"
            startIcon={<BookOpen size={13} />}
            onClick={onOpenRules}
            sx={{
              height: 28,
              px: 1.5,
              bgcolor: '#FFFFFF',
              color: '#0F172A',
              border: '1px solid #CBD5E1',
              boxShadow: '0 2px 6px rgba(15,23,42,0.08)',
              '&:hover': { bgcolor: '#F8FAFC' },
            }}
          >
            Risk Rules
          </Button>
        </Stack>
      </Box>

      {/* 3. Frameless Floating Hero Headline Directly Over Open Map Sky */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={BOUNCE_SPRING}
        style={{
          position: 'absolute',
          top: 72,
          left: 28,
          maxWidth: 470,
          zIndex: 12,
          pointerEvents: 'none',
        }}
      >
        <Typography
          variant="overline"
          sx={{
            fontFamily: 'var(--font-data)',
            fontWeight: 600,
            letterSpacing: '0.1em',
            color: '#1D4ED8',
            textShadow: '0 1px 0 rgba(255,255,255,0.95)',
          }}
        >
          Live Dispatch · {preview.origin.city} → {preview.destination.city} · ~{preview.estRoadMiles.toLocaleString()} mi
        </Typography>
        <Typography
          variant="h2"
          component="h1"
          sx={{
            fontSize: { xs: '1.85rem', md: '2.55rem' },
            lineHeight: 1.06,
            color: '#0F172A',
            textShadow: '0 1px 0 rgba(255,255,255,0.92), 0 0 18px rgba(255,255,255,0.88)',
            mt: 0.25,
          }}
        >
          Route every mile around the weather.
        </Typography>
        <Typography
          variant="body2"
          sx={{
            mt: 0.85,
            fontSize: 13.5,
            fontWeight: 500,
            color: '#334155',
            textShadow: '0 0 12px rgba(255,255,255,0.96)',
            maxWidth: 400,
          }}
        >
          ETA-synced wind, rain, and snow scoring for {loadWeightLb.toLocaleString()} lb · Stop limit {loadWeightLb > 30000 ? '45 mph' : '55 mph'}.
        </Typography>
      </motion.div>

      {/* 4. Frameless 3D Class 8 Truck Floating Directly on the Map (Bottom-Right, ZERO Card Box!) */}
      <motion.div
        className="floating-rig-stage"
        initial={{ opacity: 0, x: 24, y: 12 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={{ ...BOUNCE_SPRING, delay: 0.08 }}
        style={{
          position: 'absolute',
          right: 10,
          bottom: 26,
          width: 460,
          height: 270,
          zIndex: 18,
          pointerEvents: 'auto',
        }}
      >
        <TruckRig3D truckLengthFt={truckLengthFt} loadWeightLb={loadWeightLb} frameless compact />
      </motion.div>

      {/* 5. Sleek Floating Horizontal Bottom Command Dock (Single Glass Surface per .kiro §5.2) */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...BOUNCE_SPRING, delay: 0.05 }}
        style={{
          position: 'absolute',
          left: 24,
          right: 482,
          bottom: 28,
          zIndex: 25,
          maxWidth: 920,
        }}
        className="homepage-bottom-dock"
      >
        <Paper
          component="form"
          variant="outlined"
          onSubmit={(e: React.FormEvent) => {
            e.preventDefault()
            onSubmit()
          }}
          sx={{
            p: { xs: 1.75, md: 2 },
            bgcolor: 'rgba(255,255,255,0.93)',
            backdropFilter: 'blur(10px)',
            borderColor: '#CBD5E1',
            boxShadow: 'var(--shadow-overlay)',
          }}
        >
          {/* Row 1: Origin, Swap, Destination, Departure, CTA */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '1fr auto 1fr 196px auto' },
              gap: 1.25,
              alignItems: 'center',
            }}
          >
            <Autocomplete
              freeSolo
              size="small"
              options={HUB_LABELS}
              inputValue={origin}
              onInputChange={(_, val) => onChangeOrigin(val)}
              renderInput={(params) => (
                <TextField {...params} label="Origin" placeholder="Chicago, IL" fullWidth />
              )}
            />

            <IconButton
              onClick={onSwap}
              aria-label="Swap origin and destination"
              size="small"
              sx={{ border: '1px solid #CBD5E1', borderRadius: 1, width: 34, height: 38 }}
            >
              <ArrowLeftRight size={14} />
            </IconButton>

            <Autocomplete
              freeSolo
              size="small"
              options={HUB_LABELS}
              inputValue={destination}
              onInputChange={(_, val) => onChangeDestination(val)}
              renderInput={(params) => (
                <TextField {...params} label="Destination" placeholder="Denver, CO" fullWidth />
              )}
            />

            <TextField
              label="Departure"
              type="datetime-local"
              size="small"
              value={departureLocal}
              onChange={(e) => onChangeDeparture(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ '& input': { fontFamily: 'var(--font-data)', fontSize: 11.5 } }}
            />

            <Button
              type="submit"
              variant="contained"
              disabled={loading}
              startIcon={<Navigation size={14} />}
              sx={{ height: 40, px: 2.25, whiteSpace: 'nowrap' }}
            >
              {loading ? 'Routing…' : 'Analyze 3 Routes'}
            </Button>
          </Box>

          <Divider sx={{ my: 1.5 }} />

          {/* Row 2: Trailer Length (drives 3D truck!), Load Weight Slider, Sampling Interval */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'auto 1fr auto' },
              gap: { xs: 1.75, md: 2.5 },
              alignItems: 'center',
            }}
          >
            <Box>
              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', mb: 0.4 }}>
                <Ruler size={11} color="#475569" />
                <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 10, fontWeight: 600, color: 'text.secondary' }}>
                  TRAILER ({rigCfg.totalTires} TIRES)
                </Typography>
              </Stack>
              <ToggleButtonGroup
                exclusive
                size="small"
                value={TRAILER_PRESETS.some((p) => p.ft === truckLengthFt) ? truckLengthFt : null}
                onChange={(_, val) => {
                  if (typeof val === 'number') onChangeTruckLength(val)
                }}
              >
                {TRAILER_PRESETS.map((p) => (
                  <ToggleButton key={p.ft} value={p.ft} sx={{ px: 1.1, py: 0.4 }}>
                    <Box sx={{ textAlign: 'center', lineHeight: 1.1 }}>
                      <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 10.5, fontWeight: 600 }}>
                        {p.label}
                      </Typography>
                      <Typography sx={{ fontSize: 8.5, opacity: 0.72 }}>{p.wheels}</Typography>
                    </Box>
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            </Box>

            <Box sx={{ px: 0.5 }}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                  <Scale size={11} color="#475569" />
                  <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 10, fontWeight: 600, color: 'text.secondary' }}>
                    CARGO LOAD
                  </Typography>
                </Stack>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                  <Chip
                    size="small"
                    label={loadWeightLb > 40000 ? '>40k Severe' : loadWeightLb > 30000 ? '>30k Stop' : 'Standard'}
                    sx={{
                      height: 18,
                      fontSize: 9.5,
                      bgcolor: rulePalette.tintBg,
                      color: rulePalette.text,
                      border: `1px solid ${rulePalette.border}`,
                    }}
                  />
                  <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 12, fontWeight: 600 }}>
                    {loadWeightLb.toLocaleString()} lb
                  </Typography>
                </Stack>
              </Stack>
              <Slider
                size="small"
                value={loadWeightLb}
                min={5000}
                max={48000}
                step={500}
                onChange={(_, val) => onChangeLoadWeight(val as number)}
                aria-label="Cargo load weight in pounds"
                sx={{ py: 0.75, display: 'block' }}
              />
            </Box>

            <Box>
              <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 10, fontWeight: 600, color: 'text.secondary', mb: 0.4 }}>
                INTERVAL
              </Typography>
              <ToggleButtonGroup
                exclusive
                size="small"
                value={sampleIntervalMiles}
                onChange={(_, val) => {
                  if (val === 10 || val === 25 || val === 50) onChangeInterval(val)
                }}
              >
                {([10, 25, 50] as SampleIntervalMiles[]).map((val) => (
                  <ToggleButton key={val} value={val} sx={{ fontFamily: 'var(--font-data)', fontSize: 11, px: 1.25, py: 0.55 }}>
                    {val}m
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            </Box>
          </Box>
        </Paper>
      </motion.div>
    </Box>
  )
}
