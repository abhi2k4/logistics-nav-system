import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom'
import './App.css'
import { CheckpointDataTable } from './components/CheckpointDataTable'
import { CorridorMap3D } from './components/CorridorMap3D'
import { DispatchTopBar } from './components/DispatchTopBar'
import { ForecastTimelineBar } from './components/ForecastTimelineBar'
import { PreviewCorridorMap } from './components/PreviewCorridorMap'
import { RiskRulesModal } from './components/RiskRulesModal'
import { RouteComparisonTable } from './components/RouteComparisonTable'
import { RouteComputeProgress } from './components/RouteComputeProgress'
import { TruckSetupScreen } from './components/TruckSetupScreen'
import { useBackendHealthQuery, usePlanRoutesMutation } from './hooks/useRouteDispatch'
import { useBackendWakeMonitor } from './hooks/useBackendWakeMonitor'
import { buildRouteVerdict } from './lib/driverAdvice'
import { getWeatherImage } from './lib/media'
import type {
  CorridorPreset,
  PlanResponse,
  SampleIntervalMiles,
} from './types/routing'

function getDefaultDepartureLocal(): string {
  const now = new Date()
  now.setMinutes(0, 0, 0)
  now.setHours(now.getHours() + 1)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:00`
}

function parseInterval(raw: string | null): SampleIntervalMiles {
  if (raw === '10') return 10
  if (raw === '50') return 50
  return 25
}

function App() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const [origin, setOrigin] = useState(() => searchParams.get('origin') || 'Reno, NV')
  const [destination, setDestination] = useState(() => searchParams.get('destination') || 'Los Angeles, CA')
  const [departureLocal, setDepartureLocal] = useState(
    () => searchParams.get('dep') || getDefaultDepartureLocal(),
  )
  const [loadWeightLb, setLoadWeightLb] = useState(() => {
    const parsed = Number(searchParams.get('load'))
    return Number.isFinite(parsed) && parsed >= 5000 && parsed <= 48000 ? parsed : 42_000
  })
  const [truckLengthFt, setTruckLengthFt] = useState(() => {
    const parsed = Number(searchParams.get('length'))
    return Number.isFinite(parsed) && parsed >= 28 && parsed <= 60 ? parsed : 53
  })
  const [sampleIntervalMiles, setSampleIntervalMiles] = useState<SampleIntervalMiles>(() =>
    parseInterval(searchParams.get('interval')),
  )

  const [plan, setPlan] = useState<PlanResponse | null>(null)
  const [selectedRouteId, setSelectedRouteId] = useState<string>('')
  const [activeCheckpointIndex, setActiveCheckpointIndex] = useState<number | null>(null)
  const [forecastHour, setForecastHour] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [speed, setSpeed] = useState<1 | 2 | 4>(1)
  const [showHeatmap, setShowHeatmap] = useState(true)
  const [showWindFx, setShowWindFx] = useState(true)
  const [rulesOpen, setRulesOpen] = useState(false)

  const healthQuery = useBackendHealthQuery()
  const backendStatus: 'checking' | 'connected' | 'offline' =
    healthQuery.isPending
      ? 'checking'
      : healthQuery.data === 'connected'
        ? 'connected'
        : 'offline'

  const wakeCountdown = useBackendWakeMonitor(backendStatus)

  const routeMutation = usePlanRoutesMutation((result) => {
    setPlan(result)
    setSelectedRouteId(result.recommendedRouteId)
    setActiveCheckpointIndex(null)
    setForecastHour(0)
    setIsPlaying(false)
  })

  const buildQueryString = useCallback(
    (p: {
      origin: string
      destination: string
      dep: string
      load: number
      length: number
      interval: SampleIntervalMiles
    }) => {
      const qs = new URLSearchParams({
        origin: p.origin,
        destination: p.destination,
        dep: p.dep,
        load: String(p.load),
        length: String(p.length),
        interval: String(p.interval),
      })
      return qs.toString()
    },
    [],
  )

  const runDispatch = useCallback(
    (overrides?: {
      origin?: string
      destination?: string
      dep?: string
      loadWeightLb?: number
      truckLengthFt?: number
      sampleIntervalMiles?: SampleIntervalMiles
    }) => {
      const reqOrigin = overrides?.origin ?? origin
      const reqDest = overrides?.destination ?? destination
      const reqDep = overrides?.dep ?? departureLocal
      const reqLoad = overrides?.loadWeightLb ?? loadWeightLb
      const reqLen = overrides?.truckLengthFt ?? truckLengthFt
      const reqInterval = overrides?.sampleIntervalMiles ?? sampleIntervalMiles
      const depIso = new Date(reqDep).toISOString()

      const qs = buildQueryString({
        origin: reqOrigin,
        destination: reqDest,
        dep: reqDep,
        load: reqLoad,
        length: reqLen,
        interval: reqInterval,
      })
      navigate(`/routes?${qs}`)
      setActiveCheckpointIndex(null)
      setIsPlaying(false)

      routeMutation.mutate({
        origin: reqOrigin,
        destination: reqDest,
        departureIso: depIso,
        loadWeightLb: reqLoad,
        truckLengthFt: reqLen,
        sampleIntervalMiles: reqInterval,
      })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [origin, destination, departureLocal, loadWeightLb, truckLengthFt, sampleIntervalMiles, navigate, buildQueryString],
  )

  // Hydrate /routes directly when user refreshes or opens a shared trip URL
  const didAutoHydrateRef = useRef(false)
  useEffect(() => {
    if (didAutoHydrateRef.current) return
    if (window.location.pathname === '/routes') {
      didAutoHydrateRef.current = true
      const reqOrigin = searchParams.get('origin') || origin
      const reqDest = searchParams.get('destination') || destination
      const reqDep = searchParams.get('dep') || departureLocal
      const reqLoad = Number(searchParams.get('load')) || loadWeightLb
      const reqLen = Number(searchParams.get('length')) || truckLengthFt
      const reqInterval = parseInterval(searchParams.get('interval'))
      routeMutation.mutate({
        origin: reqOrigin,
        destination: reqDest,
        departureIso: new Date(reqDep).toISOString(),
        loadWeightLb: reqLoad,
        truckLengthFt: reqLen,
        sampleIntervalMiles: reqInterval,
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Keep /routes query params synced when user tweaks load/length/interval in top bar
  const handleBackToSetup = useCallback(() => {
    setIsPlaying(false)
    navigate('/')
  }, [navigate])

  useEffect(() => {
    if (!isPlaying) return
    const ms = speed === 4 ? 140 : speed === 2 ? 260 : 480
    const id = window.setInterval(() => {
      setForecastHour((h) => (h >= 48 ? 0 : h + 1))
    }, ms)
    return () => window.clearInterval(id)
  }, [isPlaying, speed])

  const handleChangeLoadWeight = useCallback((val: number) => {
    setLoadWeightLb(val)
    setActiveCheckpointIndex(null)
  }, [])

  const handleChangeInterval = useCallback((val: SampleIntervalMiles) => {
    setSampleIntervalMiles(val)
    setActiveCheckpointIndex(null)
  }, [])

  const handleChangeDeparture = useCallback((val: string) => {
    setDepartureLocal(val)
    setActiveCheckpointIndex(null)
  }, [])

  const handlePickPreset = (preset: CorridorPreset) => {
    setOrigin(preset.origin)
    setDestination(preset.destination)
    setLoadWeightLb(preset.defaultLoadLb)
    setActiveCheckpointIndex(null)
    runDispatch({
      origin: preset.origin,
      destination: preset.destination,
      loadWeightLb: preset.defaultLoadLb,
    })
  }

  const handleSelectRoute = useCallback(
    (id: string) => {
      setSelectedRouteId(id)
      setActiveCheckpointIndex(null)
      const next = new URLSearchParams(searchParams)
      next.set('route', id)
      setSearchParams(next, { replace: true })
    },
    [searchParams, setSearchParams],
  )

  const handleSelectCheckpointFromTable = useCallback((index: number, etaHour: number) => {
    setActiveCheckpointIndex(index)
    setForecastHour(etaHour)
    setIsPlaying(false)
  }, [])

  const selectedRoute =
    plan?.routes.find((r) => r.id === selectedRouteId) ?? plan?.routes[0] ?? null
  const recommendedRoute = plan?.routes.find((r) => r.isRecommended) ?? selectedRoute
  const verdict =
    selectedRoute && recommendedRoute
      ? buildRouteVerdict(selectedRoute, recommendedRoute, plan?.loadWeightLb ?? loadWeightLb)
      : null
  const activeSlice = plan?.heatmapSlices[forecastHour] ?? plan?.heatmapSlices[0] ?? null
  const photo = selectedRoute
    ? getWeatherImage(selectedRoute.breakdown.dominantWeather)
    : getWeatherImage('clear')

  const setupElement = (
    <TruckSetupScreen
      origin={origin}
      destination={destination}
      departureLocal={departureLocal}
      loadWeightLb={loadWeightLb}
      truckLengthFt={truckLengthFt}
      sampleIntervalMiles={sampleIntervalMiles}
      loading={routeMutation.isPending}
      backendStatus={backendStatus}
      wakeCountdown={wakeCountdown}
      onChangeOrigin={setOrigin}
      onChangeDestination={setDestination}
      onSwap={() => {
        setOrigin(destination)
        setDestination(origin)
      }}
      onChangeDeparture={handleChangeDeparture}
      onChangeLoadWeight={handleChangeLoadWeight}
      onChangeTruckLength={setTruckLengthFt}
      onChangeInterval={handleChangeInterval}
      onSubmit={() => runDispatch()}
      onPickPreset={handlePickPreset}
      onOpenRules={() => setRulesOpen(true)}
    />
  )

  const dispatchElement = (
    <motion.div
      key="dispatch"
      initial={{ opacity: 0, scale: 0.99 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, y: 12 }}
      transition={{ type: 'spring', stiffness: 360, damping: 30 }}
      className="app-shell"
    >
      <DispatchTopBar
        origin={origin}
        destination={destination}
        departureLocal={departureLocal}
        loadWeightLb={loadWeightLb}
        truckLengthFt={truckLengthFt}
        sampleIntervalMiles={sampleIntervalMiles}
        loading={routeMutation.isPending}
        backendStatus={backendStatus}
        wakeCountdown={wakeCountdown}
        onBackToSetup={handleBackToSetup}
        onChangeOrigin={setOrigin}
        onChangeDestination={setDestination}
        onSwap={() => {
          setOrigin(destination)
          setDestination(origin)
        }}
        onChangeDeparture={handleChangeDeparture}
        onChangeLoadWeight={handleChangeLoadWeight}
        onChangeInterval={handleChangeInterval}
        onSubmit={() => runDispatch()}
        onPickPreset={handlePickPreset}
        onOpenRules={() => setRulesOpen(true)}
      />

      <div className="workspace-grid">
        <aside className="left-panel">
          {routeMutation.isPending && (
            <RouteComputeProgress intervalMiles={sampleIntervalMiles} />
          )}

          {routeMutation.isError && (
            <div
              style={{
                padding: '12px 14px',
                background: '#fef2f2',
                borderBottom: '1px solid #fecaca',
                color: '#991b1b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                fontSize: 12,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <AlertTriangle size={14} />
                {routeMutation.error instanceof Error
                  ? routeMutation.error.message
                  : 'Could not compute routes.'}
              </span>
              <button
                type="button"
                onClick={() => runDispatch()}
                style={{
                  border: '1px solid #fca5a5',
                  background: '#ffffff',
                  color: '#991b1b',
                  padding: '3px 8px',
                  borderRadius: 3,
                  fontSize: 11,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  cursor: 'pointer',
                }}
              >
                <RotateCcw size={11} />
                Retry
              </button>
            </div>
          )}

          {plan && selectedRoute && verdict && (
            <>
              <div
                style={{
                  background: verdict.bgColor,
                  borderBottom: `1px solid ${verdict.borderColor}`,
                  padding: '11px 14px',
                  display: 'grid',
                  gridTemplateColumns: '1fr 78px',
                  gap: 12,
                  alignItems: 'center',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                    <span
                      className="font-data"
                      style={{
                        fontSize: 10,
                        fontWeight: 600,
                        letterSpacing: '0.06em',
                        color: '#ffffff',
                        background: verdict.accentColor,
                        padding: '1px 6px',
                        borderRadius: 2,
                      }}
                    >
                      {verdict.code}
                    </span>
                    <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-primary)' }}>
                      {verdict.headline}
                    </span>
                  </div>
                  <p style={{ fontSize: 11.5, lineHeight: 1.4, color: 'var(--ink-secondary)' }}>
                    {verdict.detail}
                  </p>
                  <p style={{ fontSize: 10.5, lineHeight: 1.35, color: 'var(--ink-primary)', fontWeight: 500, marginTop: 4 }}>
                    {verdict.hazardWindow}
                  </p>
                  <p style={{ fontSize: 9.5, lineHeight: 1.3, color: 'var(--ink-muted)', marginTop: 3 }}>
                    {verdict.safetyNote}
                  </p>
                  {(selectedRoute.breakdown.highProfileAdvisoryCount ?? 0) > 0 && (
                    <p
                      className="font-data"
                      style={{
                        fontSize: 10,
                        fontWeight: 600,
                        color: '#1E40AF',
                        marginTop: 4,
                      }}
                    >
                      HIGH-PROFILE ADVISORY · {selectedRoute.breakdown.highProfileAdvisoryCount} checkpoint{selectedRoute.breakdown.highProfileAdvisoryCount === 1 ? '' : 's'} ({plan.truckLengthFt ?? truckLengthFt} ft rig in ≥25 mph wind — non-scoring)
                    </p>
                  )}
                </div>

                <img
                  src={photo.src}
                  alt={photo.alt}
                  style={{
                    width: 78,
                    height: 54,
                    objectFit: 'cover',
                    borderRadius: 3,
                    border: '1px solid rgba(15,23,42,0.12)',
                    display: 'block',
                  }}
                />
              </div>

              <div
                className="font-data"
                style={{
                  padding: '7px 14px',
                  fontSize: 10,
                  fontWeight: 600,
                  letterSpacing: '0.05em',
                  color: 'var(--ink-muted)',
                  background: '#f8fafc',
                  display: 'flex',
                  justifyContent: 'space-between',
                }}
              >
                <span>ROUTES ({plan.routes.length}) · CLICK TO COMPARE</span>
                <span>
                  {plan.loadWeightLb.toLocaleString()} LB · {plan.truckLengthFt ?? truckLengthFt} FT
                </span>
              </div>

              <RouteComparisonTable
                routes={plan.routes}
                selectedRouteId={selectedRouteId}
                onSelectRoute={handleSelectRoute}
              />

              <CheckpointDataTable
                route={selectedRoute}
                loadWeightLb={plan.loadWeightLb}
                activeCheckpointIndex={activeCheckpointIndex}
                onSelectCheckpoint={handleSelectCheckpointFromTable}
              />

              <div
                className="font-data"
                style={{
                  padding: '6px 14px',
                  fontSize: 10,
                  color: plan.dataSource === 'live' ? '#166534' : 'var(--ink-muted)',
                  background: plan.dataSource === 'live' ? '#f0fdf4' : '#f8fafc',
                  borderTop: '1px solid var(--border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <span>
                  {plan.dataSource === 'live'
                    ? 'LIVE · OSRM + Open-Meteo'
                    : 'PREVIEW DATA'}
                </span>
                {plan.fetchedAtIso && (
                  <span>
                    Updated {new Date(plan.fetchedAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                )}
              </div>
            </>
          )}
        </aside>

        <main className="map-stage">
          {/* Smooth loading crossfade: immediately swap stale map for the NEW target corridor preview! */}
          <AnimatePresence mode="wait">
            {routeMutation.isPending || !plan ? (
              <motion.div
                key={`loading-${origin}-${destination}`}
                initial={{ opacity: 0.25 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.28 }}
                style={{ position: 'absolute', inset: 0 }}
              >
                <PreviewCorridorMap originQuery={origin} destinationQuery={destination} />
                <div
                  className="loading-overlay-center"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    paddingLeft: 420,
                    background: 'rgba(244, 246, 248, 0.32)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pointerEvents: 'none',
                  }}
                >
                  <div
                    className="font-data"
                    style={{
                      padding: '8px 14px',
                      borderRadius: 4,
                      background: '#0F172A',
                      color: '#FFFFFF',
                      fontSize: 11.5,
                      fontWeight: 600,
                      boxShadow: 'var(--shadow-overlay)',
                    }}
                  >
                    Fetching 3 routes &amp; 48h forecast: {origin} → {destination}…
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={`live-${plan.origin.id}-${plan.destination.id}-${plan.sampleIntervalMiles}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.32 }}
                style={{ position: 'absolute', inset: 0 }}
              >
                <CorridorMap3D
                  origin={plan.origin}
                  destination={plan.destination}
                  routes={plan.routes}
                  selectedRouteId={selectedRouteId}
                  activeCheckpointIndex={activeCheckpointIndex}
                  heatmapSlice={activeSlice}
                  showHeatmap={showHeatmap}
                  showWindFx={showWindFx}
                  forecastHour={forecastHour}
                  loadWeightLb={plan.loadWeightLb}
                  isPlaying={isPlaying}
                  leftInsetPx={422}
                  onSelectRoute={handleSelectRoute}
                  onSelectCheckpoint={setActiveCheckpointIndex}
                  onToggleHeatmap={() => setShowHeatmap((v) => !v)}
                  onToggleWindFx={() => setShowWindFx((v) => !v)}
                />
              </motion.div>
            )}
          </AnimatePresence>

          {plan && selectedRoute && !routeMutation.isPending && (
            <div
              style={{
                position: 'absolute',
                left: 422,
                right: 16,
                bottom: 28,
                maxWidth: 740,
                margin: '0 auto',
                zIndex: 10,
              }}
            >
              <ForecastTimelineBar
                route={selectedRoute}
                slices={plan.heatmapSlices}
                forecastHour={forecastHour}
                isPlaying={isPlaying}
                speed={speed}
                onChangeHour={(h) => {
                  setIsPlaying(false)
                  setForecastHour(h)
                }}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onCycleSpeed={() => setSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))}
              />
            </div>
          )}
        </main>
      </div>
    </motion.div>
  )

  return (
    <>
      <AnimatePresence mode="wait">
        <Routes>
          <Route path="/" element={setupElement} />
          <Route path="/routes" element={dispatchElement} />
          <Route
            path="/rules"
            element={
              <>
                {setupElement}
                <RiskRulesModal
                  open
                  loadWeightLb={loadWeightLb}
                  onClose={() => navigate(-1)}
                />
              </>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AnimatePresence>

      <RiskRulesModal
        open={rulesOpen}
        loadWeightLb={loadWeightLb}
        onClose={() => setRulesOpen(false)}
      />
    </>
  )
}

export default App
