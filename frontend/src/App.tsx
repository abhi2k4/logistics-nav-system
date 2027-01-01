import { AlertTriangle, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import './App.css'
import { CheckpointDataTable } from './components/CheckpointDataTable'
import { CorridorMap3D } from './components/CorridorMap3D'
import { DispatchTopBar } from './components/DispatchTopBar'
import { ForecastTimelineBar } from './components/ForecastTimelineBar'
import { RiskRulesModal } from './components/RiskRulesModal'
import { RouteComparisonTable } from './components/RouteComparisonTable'
import { RouteComputeProgress } from './components/RouteComputeProgress'
import { useBackendHealthQuery, usePlanRoutesMutation } from './hooks/useRouteDispatch'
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

function App() {
  const [origin, setOrigin] = useState('Chicago, IL')
  const [destination, setDestination] = useState('Denver, CO')
  const [departureLocal, setDepartureLocal] = useState(getDefaultDepartureLocal)
  const [loadWeightLb, setLoadWeightLb] = useState(38_000)
  const [sampleIntervalMiles, setSampleIntervalMiles] =
    useState<SampleIntervalMiles>(25)

  const [plan, setPlan] = useState<PlanResponse | null>(null)
  const [selectedRouteId, setSelectedRouteId] = useState<string>('')
  const [activeCheckpointIndex, setActiveCheckpointIndex] = useState<number | null>(null)
  const [forecastHour, setForecastHour] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [speed, setSpeed] = useState<1 | 2 | 4>(1)
  const [showHeatmap, setShowHeatmap] = useState(true)
  const [showWindFx, setShowWindFx] = useState(true)
  const [rulesOpen, setRulesOpen] = useState(false)

  // TanStack Query backend health check (.kiro §3.1)
  const healthQuery = useBackendHealthQuery()
  const backendStatus: 'checking' | 'connected' | 'offline' =
    healthQuery.isPending
      ? 'checking'
      : healthQuery.data === 'connected'
        ? 'connected'
        : 'offline'

  // TanStack Query route mutation (.kiro §3.1)
  const routeMutation = usePlanRoutesMutation((result) => {
    setPlan(result)
    setSelectedRouteId(result.recommendedRouteId)
    setActiveCheckpointIndex(null)
    setForecastHour(0)
    setIsPlaying(false)
  })

  const runDispatch = useCallback(
    (overrides?: {
      origin?: string
      destination?: string
      loadWeightLb?: number
      sampleIntervalMiles?: SampleIntervalMiles
    }) => {
      const reqOrigin = overrides?.origin ?? origin
      const reqDest = overrides?.destination ?? destination
      const reqLoad = overrides?.loadWeightLb ?? loadWeightLb
      const reqInterval = overrides?.sampleIntervalMiles ?? sampleIntervalMiles
      const depIso = new Date(departureLocal).toISOString()

      routeMutation.mutate({
        origin: reqOrigin,
        destination: reqDest,
        departureIso: depIso,
        loadWeightLb: reqLoad,
        sampleIntervalMiles: reqInterval,
      })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [origin, destination, departureLocal, loadWeightLb, sampleIntervalMiles],
  )

  // Load initial Chicago → Denver corridor directly into the map workspace (NO marketing landing page)
  useEffect(() => {
    runDispatch()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Playback loop for 0–48h animated radar & moving truck
  useEffect(() => {
    if (!isPlaying) return
    const ms = speed === 4 ? 140 : speed === 2 ? 260 : 480
    const id = window.setInterval(() => {
      setForecastHour((h) => (h >= 48 ? 0 : h + 1))
    }, ms)
    return () => window.clearInterval(id)
  }, [isPlaying, speed])

  const handlePickPreset = (preset: CorridorPreset) => {
    setOrigin(preset.origin)
    setDestination(preset.destination)
    setLoadWeightLb(preset.defaultLoadLb)
    runDispatch({
      origin: preset.origin,
      destination: preset.destination,
      loadWeightLb: preset.defaultLoadLb,
    })
  }

  const handleSelectRoute = useCallback((id: string) => {
    setSelectedRouteId(id)
    setActiveCheckpointIndex(null)
  }, [])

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

  return (
    <div className="app-shell">
      <DispatchTopBar
        origin={origin}
        destination={destination}
        departureLocal={departureLocal}
        loadWeightLb={loadWeightLb}
        sampleIntervalMiles={sampleIntervalMiles}
        loading={routeMutation.isPending}
        backendStatus={backendStatus}
        onChangeOrigin={setOrigin}
        onChangeDestination={setDestination}
        onSwap={() => {
          setOrigin(destination)
          setDestination(origin)
        }}
        onChangeDeparture={setDepartureLocal}
        onChangeLoadWeight={setLoadWeightLb}
        onChangeInterval={setSampleIntervalMiles}
        onSubmit={() => runDispatch()}
        onPickPreset={handlePickPreset}
        onOpenRules={() => setRulesOpen(true)}
      />

      <div className="workspace-grid">
        {/* Left Functional Dispatch Panel (zero card soup, pure hairline rows) */}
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

          {!plan && !routeMutation.isPending && !routeMutation.isError && (
            <div style={{ padding: '20px 14px', fontSize: 12.5, color: 'var(--ink-secondary)' }}>
              Enter an origin, destination, and load weight above, then click <strong>Route</strong> to evaluate 3 interstate corridors.
            </div>
          )}

          {plan && selectedRoute && verdict && (
            <>
              {/* Plain-English Driver Verdict Banner + Compact Documentary Road Sightline */}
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

              {/* Section Header: Routes Comparison */}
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
                <span>{plan.loadWeightLb.toLocaleString()} LB</span>
              </div>

              <RouteComparisonTable
                routes={plan.routes}
                selectedRouteId={selectedRouteId}
                onSelectRoute={handleSelectRoute}
              />

              {/* Scrollable Driver Hazard Checkpoint Table */}
              <CheckpointDataTable
                route={selectedRoute}
                loadWeightLb={plan.loadWeightLb}
                activeCheckpointIndex={activeCheckpointIndex}
                onSelectCheckpoint={handleSelectCheckpointFromTable}
              />

              {plan.dataSource === 'preview' && (
                <div
                  className="font-data"
                  style={{
                    padding: '6px 14px',
                    fontSize: 10,
                    color: 'var(--ink-muted)',
                    background: '#f8fafc',
                    borderTop: '1px solid var(--border)',
                  }}
                >
                  PREVIEW DATA · API /routes/ returned stub (501)
                </div>
              )}
            </>
          )}
        </aside>

        {/* Primary 3D Map + Live Wind Particle Stage (70%+ of viewport) */}
        <main className="map-stage">
          {plan && (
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
              onSelectRoute={handleSelectRoute}
              onSelectCheckpoint={setActiveCheckpointIndex}
              onToggleHeatmap={() => setShowHeatmap((v) => !v)}
              onToggleWindFx={() => setShowWindFx((v) => !v)}
            />
          )}

          {/* Bottom Floating 0–48h Forecast & Live Cab Readout HUD */}
          {plan && selectedRoute && (
            <div
              style={{
                position: 'absolute',
                left: 14,
                right: 14,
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

      <RiskRulesModal
        open={rulesOpen}
        loadWeightLb={loadWeightLb}
        onClose={() => setRulesOpen(false)}
      />
    </div>
  )
}

export default App
