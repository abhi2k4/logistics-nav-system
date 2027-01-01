import {
  AppBar,
  Autocomplete,
  Box,
  Button,
  Chip,
  Container,
  Divider,
  IconButton,
  Paper,
  Slider,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Toolbar,
  Typography,
} from '@mui/material'
import { motion } from 'framer-motion'
import { ArrowLeftRight, BookOpen, Navigation, Route, Ruler, Scale } from 'lucide-react'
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
  stiffness: 400,
  damping: 22,
  mass: 0.85,
}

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

const HUB_LABELS = FREIGHT_HUBS.map((h) => h.label)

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
    <Box sx={{ minHeight: '100svh', bgcolor: 'background.default', display: 'flex', flexDirection: 'column' }}>
      <AppBar position="sticky">
        <Toolbar variant="dense" sx={{ maxWidth: 1280, width: '100%', mx: 'auto', py: 0.75, gap: 1.5 }}>
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', flexGrow: 1 }}>
            <svg width="22" height="15" viewBox="0 0 24 18" aria-hidden="true">
              <circle cx="5" cy="5" r="3.4" fill="#EF4444" />
              <circle cx="11.5" cy="11.5" r="3.4" fill="#0F172A" />
              <circle cx="19" cy="11.5" r="3.4" fill="#2563EB" />
            </svg>
            <Typography variant="subtitle1" sx={{ fontWeight: 600, letterSpacing: '-0.02em' }}>
              Weather-Aware Truck Routing
            </Typography>
            <Chip
              size="small"
              label={
                backendStatus === 'connected'
                  ? 'API Connected'
                  : backendStatus === 'checking'
                    ? 'Checking API'
                    : 'Preview Mode'
              }
              sx={{
                fontFamily: 'var(--font-data)',
                fontSize: 10.5,
                height: 22,
                bgcolor: backendStatus === 'connected' ? '#F0FDF4' : '#F1F5F9',
                color: backendStatus === 'connected' ? '#166534' : '#475569',
                border: `1px solid ${backendStatus === 'connected' ? '#BBF7D0' : '#E2E8F0'}`,
              }}
            />
          </Stack>

          <Button
            size="small"
            variant="outlined"
            color="inherit"
            startIcon={<BookOpen size={14} />}
            onClick={onOpenRules}
            sx={{ borderColor: '#CBD5E1' }}
          >
            Risk Rules
          </Button>
        </Toolbar>
      </AppBar>

      <Container maxWidth="lg" sx={{ py: { xs: 3, md: 4.5 }, flex: 1 }}>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={BOUNCE_SPRING}
        >
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={2}
            sx={{
              justifyContent: 'space-between',
              alignItems: { xs: 'flex-start', md: 'flex-end' },
              mb: 3,
            }}
          >
            <Box sx={{ maxWidth: 680 }}>
              <Typography
                variant="overline"
                sx={{ fontFamily: 'var(--font-data)', color: 'primary.main', fontWeight: 600, letterSpacing: '0.08em' }}
              >
                Spotter Freight Weather Dispatch
              </Typography>
              <Typography
                variant="h3"
                component="h1"
                sx={{ fontSize: { xs: '1.75rem', md: '2.35rem' }, lineHeight: 1.12, mt: 0.5 }}
              >
                Know the weather risk on every mile before you roll.
              </Typography>
              <Typography variant="body1" color="text.secondary" sx={{ mt: 1, maxWidth: 590 }}>
                Compare three real highway corridors with ETA-synced forecasts, load-weight wind rules, and a 48-hour storm heatmap.
              </Typography>
            </Box>

            <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap' }}>
              {CORRIDOR_PRESETS.slice(0, 3).map((p) => {
                const active = origin === p.origin && destination === p.destination
                return (
                  <Chip
                    key={p.id}
                    label={`${p.origin.split(',')[0]} → ${p.destination.split(',')[0]}`}
                    onClick={() => onPickPreset(p)}
                    size="small"
                    variant={active ? 'filled' : 'outlined'}
                    color={active ? 'secondary' : 'default'}
                    sx={{ fontFamily: 'var(--font-data)', fontSize: 11, cursor: 'pointer' }}
                  />
                )
              })}
            </Stack>
          </Stack>
        </motion.div>

        <Paper
          component="form"
          variant="outlined"
          onSubmit={(e: React.FormEvent) => {
            e.preventDefault()
            onSubmit()
          }}
          sx={{ p: { xs: 2, md: 2.5 }, mb: 3, borderColor: '#CBD5E1' }}
        >
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '1fr auto 1fr 220px auto' },
              gap: 1.5,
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
              sx={{
                border: '1px solid #CBD5E1',
                borderRadius: 1,
                width: 38,
                height: 38,
                justifySelf: { xs: 'start', md: 'center' },
              }}
            >
              <ArrowLeftRight size={15} />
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
              label="Departure Date & Time"
              type="datetime-local"
              size="small"
              value={departureLocal}
              onChange={(e) => onChangeDeparture(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ '& input': { fontFamily: 'var(--font-data)', fontSize: 12.5 } }}
            />

            <Button
              type="submit"
              variant="contained"
              size="large"
              disabled={loading}
              startIcon={<Navigation size={15} />}
              sx={{ height: 40, px: 2.5, whiteSpace: 'nowrap' }}
            >
              {loading ? 'Routing…' : 'Analyze 3 Safe Routes'}
            </Button>
          </Box>

          <Divider sx={{ my: 2 }} />

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'auto 1fr auto' },
              gap: { xs: 2.5, md: 3.5 },
              alignItems: 'center',
            }}
          >
            <Box>
              <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', mb: 0.75 }}>
                <Ruler size={13} color="#475569" />
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Trailer Length ({rigCfg.totalTires} tires)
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
                  <ToggleButton key={p.ft} value={p.ft} sx={{ px: 1.35, py: 0.55 }}>
                    <Box sx={{ textAlign: 'center', lineHeight: 1.15 }}>
                      <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 11.5, fontWeight: 600 }}>
                        {p.label}
                      </Typography>
                      <Typography sx={{ fontSize: 9.5, opacity: 0.75 }}>
                        {p.wheels}
                      </Typography>
                    </Box>
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            </Box>

            <Box sx={{ px: { md: 1 } }}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 0.25 }}>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                  <Scale size={13} color="#475569" />
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Cargo Load Weight
                  </Typography>
                </Stack>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Chip
                    size="small"
                    label={rule.label}
                    sx={{
                      height: 20,
                      fontSize: 10.5,
                      bgcolor: rulePalette.tintBg,
                      color: rulePalette.text,
                      border: `1px solid ${rulePalette.border}`,
                    }}
                  />
                  <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 13, fontWeight: 600 }}>
                    {loadWeightLb.toLocaleString()} lb
                  </Typography>
                </Stack>
              </Stack>
              <Slider
                value={loadWeightLb}
                min={5000}
                max={48000}
                step={500}
                onChange={(_, val) => onChangeLoadWeight(val as number)}
                aria-label="Cargo load weight in pounds"
                marks={[
                  { value: 5000, label: '5k' },
                  { value: 30000, label: '30k rule' },
                  { value: 40000, label: '40k rule' },
                  { value: 48000, label: '48k lb' },
                ]}
                sx={{
                  mt: 0.5,
                  mb: 1,
                  '& .MuiSlider-markLabel': {
                    fontFamily: 'var(--font-data)',
                    fontSize: 10,
                    color: '#64748B',
                    top: 22,
                  },
                }}
              />
            </Box>

            <Box>
              <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', mb: 0.75 }}>
                <Route size={13} color="#475569" />
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Sample Every
                </Typography>
              </Stack>
              <ToggleButtonGroup
                exclusive
                size="small"
                value={sampleIntervalMiles}
                onChange={(_, val) => {
                  if (val === 10 || val === 25 || val === 50) onChangeInterval(val)
                }}
              >
                {([10, 25, 50] as SampleIntervalMiles[]).map((val) => (
                  <ToggleButton
                    key={val}
                    value={val}
                    sx={{ fontFamily: 'var(--font-data)', fontSize: 11.5, px: 1.75, py: 0.75 }}
                  >
                    {val} mi
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            </Box>
          </Box>
        </Paper>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: '1.35fr 1fr' },
            gap: 2.5,
            mb: 3,
          }}
        >
          <Paper variant="outlined" sx={{ overflow: 'hidden', display: 'flex', flexDirection: 'column', borderColor: '#CBD5E1' }}>
            <Box sx={{ position: 'relative', height: 320, bgcolor: '#E5EBF1' }}>
              <PreviewCorridorMap originQuery={origin} destinationQuery={destination} />
            </Box>
            <Stack
              direction="row"
              sx={{
                justifyContent: 'space-between',
                alignItems: 'center',
                px: 2,
                py: 1.25,
                bgcolor: '#FFFFFF',
                borderTop: '1px solid #E2E8F0',
                flexWrap: 'wrap',
                gap: 1,
              }}
            >
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                  Corridor Preview: {preview.origin.city} → {preview.destination.city}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Animated great-circle preview · Exact 3 highway routes generated on submit
                </Typography>
              </Box>
              <Stack direction="row" spacing={2} sx={{ fontFamily: 'var(--font-data)' }}>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: 9.5 }}>
                    EST ROAD
                  </Typography>
                  <Typography variant="caption" sx={{ fontWeight: 600 }}>
                    ~{preview.estRoadMiles.toLocaleString()} mi
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: 9.5 }}>
                    STOP WIND
                  </Typography>
                  <Typography variant="caption" sx={{ fontWeight: 600, color: rulePalette.text }}>
                    {loadWeightLb > 30000 ? '45 mph' : '55 mph'}
                  </Typography>
                </Box>
              </Stack>
            </Stack>
          </Paper>

          <Paper variant="outlined" sx={{ overflow: 'hidden', display: 'flex', flexDirection: 'column', borderColor: '#CBD5E1' }}>
            <Box sx={{ position: 'relative', height: 320, bgcolor: '#EEF2F6' }}>
              <TruckRig3D truckLengthFt={truckLengthFt} loadWeightLb={loadWeightLb} compact />
            </Box>
            <Stack
              direction="row"
              sx={{
                justifyContent: 'space-between',
                alignItems: 'center',
                px: 2,
                py: 1.25,
                bgcolor: '#FFFFFF',
                borderTop: '1px solid #E2E8F0',
                flexWrap: 'wrap',
                gap: 1,
              }}
            >
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                  {rigCfg.label} · {rigCfg.axleCode}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Drag to orbit · ~{Math.round(truckLengthFt * 8.5)} sq ft side wind profile
                </Typography>
              </Box>
              <Chip
                size="small"
                label={`${loadWeightLb.toLocaleString()} lb`}
                sx={{
                  fontFamily: 'var(--font-data)',
                  fontSize: 11,
                  bgcolor: rulePalette.tintBg,
                  color: rulePalette.text,
                  border: `1px solid ${rulePalette.border}`,
                }}
              />
            </Stack>
          </Paper>
        </Box>

        <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
          <Stack
            direction="row"
            sx={{
              justifyContent: 'space-between',
              alignItems: 'center',
              px: 2,
              py: 1.25,
              bgcolor: '#F8FAFC',
              borderBottom: '1px solid #E2E8F0',
            }}
          >
            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
              Active Weather Risk &amp; Load Rules (Spotter Specification)
            </Typography>
            <Typography variant="caption" sx={{ fontFamily: 'var(--font-data)', color: 'text.secondary' }}>
              Ranked: No Travel → Severe → High → Avg Risk → Time
            </Typography>
          </Stack>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: '#FFFFFF' }}>
                  <TableCell sx={{ fontWeight: 600 }}>Condition</TableCell>
                  <TableCell sx={{ color: RISK_COLORS.low.text, fontWeight: 600 }}>Low</TableCell>
                  <TableCell sx={{ color: RISK_COLORS.moderate.text, fontWeight: 600 }}>Moderate</TableCell>
                  <TableCell sx={{ color: RISK_COLORS.high.text, fontWeight: 600 }}>High</TableCell>
                  <TableCell sx={{ color: RISK_COLORS.severe.text, fontWeight: 600 }}>Severe</TableCell>
                  <TableCell sx={{ color: RISK_COLORS.no_travel.text, fontWeight: 600 }}>No Travel</TableCell>
                </TableRow>
              </TableHead>
              <TableBody sx={{ '& td': { fontFamily: 'var(--font-data)', fontSize: 12 } }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600 }}>Wind (mph)</TableCell>
                  <TableCell>&lt;25</TableCell>
                  <TableCell>25–34</TableCell>
                  <TableCell sx={{ bgcolor: loadWeightLb > 40000 ? RISK_COLORS.severe.tintBg : undefined }}>
                    35–44{loadWeightLb > 40000 ? ' → Sev*' : ''}
                  </TableCell>
                  <TableCell sx={{ bgcolor: loadWeightLb > 30000 ? RISK_COLORS.no_travel.tintBg : undefined }}>
                    45–54{loadWeightLb > 30000 ? ' → Stop*' : ''}
                  </TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>≥55</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600 }}>Rain (in/hr)</TableCell>
                  <TableCell>&lt;0.10</TableCell>
                  <TableCell>0.10–0.25</TableCell>
                  <TableCell>0.25–0.50</TableCell>
                  <TableCell>0.50–1.00</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>&gt;1.00</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600 }}>Snow (in/hr)</TableCell>
                  <TableCell>&lt;0.5</TableCell>
                  <TableCell>0.5–1.0</TableCell>
                  <TableCell>1.0–2.0</TableCell>
                  <TableCell>2.0–3.0</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>&gt;3.0</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      </Container>
    </Box>
  )
}
