import { Box, Compass, Layers, LocateFixed, Wind } from 'lucide-react'
import * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useEffect, useRef, useState } from 'react'

// Explicit worker URL so Vite resolves MapLibre GL's WebGL worker cleanly in dev & prod
maplibregl.setWorkerUrl(maplibreWorkerUrl)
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

const OPEN_FREE_MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty'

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
}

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
        lat: cp.lat,
        lng: cp.lng,
      },
    })),
  }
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

  // Keep latest slice & flags accessible to animation loop without restarting it
  const sliceRef = useRef<HeatmapSlice | null>(heatmapSlice)
  const showWindFxRef = useRef(showWindFx)
  const activeRouteRef = useRef<RouteOption | undefined>(
    routes.find((r) => r.id === selectedRouteId) ?? routes[0],
  )
  const loadWeightRef = useRef(loadWeightLb)

  const [is3D, setIs3D] = useState(true)
  const [followTruck, setFollowTruck] = useState(false)

  useEffect(() => {
    sliceRef.current = heatmapSlice
  }, [heatmapSlice])

  useEffect(() => {
    showWindFxRef.current = showWindFx
  }, [showWindFx])

  useEffect(() => {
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

    map.on('load', () => {
      mapLoadedRef.current = true

      // 1. Heatmap source & layer (isolated — slider ONLY mutates this source)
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
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 3, 28, 7, 52, 10, 74],
          'heatmap-opacity': 0.58,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0, 'rgba(34,197,94,0)',
            0.18, 'rgba(34,197,94,0.28)',
            0.4, 'rgba(234,179,8,0.52)',
            0.62, 'rgba(249,115,22,0.68)',
            0.82, 'rgba(239,68,68,0.78)',
            1, 'rgba(124,58,237,0.88)',
          ],
        },
      })

      // 2. Route polylines source & layers (casing + colored lines)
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

      // 3. Checkpoint dots source & layer
      map.addSource('corridor-checkpoints', {
        type: 'geojson',
        data: buildCheckpointsGeoJSON(activeRouteRef.current),
      })

      map.addLayer({
        id: 'corridor-checkpoints-circle',
        type: 'circle',
        source: 'corridor-checkpoints',
        paint: {
          'circle-radius': ['case', ['>=', ['get', 'score'], 3], 6.5, 4.5],
          'circle-color': ['get', 'color'],
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 1.8,
        },
      })

      // Route click selection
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

      // Checkpoint click popup — actionable plain-English driver sheet (.kiro §4.7)
      map.on('click', 'corridor-checkpoints-circle', (e: maplibregl.MapLayerMouseEvent) => {
        const feat = e.features?.[0]
        if (!feat || !feat.properties) return
        const p = feat.properties
        const level = p.riskLevel as Checkpoint['risk']['level']
        const rc = RISK_COLORS[level]
        const idx = Number(p.index)
        onSelectCheckpoint(idx)

        const cpObj = activeRouteRef.current?.checkpoints.find((c) => c.index === idx)
        const advice = cpObj
          ? describeCheckpointAction(cpObj, loadWeightRef.current)
          : rc.description

        const lat = Number(p.lat).toFixed(4)
        const lng = Number(p.lng).toFixed(4)

        popupRef.current?.remove()
        popupRef.current = new maplibregl.Popup({ offset: 12, closeButton: false })
          .setLngLat([Number(p.lng), Number(p.lat)])
          .setHTML(
            `<div style="min-width:248px;padding:12px 14px;color:#0f172a;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:4px;">
                <span style="font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:600;">MI ${p.mileMarker}</span>
                <span style="font-size:10px;font-weight:600;letter-spacing:0.04em;padding:2px 6px;border-radius:3px;background:${rc.tintBg};color:${rc.text};border:1px solid ${rc.border};">${rc.shortLabel}</span>
              </div>
              <div style="font-size:13px;font-weight:600;margin-bottom:1px;">${p.locationLabel}</div>
              <div style="font-family:'JetBrains Mono',monospace;font-size:10.5px;color:#64748b;margin-bottom:8px;">
                ${formatEtaTime(String(p.etaIso))} · ${lat}, ${lng}
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;padding:7px 0;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;font-family:'JetBrains Mono',monospace;font-size:11px;">
                <div><span style="display:block;font-size:9px;color:#64748b;">WIND</span><strong>${Math.round(Number(p.windMph))} mph</strong></div>
                <div><span style="display:block;font-size:9px;color:#64748b;">RAIN</span><strong>${Number(p.rainInHr).toFixed(2)}"</strong></div>
                <div><span style="display:block;font-size:9px;color:#64748b;">SNOW</span><strong>${Number(p.snowInHr).toFixed(1)}"</strong></div>
              </div>
              <div style="margin-top:8px;font-size:11.5px;line-height:1.35;color:${rc.text};font-weight:500;">
                ${advice}
              </div>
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

  // Fit bounds when origin/destination changes (.kiro §4.6)
  useEffect(() => {
    const map = mapRef.current
    if (!map || routes.length === 0) return
    const key = `${origin.id}-${destination.id}`
    if (lastBoundsKeyRef.current === key) return
    lastBoundsKeyRef.current = key

    const bounds = new maplibregl.LngLatBounds()
    for (const r of routes) {
      for (const p of r.geometry) bounds.extend([p.lng, p.lat])
    }
    map.fitBounds(bounds, {
      padding: { top: 64, right: 64, bottom: 132, left: 64 },
      pitch: is3D ? 42 : 0,
      bearing: is3D ? -8 : 0,
      duration: 900,
    })
  }, [origin.id, destination.id, routes, is3D])

  // Update route polylines ONLY when routes or selectedRouteId changes (NOT on slider change!)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapLoadedRef.current) return
    const rSrc = map.getSource('corridor-routes') as GeoJSONSource | undefined
    rSrc?.setData(buildRoutesGeoJSON(routes, selectedRouteId))

    const cSrc = map.getSource('corridor-checkpoints') as GeoJSONSource | undefined
    cSrc?.setData(buildCheckpointsGeoJSON(routes.find((r) => r.id === selectedRouteId) ?? routes[0]))
  }, [routes, selectedRouteId])

  // Update Heatmap ONLY when slice or visibility changes (.kiro §4.4–§4.5)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapLoadedRef.current) return
    const hSrc = map.getSource('corridor-heatmap') as GeoJSONSource | undefined
    hSrc?.setData(buildHeatmapGeoJSON(heatmapSlice))
    if (map.getLayer('corridor-heatmap-layer')) {
      map.setLayoutProperty('corridor-heatmap-layer', 'visibility', showHeatmap ? 'visible' : 'none')
    }
  }, [heatmapSlice, showHeatmap])

  // Update Origin / Destination architectural pins
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const makePin = (code: string, city: string, bg: string, textColor = '#fff') => {
      const el = document.createElement('div')
      el.style.cssText = 'display:flex;align-items:center;gap:5px;pointer-events:none;'
      el.innerHTML = `<div style="width:22px;height:22px;background:${bg};color:${textColor};border:2px solid #fff;border-radius:4px;box-shadow:0 2px 8px rgba(15,23,42,0.28);display:flex;align-items:center;justify-content:center;font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:600;">${code}</div>
      <span style="background:#fff;color:#0f172a;border:1px solid #cbd5e1;padding:2px 7px;border-radius:3px;font-size:11px;font-weight:600;box-shadow:0 2px 6px rgba(15,23,42,0.12);white-space:nowrap;">${city}</span>`
      return el
    }

    originMarkerRef.current?.remove()
    // Origin pin: ink-primary dark (#0f172a) — same as --bg-dark in design system
    originMarkerRef.current = new maplibregl.Marker({ element: makePin('A', origin.city, '#0f172a'), anchor: 'left' })
      .setLngLat([origin.lng, origin.lat])
      .addTo(map)

    destMarkerRef.current?.remove()
    // Destination pin: accent blue — same as --accent-blue in design system
    destMarkerRef.current = new maplibregl.Marker({ element: makePin('B', destination.city, '#2563EB'), anchor: 'left' })
      .setLngLat([destination.lng, destination.lat])
      .addTo(map)
  }, [origin, destination])

  // Move live truck marker along selected route as forecastHour updates
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const active = routes.find((r) => r.id === selectedRouteId) ?? routes[0]
    const pos = interpolateTruckPos(active, forecastHour)

    if (!truckMarkerRef.current) {
      const el = document.createElement('div')
      el.style.cssText =
        'width:30px;height:30px;background:#0f172a;border:2.5px solid #fff;border-radius:50%;box-shadow:0 4px 12px rgba(15,23,42,0.36);display:flex;align-items:center;justify-content:center;'
      el.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="square"><path d="M1 3h15v13H1z"/><path d="M16 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2.2"/><circle cx="18.5" cy="18.5" r="2.2"/></svg>`
      truckMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([pos.lng, pos.lat])
        .addTo(map)
    } else {
      truckMarkerRef.current.setLngLat([pos.lng, pos.lat])
    }

    if (followTruck && isPlaying) {
      map.easeTo({ center: [pos.lng, pos.lat], duration: 380, essential: true })
    }
  }, [routes, selectedRouteId, forecastHour, followTruck, isPlaying])

  // Fly to checkpoint when user clicks a row in the checkpoint inspector strip
  useEffect(() => {
    const map = mapRef.current
    if (!map || activeCheckpointIndex === null) return
    const active = routes.find((r) => r.id === selectedRouteId) ?? routes[0]
    const cp = active?.checkpoints.find((c) => c.index === activeCheckpointIndex)
    if (!cp) return
    map.easeTo({
      center: [cp.lng, cp.lat],
      duration: 500,
    })
  }, [activeCheckpointIndex, routes, selectedRouteId])

  // Toggle 2D top-down vs 3D tilted view
  const handleToggle3D = () => {
    const next = !is3D
    setIs3D(next)
    mapRef.current?.easeTo({
      pitch: next ? 46 : 0,
      bearing: next ? -10 : 0,
      duration: 650,
    })
  }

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

  // Immersive 60fps Animated Wind Streamlines & Precipitation Overlay
  useEffect(() => {
    const canvas = fxCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const particles: WeatherParticle[] = Array.from({ length: 140 }, () => ({
      x: Math.random() * 1200,
      y: Math.random() * 800,
      age: Math.random() * 70,
      maxAge: 50 + Math.random() * 55,
    }))

    let rafId = 0
    let pulsePhase = 0

    const findNearestCell = (x: number, y: number, map: MapLibreMap, pts: HeatmapPoint[]): HeatmapPoint | null => {
      let best: HeatmapPoint | null = null
      let bestDist = 110 * 110
      for (let i = 0; i < pts.length; i += 2) {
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
          pulsePhase += 0.045

          // 1. Subtle hazard radar rings on Severe / No Travel storm cores
          for (const pt of slice.points) {
            if (pt.score < 3) continue
            if (Math.round(pt.lat * 2 + pt.lng * 2) % 3 !== 0) continue
            const sp = map.project([pt.lng, pt.lat])
            if (sp.x < -60 || sp.x > w + 60 || sp.y < -60 || sp.y > h + 60) continue
            const ringR = 12 + ((pulsePhase * 12 + sp.x * 0.1) % 30)
            const ringAlpha = Math.max(0, 0.55 * (1 - (ringR - 12) / 30))
            ctx.strokeStyle =
              pt.riskLevel === 'no_travel'
                ? `rgba(124, 58, 237, ${ringAlpha})`
                : `rgba(239, 68, 68, ${ringAlpha})`
            ctx.lineWidth = 1.5
            ctx.beginPath()
            ctx.arc(sp.x, sp.y, ringR, 0, Math.PI * 2)
            ctx.stroke()
          }

          // 2. Flowing animated wind streamlines & rain/snow streaks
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
            if (!cell || (cell.windMph < 18 && cell.rainInHr < 0.05 && cell.snowInHr < 0.1)) {
              p.x += 0.7
              continue
            }

            const lifeFade = Math.sin((p.age / p.maxAge) * Math.PI)
            const speed = 0.8 + (cell.windMph / 55) * 3.8
            const angle = cell.snowInHr > 0.25 ? 0.55 : cell.rainInHr > 0.12 ? 0.95 : -0.18
            const dx = Math.cos(angle) * speed
            const dy = Math.sin(angle) * speed

            const strokeColor =
              cell.snowInHr > 0.3
                ? `rgba(241, 245, 249, ${0.85 * lifeFade})`
                : cell.rainInHr > 0.15
                  ? `rgba(37, 99, 235, ${0.42 * lifeFade})`
                  : cell.riskLevel === 'no_travel'
                    ? `rgba(124, 58, 237, ${0.65 * lifeFade})`
                    : cell.riskLevel === 'severe'
                      ? `rgba(239, 68, 68, ${0.6 * lifeFade})`
                      : `rgba(15, 23, 42, ${0.28 * lifeFade})`

            ctx.strokeStyle = strokeColor
            ctx.lineWidth = cell.windMph >= 35 ? 1.8 : 1.15
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(p.x - dx * 5.2, p.y - dy * 5.2)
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

      {/* Live Wind Streamlines & Radar Pulse Canvas */}
      <canvas
        ref={fxCanvasRef}
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 5,
        }}
      />

      {/* Compact Floating Camera & Layer Controls (Top-Left) */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          left: 12,
          zIndex: 10,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          flexWrap: 'wrap',
        }}
      >
        <button
          type="button"
          onClick={handleToggle3D}
          style={{
            height: 30,
            padding: '0 10px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid #cbd5e1',
            background: is3D ? '#0f172a' : '#ffffff',
            color: is3D ? '#ffffff' : '#0f172a',
            boxShadow: 'var(--shadow-overlay)',
            fontSize: 11.5,
            fontWeight: 500,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            cursor: 'pointer',
          }}
        >
          <Box size={13} />
          {is3D ? '3D Tilt' : '2D Flat'}
        </button>

        <button
          type="button"
          onClick={onToggleWindFx}
          style={{
            height: 30,
            padding: '0 10px',
            borderRadius: 'var(--radius-sm)',
            border: showWindFx ? '1px solid #2563EB' : '1px solid #cbd5e1',
            background: showWindFx ? '#eff6ff' : '#ffffff',
            color: showWindFx ? '#1d4ed8' : '#475569',
            boxShadow: 'var(--shadow-overlay)',
            fontSize: 11.5,
            fontWeight: 500,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            cursor: 'pointer',
          }}
        >
          <Wind size={13} />
          Live Wind Flow
        </button>

        <button
          type="button"
          onClick={onToggleHeatmap}
          style={{
            height: 30,
            padding: '0 10px',
            borderRadius: 'var(--radius-sm)',
            border: showHeatmap ? '1px solid #2563EB' : '1px solid #cbd5e1',
            background: showHeatmap ? '#eff6ff' : '#ffffff',
            color: showHeatmap ? '#1d4ed8' : '#475569',
            boxShadow: 'var(--shadow-overlay)',
            fontSize: 11.5,
            fontWeight: 500,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            cursor: 'pointer',
          }}
        >
          <Layers size={13} />
          Heatmap
        </button>

        <button
          type="button"
          onClick={() => setFollowTruck((v) => !v)}
          title="Follow truck during forecast playback"
          style={{
            height: 30,
            padding: '0 9px',
            borderRadius: 'var(--radius-sm)',
            border: followTruck ? '1px solid #2563EB' : '1px solid #cbd5e1',
            background: followTruck ? '#eff6ff' : '#ffffff',
            color: followTruck ? '#1d4ed8' : '#475569',
            boxShadow: 'var(--shadow-overlay)',
            fontSize: 11.5,
            fontWeight: 500,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            cursor: 'pointer',
          }}
        >
          <LocateFixed size={13} />
          Follow Cab
        </button>

        <button
          type="button"
          onClick={handleRecenter}
          title="Fit full corridor in view"
          style={{
            height: 30,
            padding: '0 8px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid #cbd5e1',
            background: '#ffffff',
            color: '#0f172a',
            boxShadow: 'var(--shadow-overlay)',
            fontSize: 11.5,
            display: 'inline-flex',
            alignItems: 'center',
            cursor: 'pointer',
          }}
        >
          <Compass size={13} />
        </button>
      </div>
    </div>
  )
}
