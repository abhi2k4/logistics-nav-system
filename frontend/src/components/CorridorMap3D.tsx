import { Box, Compass, Layers, LocateFixed, PlayCircle, Wind } from 'lucide-react'
import * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useEffect, useRef, useState } from 'react'
import { describeCheckpointAction } from '../lib/driverAdvice'
import { RISK_COLORS, ROUTE_LINE_STYLES } from '../lib/riskColors'
import { formatEtaTime } from '../lib/riskEngine'
import type {
  Checkpoint,
  FreightHub,
  HeatmapPoint,
  HeatmapSlice,
  RouteOption,
} from '../types/routing'

maplibregl.setWorkerUrl(maplibreWorkerUrl)

const OPEN_FREE_MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty'

interface GeoJSONFeatureCollection {
  type: 'FeatureCollection'
  features: Array<{
    type: 'Feature'
    geometry:
      | { type: 'Point'; coordinates: [number, number] }
      | { type: 'LineString'; coordinates: [number, number][] }
    properties: Record<string, string | number>
  }>
}

interface CorridorMap3DProps {
  origin: FreightHub
  destination: FreightHub
  routes: RouteOption[]
  selectedRouteId: string
  activeCheckpointIndex: number | null
  heatmapSlice: HeatmapSlice | null
  showHeatmap: boolean
  showWindFx: boolean
  forecastHour: number
  loadWeightLb: number
  isPlaying: boolean
  onSelectRoute: (routeId: string) => void
  onSelectCheckpoint: (index: number | null) => void
  onToggleHeatmap: () => void
  onToggleWindFx: () => void
  leftInsetPx?: number
}

function buildHeatmapGeoJSON(slice: HeatmapSlice | null): GeoJSONFeatureCollection {
  if (!slice) return { type: 'FeatureCollection', features: [] }
  return {
    type: 'FeatureCollection',
    features: slice.points.map((pt) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [pt.lng, pt.lat] },
      properties: {
        intensity: RISK_COLORS[pt.riskLevel].intensity,
        riskLevel: pt.riskLevel,
        windMph: pt.windMph,
        rainInHr: pt.rainInHr,
        snowInHr: pt.snowInHr,
      },
    })),
  }
}

function buildRoutesGeoJSON(
  routes: RouteOption[],
  selectedRouteId: string,
): GeoJSONFeatureCollection {
  const ordered = [...routes].sort((a, b) => {
    const rank = (r: RouteOption) =>
      r.id === selectedRouteId ? 3 : r.isRecommended ? 2 : 1
    return rank(a) - rank(b)
  })
  return {
    type: 'FeatureCollection',
    features: ordered.map((r) => {
      const style = r.isRecommended
        ? ROUTE_LINE_STYLES.recommended
        : r.id === selectedRouteId
          ? ROUTE_LINE_STYLES.selectedAlt
          : ROUTE_LINE_STYLES.unselected
      return {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: r.geometry.map((p) => [p.lng, p.lat]),
        },
        properties: {
          routeId: r.id,
          color: style.color,
          width: style.weight,
          opacity: style.opacity,
          isSelected: r.id === selectedRouteId ? 1 : 0,
        },
      }
    }),
  }
}

function buildRiskSegmentsGeoJSON(route: RouteOption | undefined): GeoJSONFeatureCollection {
  if (!route || route.checkpoints.length < 2) {
    return { type: 'FeatureCollection', features: [] }
  }
  const features: GeoJSONFeatureCollection['features'] = []
  for (let i = 0; i < route.checkpoints.length - 1; i++) {
    const a = route.checkpoints[i]
    const b = route.checkpoints[i + 1]
    // Use the riskier endpoint so dangerous stretches stand out visually on the highway
    const segRisk = b.risk.score >= a.risk.score ? b.risk.level : a.risk.level
    features.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [
          [a.lng, a.lat],
          [b.lng, b.lat],
        ],
      },
      properties: {
        color: RISK_COLORS[segRisk].solid,
        riskLevel: segRisk,
      },
    })
  }
  return { type: 'FeatureCollection', features }
}

function buildCheckpointsGeoJSON(route: RouteOption | undefined): GeoJSONFeatureCollection {
  if (!route) return { type: 'FeatureCollection', features: [] }
  return {
    type: 'FeatureCollection',
    features: route.checkpoints.map((cp) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [cp.lng, cp.lat] },
      properties: {
        index: cp.index,
        mileMarker: cp.mileMarker,
        locationLabel: cp.locationLabel,
        etaIso: cp.etaIso,
        etaOffsetHours: cp.etaOffsetHours,
        windMph: cp.weather.windMph,
        rainInHr: cp.weather.rainInHr,
        snowInHr: cp.weather.snowInHr,
        riskLevel: cp.risk.level,
        color: RISK_COLORS[cp.risk.level].solid,
        score: cp.risk.score,
        escalationReason: cp.risk.escalationReason ?? '',
        highProfileAdvisory: cp.risk.highProfileAdvisory ?? '',
        lat: cp.lat,
        lng: cp.lng,
      },
    })),
  }
}

function haversineMiles(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 3958.8
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

/**
 * Finds the nearest checkpoint on OTHER routes within ~18 miles so drivers
 * immediately see WHY a shared highway patch reports a different wind speed (different ETA!).
 */
function findSharedCorridorComparisons(
  currentCp: Checkpoint,
  currentRouteId: string,
  allRoutes: RouteOption[],
): Array<{
  code: string
  windMph: number
  rainInHr: number
  snowInHr: number
  etaIso: string
  deltaHours: number
  riskShort: string
  color: string
}> {
  const matches: Array<{
    code: string
    windMph: number
    rainInHr: number
    snowInHr: number
    etaIso: string
    deltaHours: number
    riskShort: string
    color: string
  }> = []

  for (const r of allRoutes) {
    if (r.id === currentRouteId) continue
    let bestCp: Checkpoint | null = null
    let bestDist = 18
    for (const candidate of r.checkpoints) {
      const d = haversineMiles(currentCp.lat, currentCp.lng, candidate.lat, candidate.lng)
      if (d < bestDist) {
        bestDist = d
        bestCp = candidate
      }
    }
    if (bestCp) {
      const deltaHours = Number((bestCp.etaOffsetHours - currentCp.etaOffsetHours).toFixed(1))
      const rc = RISK_COLORS[bestCp.risk.level]
      matches.push({
        code: r.corridorCode,
        windMph: Math.round(bestCp.weather.windMph),
        rainInHr: bestCp.weather.rainInHr,
        snowInHr: bestCp.weather.snowInHr,
        etaIso: bestCp.etaIso,
        deltaHours,
        riskShort: rc.shortLabel,
        color: rc.text,
      })
    }
  }
  return matches
}

function interpolateTruckPos(route: RouteOption | undefined, hourOffset: number): {
  lat: number
  lng: number
  checkpoint: Checkpoint | null
} {
  if (!route || route.checkpoints.length === 0) {
    return { lat: 39.8, lng: -98.5, checkpoint: null }
  }
  const cps = route.checkpoints
  if (hourOffset <= 0) return { lat: cps[0].lat, lng: cps[0].lng, checkpoint: cps[0] }
  const last = cps[cps.length - 1]
  if (hourOffset >= last.etaOffsetHours) return { lat: last.lat, lng: last.lng, checkpoint: last }

  for (let i = 0; i < cps.length - 1; i++) {
    const a = cps[i]
    const b = cps[i + 1]
    if (hourOffset >= a.etaOffsetHours && hourOffset <= b.etaOffsetHours) {
      const t = (hourOffset - a.etaOffsetHours) / Math.max(0.001, b.etaOffsetHours - a.etaOffsetHours)
      return {
        lat: a.lat + (b.lat - a.lat) * t,
        lng: a.lng + (b.lng - a.lng) * t,
        checkpoint: t < 0.5 ? a : b,
      }
    }
  }
  return { lat: last.lat, lng: last.lng, checkpoint: last }
}

interface WeatherParticle {
  x: number
  y: number
  age: number
  maxAge: number
}

export function CorridorMap3D({
  origin,
  destination,
  routes,
  selectedRouteId,
  activeCheckpointIndex,
  heatmapSlice,
  showHeatmap,
  showWindFx,
  forecastHour,
  loadWeightLb,
  isPlaying,
  onSelectRoute,
  onSelectCheckpoint,
  onToggleHeatmap,
  onToggleWindFx,
  leftInsetPx = 12,
}: CorridorMap3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const mapLoadedRef = useRef(false)
  const truckMarkerRef = useRef<maplibregl.Marker | null>(null)
  const originMarkerRef = useRef<maplibregl.Marker | null>(null)
  const destMarkerRef = useRef<maplibregl.Marker | null>(null)
  const popupRef = useRef<maplibregl.Popup | null>(null)
  const lastBoundsKeyRef = useRef('')

  const sliceRef = useRef<HeatmapSlice | null>(heatmapSlice)
  const showWindFxRef = useRef(showWindFx)
  const routesRef = useRef<RouteOption[]>(routes)
  const activeRouteRef = useRef<RouteOption | undefined>(
    routes.find((r) => r.id === selectedRouteId) ?? routes[0],
  )
  const loadWeightRef = useRef(loadWeightLb)

  const [is3D, setIs3D] = useState(true)
  const [followTruck, setFollowTruck] = useState(false)
  const [isFlyover, setIsFlyover] = useState(false)

  useEffect(() => {
    sliceRef.current = heatmapSlice
  }, [heatmapSlice])

  useEffect(() => {
    showWindFxRef.current = showWindFx
  }, [showWindFx])

  useEffect(() => {
    routesRef.current = routes
    activeRouteRef.current = routes.find((r) => r.id === selectedRouteId) ?? routes[0]
  }, [routes, selectedRouteId])

  useEffect(() => {
    loadWeightRef.current = loadWeightLb
  }, [loadWeightLb])

  // Initialize MapLibre GL map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: OPEN_FREE_MAP_STYLE,
      center: [-96.5, 39.8],
      zoom: 4.5,
      pitch: 42,
      bearing: -8,
      attributionControl: { compact: true },
    })

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')

    let flowAnimId = 0
    let flowStep = 0
    const dashSeq: number[][] = [
      [0, 3, 2],
      [0.5, 3, 1.5],
      [1, 3, 1],
      [1.5, 3, 0.5],
      [2, 3, 0],
      [0, 0.5, 2, 2.5],
      [0, 1, 2, 2],
      [0, 1.5, 2, 1.5],
      [0, 2, 2, 1],
      [0, 2.5, 2, 0.5],
    ]

    map.on('load', () => {
      mapLoadedRef.current = true
      // Auto-fit active routes immediately on load so camera never lingers on default US center
      const curRoutes = routesRef.current
      if (curRoutes.length > 0) {
        const initBounds = new maplibregl.LngLatBounds()
        for (const r of curRoutes) for (const p of r.geometry) initBounds.extend([p.lng, p.lat])
        map.fitBounds(initBounds, {
          padding: { top: 68, right: 64, bottom: 152, left: Math.max(68, leftInsetPx + 36) },
          pitch: 42,
          bearing: -8,
          duration: 0,
        })
        lastBoundsKeyRef.current = `${origin.lat.toFixed(2)},${origin.lng.toFixed(2)}-${destination.lat.toFixed(2)},${destination.lng.toFixed(2)}`
      }

      // 1. Isolated WebGL heatmap layer
      map.addSource('corridor-heatmap', {
        type: 'geojson',
        data: buildHeatmapGeoJSON(sliceRef.current),
      })

      map.addLayer({
        id: 'corridor-heatmap-layer',
        type: 'heatmap',
        source: 'corridor-heatmap',
        paint: {
          'heatmap-weight': ['get', 'intensity'],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 3, 0.85, 8, 1.4],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 3, 30, 7, 56, 10, 80],
          'heatmap-opacity': 0.56,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0, 'rgba(34,197,94,0)',
            0.16, 'rgba(34,197,94,0.28)',
            0.38, 'rgba(234,179,8,0.52)',
            0.6, 'rgba(249,115,22,0.68)',
            0.8, 'rgba(239,68,68,0.8)',
            1, 'rgba(124,58,237,0.9)',
          ],
        },
      })

      // 2. Route polylines
      map.addSource('corridor-routes', {
        type: 'geojson',
        data: buildRoutesGeoJSON(routes, selectedRouteId),
      })

      map.addLayer({
        id: 'corridor-routes-casing',
        type: 'line',
        source: 'corridor-routes',
        filter: ['==', ['get', 'isSelected'], 1],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#FFFFFF',
          'line-width': ['+', ['get', 'width'], 4],
          'line-opacity': 0.94,
        },
      })

      map.addLayer({
        id: 'corridor-routes-line',
        type: 'line',
        source: 'corridor-routes',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['get', 'width'],
          'line-opacity': ['get', 'opacity'],
        },
      })

      // Risk-colored highway segment overlay along the active route
      map.addSource('corridor-active-segments', {
        type: 'geojson',
        data: buildRiskSegmentsGeoJSON(activeRouteRef.current),
      })

      map.addLayer({
        id: 'corridor-active-segments-line',
        type: 'line',
        source: 'corridor-active-segments',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 6,
          'line-opacity': 0.92,
        },
      })

      // Subtle animated directional pulse dashes over the selected corridor!
      map.addLayer({
        id: 'corridor-routes-flow',
        type: 'line',
        source: 'corridor-routes',
        filter: ['==', ['get', 'isSelected'], 1],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#FFFFFF',
          'line-width': 2.2,
          'line-opacity': 0.85,
          'line-dasharray': [0, 3, 2],
        },
      })

      let f = 0
      const animateFlow = () => {
        f += 1
        if (f % 5 === 0 && map.getLayer('corridor-routes-flow')) {
          flowStep = (flowStep + 1) % dashSeq.length
          map.setPaintProperty('corridor-routes-flow', 'line-dasharray', dashSeq[flowStep])
        }
        flowAnimId = requestAnimationFrame(animateFlow)
      }
      flowAnimId = requestAnimationFrame(animateFlow)

      // 3. Checkpoints layer
      map.addSource('corridor-checkpoints', {
        type: 'geojson',
        data: buildCheckpointsGeoJSON(activeRouteRef.current),
      })

      map.addLayer({
        id: 'corridor-checkpoints-circle',
        type: 'circle',
        source: 'corridor-checkpoints',
        paint: {
          'circle-radius': [
            'case',
            ['==', ['get', 'index'], -1], 9.5,
            ['>=', ['get', 'score'], 3], 6.5,
            4.5,
          ],
          'circle-color': ['get', 'color'],
          'circle-stroke-color': [
            'case',
            ['==', ['get', 'index'], -1], '#0F172A',
            '#FFFFFF',
          ],
          'circle-stroke-width': [
            'case',
            ['==', ['get', 'index'], -1], 3,
            1.8,
          ],
        },
      })

      map.on('click', 'corridor-routes-line', (e: maplibregl.MapLayerMouseEvent) => {
        const fid = e.features?.[0]?.properties?.routeId as string | undefined
        if (fid) onSelectRoute(fid)
      })
      map.on('mouseenter', 'corridor-routes-line', () => {
        map.getCanvas().style.cursor = 'pointer'
      })
      map.on('mouseleave', 'corridor-routes-line', () => {
        map.getCanvas().style.cursor = ''
      })

      // Checkpoint popup with EXPLICIT cross-route ETA time-shift comparison!
      map.on('click', 'corridor-checkpoints-circle', (e: maplibregl.MapLayerMouseEvent) => {
        const feat = e.features?.[0]
        if (!feat || !feat.properties) return
        const p = feat.properties
        const level = p.riskLevel as Checkpoint['risk']['level']
        const rc = RISK_COLORS[level]
        const idx = Number(p.index)
        onSelectCheckpoint(idx)

        const curRoute = activeRouteRef.current
        const cpObj = curRoute?.checkpoints.find((c) => c.index === idx)
        const advice = cpObj
          ? describeCheckpointAction(cpObj, loadWeightRef.current)
          : rc.description

        const shared =
          cpObj && curRoute
            ? findSharedCorridorComparisons(cpObj, curRoute.id, routesRef.current)
            : []

        const sharedHtml =
          shared.length > 0
            ? `<div style="margin-top:8px;padding:7px 8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:3px;">
                <div style="font-family:'JetBrains Mono',monospace;font-size:9px;font-weight:600;color:#64748b;letter-spacing:0.04em;margin-bottom:3px;">
                  SAME HIGHWAY ON OTHER ROUTES (ETA SHIFT)
                </div>
                ${shared
                  .map((s) => {
                    const sign = s.deltaHours > 0 ? `+${s.deltaHours}h later` : s.deltaHours < 0 ? `${Math.abs(s.deltaHours)}h earlier` : 'same time'
                    const precip =
                      s.snowInHr >= 0.2
                        ? ` · ${s.snowInHr.toFixed(1)}" snow`
                        : s.rainInHr >= 0.05
                          ? ` · ${s.rainInHr.toFixed(2)}" rain`
                          : ''
                    return `<div style="display:flex;justify-content:space-between;gap:8px;font-size:10.5px;line-height:1.45;font-family:'JetBrains Mono',monospace;">
                      <span style="color:#0f172a;"><strong>${s.code}</strong>: <span style="color:${s.color};font-weight:600;">${s.windMph} mph${precip}</span></span>
                      <span style="color:#64748b;white-space:nowrap;">${sign}</span>
                    </div>`
                  })
                  .join('')}
              </div>`
            : ''

        const lat = Number(p.lat).toFixed(4)
        const lng = Number(p.lng).toFixed(4)

        const advisoryHtml = p.highProfileAdvisory
          ? `<div style="margin-top:7px;padding:5px 8px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:3px;font-size:10.5px;line-height:1.35;color:#1e40af;">${p.highProfileAdvisory}</div>`
          : ''

        popupRef.current?.remove()
        popupRef.current = new maplibregl.Popup({
          offset: 12,
          closeButton: false,
          maxWidth: '310px',
        })
          .setLngLat([Number(p.lng), Number(p.lat)])
          .setHTML(
            `<div style="min-width:262px;padding:12px 14px;color:#0f172a;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:4px;">
                <span style="font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:600;">MI ${p.mileMarker} · T+${Number(p.etaOffsetHours).toFixed(1)}h</span>
                <span style="font-size:10px;font-weight:600;letter-spacing:0.04em;padding:2px 6px;border-radius:3px;background:${rc.tintBg};color:${rc.text};border:1px solid ${rc.border};">${rc.shortLabel}</span>
              </div>
              <div style="font-size:13px;font-weight:600;margin-bottom:1px;">${p.locationLabel}</div>
              <div style="font-family:'JetBrains Mono',monospace;font-size:10.5px;color:#64748b;margin-bottom:8px;">
                ETA ${formatEtaTime(String(p.etaIso))} · ${lat}, ${lng}
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;padding:7px 0;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;font-family:'JetBrains Mono',monospace;font-size:11px;">
                <div><span style="display:block;font-size:9px;color:#64748b;">WIND</span><strong>${Math.round(Number(p.windMph))} mph</strong></div>
                <div><span style="display:block;font-size:9px;color:#64748b;">RAIN</span><strong>${Number(p.rainInHr).toFixed(2)}"</strong></div>
                <div><span style="display:block;font-size:9px;color:#64748b;">SNOW</span><strong>${Number(p.snowInHr).toFixed(1)}"</strong></div>
              </div>
              <div style="margin-top:8px;font-size:11.5px;line-height:1.35;color:${rc.text};font-weight:500;">
                ${advice}
              </div>
              ${advisoryHtml}
              ${sharedHtml}
            </div>`,
          )
          .addTo(map)
      })
      map.on('mouseenter', 'corridor-checkpoints-circle', () => {
        map.getCanvas().style.cursor = 'pointer'
      })
      map.on('mouseleave', 'corridor-checkpoints-circle', () => {
        map.getCanvas().style.cursor = ''
      })
    })

    mapRef.current = map

    return () => {
      cancelAnimationFrame(flowAnimId)
      popupRef.current?.remove()
      truckMarkerRef.current?.remove()
      originMarkerRef.current?.remove()
      destMarkerRef.current?.remove()
      map.remove()
      mapRef.current = null
      mapLoadedRef.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Fit bounds when origin/destination or route geometry changes (wait until map is loaded!)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapLoadedRef.current || routes.length === 0) return
    const key = `${origin.lat.toFixed(2)},${origin.lng.toFixed(2)}-${destination.lat.toFixed(2)},${destination.lng.toFixed(2)}`
    if (lastBoundsKeyRef.current === key) return
    lastBoundsKeyRef.current = key

    const bounds = new maplibregl.LngLatBounds()
    for (const r of routes) for (const p of r.geometry) bounds.extend([p.lng, p.lat])
    map.fitBounds(bounds, {
      padding: { top: 68, right: 64, bottom: 152, left: Math.max(68, leftInsetPx + 36) },
      pitch: is3D ? 42 : 0,
      bearing: is3D ? -8 : 0,
      duration: 850,
    })
  }, [origin.lat, origin.lng, destination.lat, destination.lng, routes, is3D, leftInsetPx])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapLoadedRef.current) return
    const active = routes.find((r) => r.id === selectedRouteId) ?? routes[0]
    const rSrc = map.getSource('corridor-routes') as GeoJSONSource | undefined
    rSrc?.setData(buildRoutesGeoJSON(routes, selectedRouteId))

    const sSrc = map.getSource('corridor-active-segments') as GeoJSONSource | undefined
    sSrc?.setData(buildRiskSegmentsGeoJSON(active))

    const cSrc = map.getSource('corridor-checkpoints') as GeoJSONSource | undefined
    cSrc?.setData(buildCheckpointsGeoJSON(active))
  }, [routes, selectedRouteId])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapLoadedRef.current) return
    const hSrc = map.getSource('corridor-heatmap') as GeoJSONSource | undefined
    hSrc?.setData(buildHeatmapGeoJSON(heatmapSlice))
    if (map.getLayer('corridor-heatmap-layer')) {
      map.setLayoutProperty('corridor-heatmap-layer', 'visibility', showHeatmap ? 'visible' : 'none')
    }
  }, [heatmapSlice, showHeatmap])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const makePin = (code: string, city: string, bg: string) => {
      const el = document.createElement('div')
      el.style.cssText = 'display:flex;align-items:center;gap:5px;pointer-events:none;'
      el.innerHTML = `<div style="width:22px;height:22px;background:${bg};color:#fff;border:2px solid #fff;border-radius:4px;box-shadow:0 2px 8px rgba(15,23,42,0.28);display:flex;align-items:center;justify-content:center;font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:600;">${code}</div>
      <span style="background:#fff;color:#0f172a;border:1px solid #cbd5e1;padding:2px 7px;border-radius:3px;font-size:11px;font-weight:600;box-shadow:0 2px 6px rgba(15,23,42,0.12);white-space:nowrap;">${city}</span>`
      return el
    }

    originMarkerRef.current?.remove()
    originMarkerRef.current = new maplibregl.Marker({ element: makePin('A', origin.city, '#0f172a'), anchor: 'left' })
      .setLngLat([origin.lng, origin.lat])
      .addTo(map)

    destMarkerRef.current?.remove()
    destMarkerRef.current = new maplibregl.Marker({ element: makePin('B', destination.city, '#2563EB'), anchor: 'left' })
      .setLngLat([destination.lng, destination.lat])
      .addTo(map)
  }, [origin, destination])

  // Move animated truck marker with live wind chip attached
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const active = routes.find((r) => r.id === selectedRouteId) ?? routes[0]
    const pos = interpolateTruckPos(active, forecastHour)
    const wind = pos.checkpoint ? Math.round(pos.checkpoint.weather.windMph) : 0
    const riskColor = pos.checkpoint ? RISK_COLORS[pos.checkpoint.risk.level].solid : '#0f172a'

    const makeTruckEl = () => {
      const el = document.createElement('div')
      el.style.cssText = 'display:flex;flex-direction:column;align-items:center;pointer-events:none;'
      el.innerHTML = `<div style="margin-bottom:4px;padding:1px 6px;border-radius:3px;background:#0f172a;color:#fff;font-family:'JetBrains Mono',monospace;font-size:9.5px;font-weight:600;white-space:nowrap;box-shadow:0 2px 6px rgba(15,23,42,0.28);">${wind} mph</div>
      <div style="width:30px;height:30px;background:${riskColor};border:2.5px solid #fff;border-radius:50%;box-shadow:0 4px 12px rgba(15,23,42,0.36);display:flex;align-items:center;justify-content:center;">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="square"><path d="M1 3h15v13H1z"/><path d="M16 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2.2"/><circle cx="18.5" cy="18.5" r="2.2"/></svg>
      </div>`
      return el
    }

    if (!truckMarkerRef.current) {
      truckMarkerRef.current = new maplibregl.Marker({ element: makeTruckEl(), anchor: 'bottom' })
        .setLngLat([pos.lng, pos.lat])
        .addTo(map)
    } else {
      truckMarkerRef.current.remove()
      truckMarkerRef.current = new maplibregl.Marker({ element: makeTruckEl(), anchor: 'bottom' })
        .setLngLat([pos.lng, pos.lat])
        .addTo(map)
    }

    if (followTruck && isPlaying) {
      map.easeTo({ center: [pos.lng, pos.lat], duration: 380, essential: true })
    }
  }, [routes, selectedRouteId, forecastHour, followTruck, isPlaying])

  // Clear stale popup whenever routes, selected route, endpoints, or load changes
  useEffect(() => {
    popupRef.current?.remove()
    popupRef.current = null
  }, [origin.id, destination.id, selectedRouteId, routes, loadWeightLb])

  // Visually highlight active checkpoint & sync popup card when clicked from the table
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapLoadedRef.current) return

    const activeIdx = activeCheckpointIndex ?? -1
    if (map.getLayer('corridor-checkpoints-circle')) {
      map.setPaintProperty('corridor-checkpoints-circle', 'circle-radius', [
        'case',
        ['==', ['get', 'index'], activeIdx], 9.5,
        ['>=', ['get', 'score'], 3], 6.5,
        4.5,
      ])
      map.setPaintProperty('corridor-checkpoints-circle', 'circle-stroke-color', [
        'case',
        ['==', ['get', 'index'], activeIdx], '#0F172A',
        '#FFFFFF',
      ])
      map.setPaintProperty('corridor-checkpoints-circle', 'circle-stroke-width', [
        'case',
        ['==', ['get', 'index'], activeIdx], 3,
        1.8,
      ])
    }

    if (activeCheckpointIndex === null) {
      popupRef.current?.remove()
      popupRef.current = null
      return
    }

    const active = routes.find((r) => r.id === selectedRouteId) ?? routes[0]
    const cp = active?.checkpoints.find((c) => c.index === activeCheckpointIndex)
    if (!cp || !active) {
      popupRef.current?.remove()
      popupRef.current = null
      return
    }

    const rc = RISK_COLORS[cp.risk.level]
    const advice = describeCheckpointAction(cp, loadWeightRef.current)
    const shared = findSharedCorridorComparisons(cp, active.id, routesRef.current)
    const sharedHtml =
      shared.length > 0
        ? `<div style="margin-top:8px;padding:7px 8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:3px;">
            <div style="font-family:'JetBrains Mono',monospace;font-size:9px;font-weight:600;color:#64748b;letter-spacing:0.04em;margin-bottom:3px;">
              SAME HIGHWAY ON OTHER ROUTES (ETA SHIFT)
            </div>
            ${shared
              .map((s) => {
                const sign = s.deltaHours > 0 ? `+${s.deltaHours}h later` : s.deltaHours < 0 ? `${Math.abs(s.deltaHours)}h earlier` : 'same time'
                const precip =
                  s.snowInHr >= 0.2
                    ? ` · ${s.snowInHr.toFixed(1)}" snow`
                    : s.rainInHr >= 0.05
                      ? ` · ${s.rainInHr.toFixed(2)}" rain`
                      : ''
                return `<div style="display:flex;justify-content:space-between;gap:8px;font-size:10.5px;line-height:1.45;font-family:'JetBrains Mono',monospace;">
                  <span style="color:#0f172a;"><strong>${s.code}</strong>: <span style="color:${s.color};font-weight:600;">${s.windMph} mph${precip}</span></span>
                  <span style="color:#64748b;white-space:nowrap;">${sign}</span>
                </div>`
              })
              .join('')}
          </div>`
        : ''

    const advisoryHtml = cp.risk.highProfileAdvisory
      ? `<div style="margin-top:7px;padding:5px 8px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:3px;font-size:10.5px;line-height:1.35;color:#1e40af;">${cp.risk.highProfileAdvisory}</div>`
      : ''

    popupRef.current?.remove()
    popupRef.current = new maplibregl.Popup({
      offset: 12,
      closeButton: false,
      maxWidth: '310px',
    })
      .setLngLat([cp.lng, cp.lat])
      .setHTML(
        `<div style="min-width:262px;padding:12px 14px;color:#0f172a;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:4px;">
            <span style="font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:600;">MI ${cp.mileMarker} · T+${cp.etaOffsetHours.toFixed(1)}h</span>
            <span style="font-size:10px;font-weight:600;letter-spacing:0.04em;padding:2px 6px;border-radius:3px;background:${rc.tintBg};color:${rc.text};border:1px solid ${rc.border};">${rc.shortLabel}</span>
          </div>
          <div style="font-size:13px;font-weight:600;margin-bottom:1px;">${cp.locationLabel}</div>
          <div style="font-family:'JetBrains Mono',monospace;font-size:10.5px;color:#64748b;margin-bottom:8px;">
            ETA ${formatEtaTime(cp.etaIso)} · ${cp.lat.toFixed(4)}, ${cp.lng.toFixed(4)}
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;padding:7px 0;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;font-family:'JetBrains Mono',monospace;font-size:11px;">
            <div><span style="display:block;font-size:9px;color:#64748b;">WIND</span><strong>${Math.round(cp.weather.windMph)} mph</strong></div>
            <div><span style="display:block;font-size:9px;color:#64748b;">RAIN</span><strong>${cp.weather.rainInHr.toFixed(2)}"</strong></div>
            <div><span style="display:block;font-size:9px;color:#64748b;">SNOW</span><strong>${cp.weather.snowInHr.toFixed(1)}"</strong></div>
          </div>
          <div style="margin-top:8px;font-size:11.5px;line-height:1.35;color:${rc.text};font-weight:500;">
            ${advice}
          </div>
          ${advisoryHtml}
          ${sharedHtml}
        </div>`,
      )
      .addTo(map)

    map.easeTo({ center: [cp.lng, cp.lat], duration: 500 })
  }, [activeCheckpointIndex, routes, selectedRouteId])

  const handleRecenter = () => {
    const map = mapRef.current
    if (!map || routes.length === 0) return
    const bounds = new maplibregl.LngLatBounds()
    for (const r of routes) for (const p of r.geometry) bounds.extend([p.lng, p.lat])
    map.fitBounds(bounds, {
      padding: { top: 64, right: 64, bottom: 132, left: 64 },
      pitch: is3D ? 42 : 0,
      bearing: is3D ? -8 : 0,
      duration: 700,
    })
  }

  // Immersive 3D Corridor Flyover Tour along the active route!
  useEffect(() => {
    if (!isFlyover) return
    const map = mapRef.current
    const active = activeRouteRef.current
    if (!map || !active || active.geometry.length < 2) {
      setIsFlyover(false)
      return
    }
    const pts = active.geometry
    const stops = [0, Math.floor(pts.length * 0.3), Math.floor(pts.length * 0.65), pts.length - 1]
    let stepIdx = 0

    const flyNext = () => {
      if (stepIdx >= stops.length) {
        setIsFlyover(false)
        const bounds = new maplibregl.LngLatBounds()
        for (const r of routesRef.current) for (const p of r.geometry) bounds.extend([p.lng, p.lat])
        map.fitBounds(bounds, {
          padding: { top: 64, right: 64, bottom: 132, left: 64 },
          pitch: 42,
          bearing: -8,
          duration: 700,
        })
        return
      }
      const p = pts[stops[stepIdx]]
      const next = pts[Math.min(pts.length - 1, stops[stepIdx] + 4)]
      const bearing = (Math.atan2(next.lng - p.lng, next.lat - p.lat) * 180) / Math.PI
      map.flyTo({
        center: [p.lng, p.lat],
        zoom: 7.2,
        pitch: 58,
        bearing,
        duration: 2100,
        essential: true,
      })
      stepIdx += 1
    }

    flyNext()
    const timer = window.setInterval(flyNext, 2400)
    return () => window.clearInterval(timer)
  }, [isFlyover])

  const handleToggle3D = () => {
    const next = !is3D
    setIs3D(next)
    setIsFlyover(false)
    mapRef.current?.easeTo({ pitch: next ? 46 : 0, bearing: next ? -10 : 0, duration: 650 })
  }

  // Live Animated Wind Streamlines & Radar Rings Overlay
  useEffect(() => {
    const canvas = fxCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const particles: WeatherParticle[] = Array.from({ length: 165 }, () => ({
      x: Math.random() * 1200,
      y: Math.random() * 800,
      age: Math.random() * 70,
      maxAge: 50 + Math.random() * 55,
    }))

    let rafId = 0
    let pulsePhase = 0

    const findNearestCell = (x: number, y: number, map: MapLibreMap, pts: HeatmapPoint[]): HeatmapPoint | null => {
      let best: HeatmapPoint | null = null
      let bestDist = 120 * 120
      for (let i = 0; i < pts.length; i += 1) {
        const p = pts[i]
        const sp = map.project([p.lng, p.lat])
        const dx = sp.x - x
        const dy = sp.y - y
        const d2 = dx * dx + dy * dy
        if (d2 < bestDist) {
          bestDist = d2
          best = p
        }
      }
      return best
    }

    const tick = () => {
      const map = mapRef.current
      const rect = canvas.parentElement?.getBoundingClientRect()
      if (map && rect) {
        const w = Math.max(1, Math.round(rect.width))
        const h = Math.max(1, Math.round(rect.height))
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w
          canvas.height = h
        }
        ctx.clearRect(0, 0, w, h)

        const slice = sliceRef.current
        if (showWindFxRef.current && slice && slice.points.length > 0) {
          pulsePhase += 0.048

          for (const pt of slice.points) {
            if (pt.score < 2) continue
            const sp = map.project([pt.lng, pt.lat])
            if (sp.x < -60 || sp.x > w + 60 || sp.y < -60 || sp.y > h + 60) continue
            const ringR = 10 + ((pulsePhase * 12 + sp.x * 0.08) % 28)
            const ringAlpha = Math.max(0, 0.58 * (1 - (ringR - 10) / 28))
            ctx.strokeStyle =
              pt.riskLevel === 'no_travel'
                ? `rgba(124, 58, 237, ${ringAlpha})`
                : pt.riskLevel === 'severe'
                  ? `rgba(239, 68, 68, ${ringAlpha})`
                  : `rgba(249, 115, 22, ${ringAlpha * 0.75})`
            ctx.lineWidth = 1.6
            ctx.beginPath()
            ctx.arc(sp.x, sp.y, ringR, 0, Math.PI * 2)
            ctx.stroke()
          }

          ctx.lineCap = 'round'
          for (const p of particles) {
            p.age += 1
            if (p.age > p.maxAge || p.x < 0 || p.x > w || p.y < 0 || p.y > h) {
              p.x = Math.random() * w
              p.y = Math.random() * h
              p.age = 0
              continue
            }

            const cell = findNearestCell(p.x, p.y, map, slice.points)
            if (!cell) {
              p.x += 0.8
              continue
            }

            const lifeFade = Math.sin((p.age / p.maxAge) * Math.PI)
            const speed = 0.9 + (cell.windMph / 55) * 4.2
            const angle = cell.snowInHr > 0.25 ? 0.55 : cell.rainInHr > 0.12 ? 0.95 : -0.18
            const dx = Math.cos(angle) * speed
            const dy = Math.sin(angle) * speed

            const strokeColor =
              cell.snowInHr > 0.3
                ? `rgba(241, 245, 249, ${0.88 * lifeFade})`
                : cell.rainInHr > 0.15
                  ? `rgba(37, 99, 235, ${0.46 * lifeFade})`
                  : cell.riskLevel === 'no_travel'
                    ? `rgba(124, 58, 237, ${0.72 * lifeFade})`
                    : cell.riskLevel === 'severe'
                      ? `rgba(239, 68, 68, ${0.65 * lifeFade})`
                      : cell.riskLevel === 'high'
                        ? `rgba(249, 115, 22, ${0.56 * lifeFade})`
                        : `rgba(15, 23, 42, ${0.26 * lifeFade})`

            ctx.strokeStyle = strokeColor
            ctx.lineWidth = cell.windMph >= 30 ? 2 : 1.25
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(p.x - dx * 5.8, p.y - dy * 5.8)
            ctx.stroke()

            p.x += dx
            p.y += dy
          }
        }
      }
      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [])

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', background: '#e8edf2' }}>
      <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />
      <canvas ref={fxCanvasRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 5 }} />

      {/* Immersive Camera & Weather Layer Controls */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          left: leftInsetPx,
          zIndex: 10,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          flexWrap: 'wrap',
          maxWidth: `calc(100% - ${leftInsetPx + 58}px)`,
        }}
      >
        <button type="button" onClick={handleToggle3D} style={pillBtn(is3D, '#0f172a', '#ffffff')}>
          <Box size={13} />
          {is3D ? '3D Tilt' : '2D Flat'}
        </button>

        <button
          type="button"
          onClick={() => setIsFlyover((v) => !v)}
          style={pillBtn(isFlyover, '#2563EB', '#ffffff')}
        >
          <PlayCircle size={13} />
          {isFlyover ? 'Stop Flyover' : '3D Flyover'}
        </button>

        <button type="button" onClick={onToggleWindFx} style={pillBtn(showWindFx, '#eff6ff', '#1d4ed8', '#2563EB')}>
          <Wind size={13} />
          Live Wind Flow
        </button>

        <button type="button" onClick={onToggleHeatmap} style={pillBtn(showHeatmap, '#eff6ff', '#1d4ed8', '#2563EB')}>
          <Layers size={13} />
          Heatmap
        </button>

        <button
          type="button"
          onClick={() => setFollowTruck((v) => !v)}
          title="Follow truck during forecast playback"
          style={pillBtn(followTruck, '#eff6ff', '#1d4ed8', '#2563EB')}
        >
          <LocateFixed size={13} />
          Follow Cab
        </button>

        <button type="button" onClick={handleRecenter} title="Fit full corridor in view" style={pillBtn(false, '#ffffff', '#0f172a')}>
          <Compass size={13} />
        </button>

        {/* Compact Heatmap Legend + Active Alerts Pill */}
        {(() => {
          const activeRoute = routes.find((r) => r.id === selectedRouteId) ?? routes[0]
          const alertCount = activeRoute
            ? activeRoute.checkpoints.filter((c) => c.risk.score >= 2).length
            : 0
          return (
            <div
              style={{
                height: 30,
                padding: '0 10px',
                borderRadius: 4,
                border: '1px solid #cbd5e1',
                background: 'rgba(255,255,255,0.94)',
                boxShadow: 'var(--shadow-overlay)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 10,
                fontFamily: "'JetBrains Mono', monospace",
              }}
            >
              {(['low', 'moderate', 'high', 'severe', 'no_travel'] as const).map((lvl) => (
                <span key={lvl} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#334155' }}>
                  <span style={{ width: 7, height: 7, borderRadius: 2, background: RISK_COLORS[lvl].solid }} />
                  {RISK_COLORS[lvl].shortLabel}
                </span>
              ))}
              {alertCount > 0 && (
                <span
                  style={{
                    marginLeft: 2,
                    padding: '1px 5px',
                    borderRadius: 2,
                    background: '#FEF2F2',
                    color: '#991B1B',
                    border: '1px solid #FECACA',
                    fontWeight: 600,
                  }}
                >
                  {alertCount} ALERT{alertCount === 1 ? '' : 'S'}
                </span>
              )}
            </div>
          )
        })()}
      </div>
    </div>
  )
}

function pillBtn(active: boolean, bg: string, fg: string, border?: string): React.CSSProperties {
  return {
    height: 30,
    padding: '0 10px',
    borderRadius: 4,
    border: `1px solid ${active ? border ?? bg : '#cbd5e1'}`,
    background: active ? bg : '#ffffff',
    color: active ? fg : '#475569',
    boxShadow: 'var(--shadow-overlay)',
    fontSize: 11.5,
    fontWeight: 500,
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    cursor: 'pointer',
    fontFamily: "'DM Sans', system-ui, sans-serif",
  }
}
