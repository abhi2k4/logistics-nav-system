import { FREIGHT_HUBS, resolveHub } from '../data/corridors'
import type { FreightHub } from '../types/routing'

export interface RigConfiguration {
  label: string
  tractorAxles: 1 | 2
  trailerAxles: 1 | 2 | 3
  totalTires: number
  axleCode: string
}

/**
 * Real-world US FHWA / DOT commercial rig axle configurations:
 * - <=32 ft (Pup):        4x2 single drive + 1 trailer axle  = 10 tires
 * - 33-42 ft (Regional):  6x4 tandem drive + 1 trailer axle  = 14 tires
 * - 43-56 ft (48'/53'):   6x4 tandem drive + 2 trailer axles = 18 tires
 * - >=57 ft (Long Combo): 6x4 tandem drive + 3 tridem axles  = 22 tires
 */
export function getRigConfiguration(lengthFt: number): RigConfiguration {
  if (lengthFt <= 32) {
    return { label: '10-Wheeler', tractorAxles: 1, trailerAxles: 1, totalTires: 10, axleCode: '4×2 + Single' }
  }
  if (lengthFt <= 42) {
    return { label: '14-Wheeler', tractorAxles: 2, trailerAxles: 1, totalTires: 14, axleCode: '6×4 + Single' }
  }
  if (lengthFt <= 56) {
    return { label: '18-Wheeler', tractorAxles: 2, trailerAxles: 2, totalTires: 18, axleCode: '6×4 + Tandem' }
  }
  return { label: '22-Wheeler', tractorAxles: 2, trailerAxles: 3, totalTires: 22, axleCode: '6×4 + Tridem' }
}

function haversineMiles(a: FreightHub, b: FreightHub): number {
  const R = 3958.8
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const lat1 = (a.lat * Math.PI) / 180
  const lat2 = (b.lat * Math.PI) / 180
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s))
}

export function getPreviewDistanceMiles(originQuery: string, destinationQuery: string): {
  origin: FreightHub
  destination: FreightHub
  airMiles: number
  estRoadMiles: number
} {
  const origin = resolveHub(originQuery, FREIGHT_HUBS[0])
  const destination = resolveHub(destinationQuery, FREIGHT_HUBS[1])
  const airMiles = Math.round(haversineMiles(origin, destination))
  return { origin, destination, airMiles, estRoadMiles: Math.round(airMiles * 1.18) }
}
