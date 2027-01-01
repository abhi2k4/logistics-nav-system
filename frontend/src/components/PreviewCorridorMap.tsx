import * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useEffect, useRef } from 'react'
import { getPreviewDistanceMiles } from '../lib/rigConfig'
import type { FreightHub } from '../types/routing'

maplibregl.setWorkerUrl(maplibreWorkerUrl)

const OPEN_FREE_MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty'

interface PreviewCorridorMapProps {
  originQuery: string
  destinationQuery: string
}

function buildCurvedTrace(a: FreightHub, b: FreightHub): [number, number][] {
  const steps = 80
  const dLng = b.lng - a.lng
  const dLat = b.lat - a.lat
  const dist = Math.hypot(dLng, dLat)
  const arcLift = Math.min(4.6, Math.max(0.9, dist * 0.14))
  const nx = dist > 0.001 ? -dLat / dist : 0
  const ny = dist > 0.001 ? dLng / dist : 1
  const sign = ny >= 0 ? 1 : -1

  const coords: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const bow = Math.sin(t * Math.PI) * arcLift * sign
    coords.push([
      a.lng + dLng * t + nx * bow * 0.35,
      a.lat + dLat * t + ny * bow * 0.65,
    ])
  }
  return coords
}

export function PreviewCorridorMap({
  originQuery,
  destinationQuery,
}: PreviewCorridorMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const loadedRef = useRef(false)
  const traceCoordsRef = useRef<[number, number][]>([])
  const originMarkerRef = useRef<maplibregl.Marker | null>(null)
  const destMarkerRef = useRef<maplibregl.Marker | null>(null)

  const { origin, destination } = getPreviewDistanceMiles(originQuery, destinationQuery)

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: OPEN_FREE_MAP_STYLE,
      center: [-96.5, 39.5],
      zoom: 4.5,
      pitch: 36,
      bearing: -6,
      attributionControl: { compact: true },
    })

    let animId = 0
    let dashOffset = 0
    let pulseT = 0
    const dashSequence: number[][] = [
      [0, 4, 3],
      [0.5, 4, 2.5],
      [1, 4, 2],
      [1.5, 4, 1.5],
      [2, 4, 1],
      [2.5, 4, 0.5],
      [3, 4, 0],
      [0, 0.5, 3, 3.5],
      [0, 1, 3, 3],
      [0, 1.5, 3, 2.5],
      [0, 2, 3, 2],
      [0, 2.5, 3, 1.5],
      [0, 3, 3, 1],
      [0, 3.5, 3, 0.5],
    ]

    map.on('load', () => {
      loadedRef.current = true
      const coords = buildCurvedTrace(origin, destination)
      traceCoordsRef.current = coords

      map.addSource('preview-trace', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: { type: 'LineString', coordinates: coords },
              properties: {},
            },
          ],
        },
      })

      map.addSource('preview-pulse', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: coords[0] },
              properties: {},
            },
          ],
        },
      })

      map.addLayer({
        id: 'preview-trace-casing',
        type: 'line',
        source: 'preview-trace',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#ffffff', 'line-width': 8, 'line-opacity': 0.9 },
      })

      map.addLayer({
        id: 'preview-trace-base',
        type: 'line',
        source: 'preview-trace',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#93c5fd', 'line-width': 4, 'line-opacity': 0.8 },
      })

      map.addLayer({
        id: 'preview-trace-dash',
        type: 'line',
        source: 'preview-trace',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#2563EB', 'line-width': 4, 'line-dasharray': [0, 4, 3] },
      })

      // Live glowing dispatch beacon traveling continuously along the route arc!
      map.addLayer({
        id: 'preview-pulse-halo',
        type: 'circle',
        source: 'preview-pulse',
        paint: {
          'circle-radius': 13,
          'circle-color': '#2563EB',
          'circle-opacity': 0.24,
        },
      })

      map.addLayer({
        id: 'preview-pulse-dot',
        type: 'circle',
        source: 'preview-pulse',
        paint: {
          'circle-radius': 5.5,
          'circle-color': '#2563EB',
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2.2,
        },
      })

      let frame = 0
      const step = () => {
        frame += 1
        const pts = traceCoordsRef.current
        if (pts.length > 1) {
          pulseT = (pulseT + 0.0045) % 1
          const scaled = pulseT * (pts.length - 1)
          const idx = Math.floor(scaled)
          const nextIdx = Math.min(pts.length - 1, idx + 1)
          const f = scaled - idx
          const lng = pts[idx][0] + (pts[nextIdx][0] - pts[idx][0]) * f
          const lat = pts[idx][1] + (pts[nextIdx][1] - pts[idx][1]) * f
          const pSrc = map.getSource('preview-pulse') as GeoJSONSource | undefined
          pSrc?.setData({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                geometry: { type: 'Point', coordinates: [lng, lat] },
                properties: {},
              },
            ],
          })
        }

        if (frame % 4 === 0 && map.getLayer('preview-trace-dash')) {
          dashOffset = (dashOffset + 1) % dashSequence.length
          map.setPaintProperty('preview-trace-dash', 'line-dasharray', dashSequence[dashOffset])
        }
        animId = requestAnimationFrame(step)
      }
      animId = requestAnimationFrame(step)
    })

    mapRef.current = map
    return () => {
      cancelAnimationFrame(animId)
      originMarkerRef.current?.remove()
      destMarkerRef.current?.remove()
      map.remove()
      mapRef.current = null
      loadedRef.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    const coords = buildCurvedTrace(origin, destination)
    traceCoordsRef.current = coords

    if (loadedRef.current) {
      const src = map.getSource('preview-trace') as GeoJSONSource | undefined
      src?.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: coords },
            properties: {},
          },
        ],
      })
    }

    const makePin = (code: string, city: string, bg: string) => {
      const el = document.createElement('div')
      el.style.cssText = 'display:flex;align-items:center;gap:6px;pointer-events:none;'
      el.innerHTML = `<div style="width:24px;height:24px;background:${bg};color:#fff;border:2px solid #fff;border-radius:4px;box-shadow:0 3px 10px rgba(15,23,42,0.3);display:flex;align-items:center;justify-content:center;font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:600;">${code}</div>
      <span style="background:#fff;color:#0f172a;border:1px solid #cbd5e1;padding:2px 8px;border-radius:3px;font-family:'DM Sans',sans-serif;font-size:11.5px;font-weight:600;box-shadow:0 2px 8px rgba(15,23,42,0.12);white-space:nowrap;">${city}</span>`
      return el
    }

    originMarkerRef.current?.remove()
    originMarkerRef.current = new maplibregl.Marker({
      element: makePin('A', origin.city, '#0f172a'),
      anchor: 'left',
    })
      .setLngLat([origin.lng, origin.lat])
      .addTo(map)

    destMarkerRef.current?.remove()
    destMarkerRef.current = new maplibregl.Marker({
      element: makePin('B', destination.city, '#2563EB'),
      anchor: 'left',
    })
      .setLngLat([destination.lng, destination.lat])
      .addTo(map)

    // Pan focus neatly in the open upper-center band ABOVE the bottom form dock and LEFT of the 3D truck!
    const bounds = new maplibregl.LngLatBounds()
    for (const c of coords) bounds.extend(c)
    map.fitBounds(bounds, {
      padding: { top: 170, right: 320, bottom: 250, left: 100 },
      pitch: 36,
      bearing: -6,
      duration: 900,
    })
  }, [origin, destination])

  return (
    <div
      ref={containerRef}
      aria-label="Full-bleed live preview map tracing origin and destination"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
    />
  )
}
