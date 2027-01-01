import {
  computeRouteBreakdown,
  evaluateWeatherRisk,
  rankRoutes,
} from '../lib/riskEngine'
import type {
  Checkpoint,
  CorridorPreset,
  FreightHub,
  HeatmapPoint,
  HeatmapSlice,
  LatLng,
  PlanRequest,
  PlanResponse,
  RouteOption,
  SampleIntervalMiles,
  WeatherSample,
} from '../types/routing'

export const FREIGHT_HUBS: FreightHub[] = [
  { id: 'chi', city: 'Chicago', state: 'IL', label: 'Chicago, IL', lat: 41.8781, lng: -87.6298 },
  { id: 'den', city: 'Denver', state: 'CO', label: 'Denver, CO', lat: 39.7392, lng: -104.9903 },
  { id: 'sea', city: 'Seattle', state: 'WA', label: 'Seattle, WA', lat: 47.6062, lng: -122.3321 },
  { id: 'slc', city: 'Salt Lake City', state: 'UT', label: 'Salt Lake City, UT', lat: 40.7608, lng: -111.891 },
  { id: 'dal', city: 'Dallas', state: 'TX', label: 'Dallas, TX', lat: 32.7767, lng: -96.797 },
  { id: 'atl', city: 'Atlanta', state: 'GA', label: 'Atlanta, GA', lat: 33.749, lng: -84.388 },
  { id: 'lax', city: 'Los Angeles', state: 'CA', label: 'Los Angeles, CA', lat: 34.0522, lng: -118.2437 },
  { id: 'phx', city: 'Phoenix', state: 'AZ', label: 'Phoenix, AZ', lat: 33.4484, lng: -112.074 },
  { id: 'kc', city: 'Kansas City', state: 'MO', label: 'Kansas City, MO', lat: 39.0997, lng: -94.5786 },
  { id: 'oma', city: 'Omaha', state: 'NE', label: 'Omaha, NE', lat: 41.2565, lng: -95.9345 },
  { id: 'msp', city: 'Minneapolis', state: 'MN', label: 'Minneapolis, MN', lat: 44.9778, lng: -93.265 },
  { id: 'mem', city: 'Memphis', state: 'TN', label: 'Memphis, TN', lat: 35.1495, lng: -90.049 },
  { id: 'nwk', city: 'Newark', state: 'NJ', label: 'Newark, NJ', lat: 40.7357, lng: -74.1724 },
  { id: 'clt', city: 'Charlotte', state: 'NC', label: 'Charlotte, NC', lat: 35.2271, lng: -80.8431 },
  { id: 'boi', city: 'Boise', state: 'ID', label: 'Boise, ID', lat: 43.615, lng: -116.2023 },
  { id: 'abq', city: 'Albuquerque', state: 'NM', label: 'Albuquerque, NM', lat: 35.0844, lng: -106.6504 },
  { id: 'rno', city: 'Reno', state: 'NV', label: 'Reno, NV', lat: 39.5296, lng: -119.8138 },
]

export const CORRIDOR_PRESETS: CorridorPreset[] = [
  {
    id: 'rno-lax',
    origin: 'Reno, NV',
    destination: 'Los Angeles, CA',
    code: 'US-395 / I-5',
    distanceLabel: '478 mi',
    tagline: 'MOD vs HIGH vs SEV storm split',
    defaultLoadLb: 42_000,
    weatherKind: 'rain',
    imageKey: 'rain',
  },
  {
    id: 'lax-den',
    origin: 'Los Angeles, CA',
    destination: 'Denver, CO',
    code: 'I-15 / I-70',
    distanceLabel: '1,018 mi',
    tagline: '43k lb live wind override (SEV)',
    defaultLoadLb: 43_000,
    weatherKind: 'wind',
    imageKey: 'wind',
  },
  {
    id: 'slc-lax',
    origin: 'Salt Lake City, UT',
    destination: 'Los Angeles, CA',
    code: 'I-15 S',
    distanceLabel: '689 mi',
    tagline: 'ETA time-shift rain & snow',
    defaultLoadLb: 42_000,
    weatherKind: 'snow',
    imageKey: 'snow',
  },
  {
    id: 'chi-den',
    origin: 'Chicago, IL',
    destination: 'Denver, CO',
    code: 'I-80 / I-70',
    distanceLabel: '1,004 mi',
    tagline: 'Plains crosswind corridor',
    defaultLoadLb: 38_000,
    weatherKind: 'wind',
    imageKey: 'plains',
  },
]

interface StormCell {
  lat: number
  lng: number
  driftLatPerHr: number
  driftLngPerHr: number
  radiusDeg: number
  peakWindMph: number
  peakRainInHr: number
  peakSnowInHr: number
  tempF: number
  intensityCurve: (hour: number) => number
}

interface CorridorBlueprint {
  originId: string
  destId: string
  routes: {
    id: string
    name: string
    corridorCode: string
    viaSummary: string
    distanceMiles: number
    durationMinutes: number
    waypoints: LatLng[]
    placeNames: string[]
  }[]
  storms: StormCell[]
}

const CORRIDOR_BLUEPRINTS: CorridorBlueprint[] = [
  {
    originId: 'chi',
    destId: 'den',
    routes: [
      {
        id: 'chi-den-i80',
        name: 'Northern Express',
        corridorCode: 'I-80 W',
        viaSummary: 'Via Des Moines, Omaha & Ogallala',
        distanceMiles: 1004,
        durationMinutes: 912, // 15h 12m
        waypoints: [
          { lat: 41.8781, lng: -87.6298 },
          { lat: 41.5868, lng: -90.5776 },
          { lat: 41.5868, lng: -93.625 },
          { lat: 41.2565, lng: -95.9345 },
          { lat: 40.8136, lng: -96.7026 },
          { lat: 40.9224, lng: -98.342 },
          { lat: 41.14, lng: -100.7601 },
          { lat: 41.1322, lng: -102.98 },
          { lat: 40.66, lng: -104.2 },
          { lat: 39.7392, lng: -104.9903 },
        ],
        placeNames: [
          'Chicago, IL',
          'Davenport, IA',
          'Des Moines, IA',
          'Omaha, NE',
          'Lincoln, NE',
          'Grand Island, NE',
          'North Platte, NE',
          'Sidney, NE',
          'Fort Morgan, CO',
          'Denver, CO',
        ],
      },
      {
        id: 'chi-den-i70',
        name: 'Southern Detour',
        corridorCode: 'I-70 W',
        viaSummary: 'Via Bloomington, Kansas City & Hays',
        distanceMiles: 1068,
        durationMinutes: 978, // 16h 18m
        waypoints: [
          { lat: 41.8781, lng: -87.6298 },
          { lat: 40.4842, lng: -88.9937 },
          { lat: 39.7817, lng: -89.6501 },
          { lat: 39.2904, lng: -92.3341 },
          { lat: 39.0997, lng: -94.5786 },
          { lat: 39.0473, lng: -95.6752 },
          { lat: 38.8403, lng: -97.6114 },
          { lat: 38.8792, lng: -99.3268 },
          { lat: 39.246, lng: -102.27 },
          { lat: 39.7392, lng: -104.9903 },
        ],
        placeNames: [
          'Chicago, IL',
          'Bloomington, IL',
          'Springfield, IL',
          'Columbia, MO',
          'Kansas City, MO',
          'Topeka, KS',
          'Salina, KS',
          'Hays, KS',
          'Burlington, CO',
          'Denver, CO',
        ],
      },
      {
        id: 'chi-den-us34',
        name: 'Central Corridor',
        corridorCode: 'I-88 / US-34',
        viaSummary: 'Via Cedar Rapids, Lincoln & McCook',
        distanceMiles: 1038,
        durationMinutes: 1020, // 17h 00m
        waypoints: [
          { lat: 41.8781, lng: -87.6298 },
          { lat: 41.9779, lng: -89.48 },
          { lat: 41.9779, lng: -91.6656 },
          { lat: 41.52, lng: -93.9 },
          { lat: 40.8136, lng: -96.7026 },
          { lat: 40.59, lng: -98.38 },
          { lat: 40.2019, lng: -100.6257 },
          { lat: 40.075, lng: -102.62 },
          { lat: 40.15, lng: -104.0 },
          { lat: 39.7392, lng: -104.9903 },
        ],
        placeNames: [
          'Chicago, IL',
          'Dixon, IL',
          'Cedar Rapids, IA',
          'Winterset, IA',
          'Lincoln, NE',
          'Hastings, NE',
          'McCook, NE',
          'Yuma, CO',
          'Brush, CO',
          'Denver, CO',
        ],
      },
    ],
    storms: [
      {
        lat: 41.3,
        lng: -100.4,
        driftLatPerHr: -0.02,
        driftLngPerHr: 0.08,
        radiusDeg: 3.1,
        peakWindMph: 51,
        peakRainInHr: 0.28,
        peakSnowInHr: 0.15,
        tempF: 36,
        intensityCurve: (h) => 0.78 + 0.25 * Math.sin((h / 18) * Math.PI),
      },
      {
        lat: 40.8,
        lng: -94.0,
        driftLatPerHr: 0.01,
        driftLngPerHr: 0.1,
        radiusDeg: 2.5,
        peakWindMph: 38,
        peakRainInHr: 0.42,
        peakSnowInHr: 0,
        tempF: 44,
        intensityCurve: (h) => Math.max(0.25, 0.9 - h / 55),
      },
      {
        lat: 39.1,
        lng: -98.4,
        driftLatPerHr: 0.02,
        driftLngPerHr: 0.06,
        radiusDeg: 2.0,
        peakWindMph: 26,
        peakRainInHr: 0.12,
        peakSnowInHr: 0,
        tempF: 49,
        intensityCurve: (h) => 0.65 + 0.2 * Math.cos((h / 24) * Math.PI),
      },
    ],
  },
  {
    originId: 'sea',
    destId: 'slc',
    routes: [
      {
        id: 'sea-slc-i84',
        name: 'Columbia Gorge Run',
        corridorCode: 'I-82 / I-84',
        viaSummary: 'Via Yakima, Pendleton & Boise',
        distanceMiles: 842,
        durationMinutes: 774, // 12h 54m
        waypoints: [
          { lat: 47.6062, lng: -122.3321 },
          { lat: 46.6021, lng: -120.5059 },
          { lat: 45.6721, lng: -118.7886 },
          { lat: 44.7779, lng: -117.8344 },
          { lat: 43.615, lng: -116.2023 },
          { lat: 42.5558, lng: -114.4701 },
          { lat: 41.737, lng: -112.165 },
          { lat: 40.7608, lng: -111.891 },
        ],
        placeNames: [
          'Seattle, WA',
          'Yakima, WA',
          'Pendleton, OR',
          'Baker City, OR',
          'Boise, ID',
          'Twin Falls, ID',
          'Tremonton, UT',
          'Salt Lake City, UT',
        ],
      },
      {
        id: 'sea-slc-i90',
        name: 'Spokane Pass',
        corridorCode: 'I-90 / I-15',
        viaSummary: 'Via Spokane, Missoula & Idaho Falls',
        distanceMiles: 966,
        durationMinutes: 894,
        waypoints: [
          { lat: 47.6062, lng: -122.3321 },
          { lat: 47.4235, lng: -120.3103 },
          { lat: 47.6588, lng: -117.426 },
          { lat: 46.8721, lng: -113.994 },
          { lat: 45.677, lng: -112.63 },
          { lat: 43.4917, lng: -112.0339 },
          { lat: 42.16, lng: -112.23 },
          { lat: 40.7608, lng: -111.891 },
        ],
        placeNames: [
          'Seattle, WA',
          'Wenatchee, WA',
          'Spokane, WA',
          'Missoula, MT',
          'Dillon, MT',
          'Idaho Falls, ID',
          'Malad City, ID',
          'Salt Lake City, UT',
        ],
      },
      {
        id: 'sea-slc-us20',
        name: 'High Basin Bypass',
        corridorCode: 'I-5 / US-20',
        viaSummary: 'Via Portland, Bend & Ontario',
        distanceMiles: 938,
        durationMinutes: 942,
        waypoints: [
          { lat: 47.6062, lng: -122.3321 },
          { lat: 45.5152, lng: -122.6784 },
          { lat: 44.0582, lng: -121.3153 },
          { lat: 43.5868, lng: -119.0541 },
          { lat: 43.826, lng: -116.9629 },
          { lat: 42.5558, lng: -114.4701 },
          { lat: 41.4, lng: -112.8 },
          { lat: 40.7608, lng: -111.891 },
        ],
        placeNames: [
          'Seattle, WA',
          'Portland, OR',
          'Bend, OR',
          'Burns, OR',
          'Ontario, OR',
          'Twin Falls, ID',
          'Snowville, UT',
          'Salt Lake City, UT',
        ],
      },
    ],
    storms: [
      {
        lat: 45.6,
        lng: -118.4,
        driftLatPerHr: -0.02,
        driftLngPerHr: 0.05,
        radiusDeg: 2.3,
        peakWindMph: 41,
        peakRainInHr: 0.1,
        peakSnowInHr: 2.35,
        tempF: 24,
        intensityCurve: (h) => 0.85 + 0.15 * Math.cos((h / 12) * Math.PI),
      },
      {
        lat: 47.2,
        lng: -114.2,
        driftLatPerHr: -0.01,
        driftLngPerHr: 0.04,
        radiusDeg: 2.6,
        peakWindMph: 47,
        peakRainInHr: 0.08,
        peakSnowInHr: 2.75,
        tempF: 19,
        intensityCurve: (h) => 0.72 + 0.28 * Math.sin((h / 20) * Math.PI),
      },
    ],
  },
  {
    originId: 'dal',
    destId: 'atl',
    routes: [
      {
        id: 'dal-atl-i20',
        name: 'Direct Interstate',
        corridorCode: 'I-20 E',
        viaSummary: 'Via Shreveport, Jackson & Birmingham',
        distanceMiles: 781,
        durationMinutes: 698,
        waypoints: [
          { lat: 32.7767, lng: -96.797 },
          { lat: 32.3513, lng: -95.3011 },
          { lat: 32.5252, lng: -93.7502 },
          { lat: 32.2988, lng: -90.1848 },
          { lat: 32.3668, lng: -88.7037 },
          { lat: 33.5186, lng: -86.8104 },
          { lat: 33.65, lng: -85.83 },
          { lat: 33.749, lng: -84.388 },
        ],
        placeNames: [
          'Dallas, TX',
          'Tyler, TX',
          'Shreveport, LA',
          'Jackson, MS',
          'Meridian, MS',
          'Birmingham, AL',
          'Anniston, AL',
          'Atlanta, GA',
        ],
      },
      {
        id: 'dal-atl-i30',
        name: 'Northern Arc',
        corridorCode: 'I-30 / I-22',
        viaSummary: 'Via Little Rock, Memphis & Tupelo',
        distanceMiles: 874,
        durationMinutes: 805,
        waypoints: [
          { lat: 32.7767, lng: -96.797 },
          { lat: 33.4251, lng: -94.0477 },
          { lat: 34.7465, lng: -92.2896 },
          { lat: 35.1495, lng: -90.049 },
          { lat: 34.2576, lng: -88.7034 },
          { lat: 33.5186, lng: -86.8104 },
          { lat: 33.749, lng: -84.388 },
        ],
        placeNames: [
          'Dallas, TX',
          'Texarkana, TX',
          'Little Rock, AR',
          'Memphis, TN',
          'Tupelo, MS',
          'Birmingham, AL',
          'Atlanta, GA',
        ],
      },
      {
        id: 'dal-atl-i10',
        name: 'Gulf Basin Loop',
        corridorCode: 'I-49 / I-65',
        viaSummary: 'Via Alexandria, Mobile & Montgomery',
        distanceMiles: 912,
        durationMinutes: 842,
        waypoints: [
          { lat: 32.7767, lng: -96.797 },
          { lat: 31.3113, lng: -92.4451 },
          { lat: 30.9843, lng: -90.6 },
          { lat: 30.6954, lng: -88.0399 },
          { lat: 32.3792, lng: -86.3077 },
          { lat: 33.749, lng: -84.388 },
        ],
        placeNames: [
          'Dallas, TX',
          'Alexandria, LA',
          'Hammond, LA',
          'Mobile, AL',
          'Montgomery, AL',
          'Atlanta, GA',
        ],
      },
    ],
    storms: [
      {
        lat: 32.4,
        lng: -90.6,
        driftLatPerHr: 0.03,
        driftLngPerHr: 0.11,
        radiusDeg: 2.8,
        peakWindMph: 43,
        peakRainInHr: 0.88,
        peakSnowInHr: 0,
        tempF: 61,
        intensityCurve: (h) => 0.92 - Math.min(0.45, h * 0.012),
      },
      {
        lat: 31.2,
        lng: -88.3,
        driftLatPerHr: 0.04,
        driftLngPerHr: 0.09,
        radiusDeg: 2.6,
        peakWindMph: 36,
        peakRainInHr: 0.62,
        peakSnowInHr: 0,
        tempF: 66,
        intensityCurve: (h) => 0.7 + 0.25 * Math.sin((h / 16) * Math.PI),
      },
    ],
  },
]

function haversineMiles(a: LatLng, b: LatLng): number {
  const R = 3958.8
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const lat1 = (a.lat * Math.PI) / 180
  const lat2 = (b.lat * Math.PI) / 180
  const s =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2)
  return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s))
}

function interpolatePolyline(waypoints: LatLng[], samples = 90): LatLng[] {
  const pts: LatLng[] = []
  const segs = waypoints.length - 1
  for (let i = 0; i < segs; i++) {
    const p0 = waypoints[i]
    const p1 = waypoints[i + 1]
    const steps = Math.max(4, Math.round(samples / segs))
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      pts.push({
        lat: p0.lat + (p1.lat - p0.lat) * t,
        lng: p0.lng + (p1.lng - p0.lng) * t,
      })
    }
  }
  pts.push(waypoints[waypoints.length - 1])
  return pts
}

function samplePointAtFraction(
  waypoints: LatLng[],
  placeNames: string[],
  fraction: number,
): { coord: LatLng; label: string } {
  const f = Math.max(0, Math.min(1, fraction))
  const totalSegs = waypoints.length - 1
  const scaled = f * totalSegs
  const idx = Math.min(totalSegs - 1, Math.floor(scaled))
  const localT = scaled - idx
  const a = waypoints[idx]
  const b = waypoints[idx + 1]
  const nameIdx = localT < 0.5 ? idx : idx + 1
  return {
    coord: {
      lat: a.lat + (b.lat - a.lat) * localT,
      lng: a.lng + (b.lng - a.lng) * localT,
    },
    label: placeNames[Math.min(placeNames.length - 1, nameIdx)],
  }
}

function sampleStormField(
  lat: number,
  lng: number,
  hourOffset: number,
  storms: StormCell[],
): WeatherSample {
  let windMph = 11 + 5 * Math.sin(lat * 0.8 + hourOffset * 0.12)
  let rainInHr = 0
  let snowInHr = 0
  let tempF = 58 - (lat - 32) * 1.4

  for (const s of storms) {
    const cLat = s.lat + s.driftLatPerHr * hourOffset
    const cLng = s.lng + s.driftLngPerHr * hourOffset
    const dist = Math.hypot(lat - cLat, (lng - cLng) * 0.82)
    if (dist < s.radiusDeg) {
      const falloff = Math.pow(1 - dist / s.radiusDeg, 1.45)
      const curve = Math.max(0, Math.min(1.25, s.intensityCurve(hourOffset)))
      const k = falloff * curve
      windMph = Math.max(windMph, 12 + s.peakWindMph * k)
      rainInHr += s.peakRainInHr * k
      snowInHr += s.peakSnowInHr * k
      tempF = tempF * (1 - k * 0.65) + s.tempF * (k * 0.65)
    }
  }

  return {
    windMph: Number(Math.max(4, windMph).toFixed(1)),
    rainInHr: Number(Math.max(0, rainInHr).toFixed(2)),
    snowInHr: Number(Math.max(0, snowInHr).toFixed(2)),
    temperatureF: Math.round(tempF),
  }
}

export function resolveHub(query: string, fallback: FreightHub): FreightHub {
  const q = query.trim().toLowerCase()
  if (!q) return fallback
  const exact = FREIGHT_HUBS.find(
    (h) =>
      h.label.toLowerCase() === q ||
      h.city.toLowerCase() === q ||
      h.id === q,
  )
  if (exact) return exact
  const partial = FREIGHT_HUBS.find(
    (h) => h.label.toLowerCase().includes(q) || q.includes(h.city.toLowerCase()),
  )
  return partial ?? fallback
}

function buildGenericBlueprint(origin: FreightHub, dest: FreightHub): CorridorBlueprint {
  const midLat = (origin.lat + dest.lat) / 2
  const midLng = (origin.lng + dest.lng) / 2
  const dLat = dest.lat - origin.lat
  const dLng = dest.lng - origin.lng
  const perpLat = -dLng * 0.16
  const perpLng = dLat * 0.16
  const straight = Math.max(120, haversineMiles(origin, dest))
  const roadMiles = Math.round(straight * 1.18)
  const baseMin = Math.round((roadMiles / 61) * 60)

  return {
    originId: origin.id,
    destId: dest.id,
    routes: [
      {
        id: `${origin.id}-${dest.id}-direct`,
        name: 'Primary Interstate',
        corridorCode: 'US-INT',
        viaSummary: `Direct highway corridor from ${origin.city} to ${dest.city}`,
        distanceMiles: roadMiles,
        durationMinutes: baseMin,
        waypoints: [
          { lat: origin.lat, lng: origin.lng },
          { lat: midLat + perpLat * 0.18, lng: midLng + perpLng * 0.18 },
          { lat: dest.lat, lng: dest.lng },
        ],
        placeNames: [origin.label, 'Midway Freight Corridor', dest.label],
      },
      {
        id: `${origin.id}-${dest.id}-north`,
        name: 'Northern Alternate',
        corridorCode: 'ALT-N',
        viaSummary: `Northern bypass avoiding central corridor weather`,
        distanceMiles: Math.round(roadMiles * 1.07),
        durationMinutes: Math.round(baseMin * 1.09),
        waypoints: [
          { lat: origin.lat, lng: origin.lng },
          { lat: midLat + Math.abs(perpLat) + 0.8, lng: midLng + perpLng * 0.5 },
          { lat: dest.lat, lng: dest.lng },
        ],
        placeNames: [origin.label, 'Northern Bypass', dest.label],
      },
      {
        id: `${origin.id}-${dest.id}-south`,
        name: 'Southern Alternate',
        corridorCode: 'ALT-S',
        viaSummary: `Southern detour with flatter elevation profile`,
        distanceMiles: Math.round(roadMiles * 1.09),
        durationMinutes: Math.round(baseMin * 1.11),
        waypoints: [
          { lat: origin.lat, lng: origin.lng },
          { lat: midLat - Math.abs(perpLat) - 0.8, lng: midLng - perpLng * 0.5 },
          { lat: dest.lat, lng: dest.lng },
        ],
        placeNames: [origin.label, 'Southern Bypass', dest.label],
      },
    ],
    storms: [
      {
        lat: midLat + 0.4,
        lng: midLng - 0.4,
        driftLatPerHr: 0.02,
        driftLngPerHr: 0.07,
        radiusDeg: Math.max(1.8, Math.min(3.5, straight / 340)),
        peakWindMph: 48,
        peakRainInHr: 0.46,
        peakSnowInHr: midLat > 40 ? 0.9 : 0,
        tempF: midLat > 40 ? 31 : 56,
        intensityCurve: (h) => 0.8 + 0.2 * Math.sin((h / 18) * Math.PI),
      },
    ],
  }
}

export function buildPreviewPlan(req: PlanRequest): PlanResponse {
  const origin = resolveHub(req.origin, FREIGHT_HUBS[0])
  const destination = resolveHub(req.destination, FREIGHT_HUBS[1])

  const blueprint =
    CORRIDOR_BLUEPRINTS.find(
      (b) =>
        (b.originId === origin.id && b.destId === destination.id) ||
        (b.originId === destination.id && b.destId === origin.id),
    ) ?? buildGenericBlueprint(origin, destination)

  const reversed =
    blueprint.originId === destination.id && blueprint.destId === origin.id

  const depMs = new Date(req.departureIso).getTime()
  const interval: SampleIntervalMiles = req.sampleIntervalMiles

  const rawRoutes: RouteOption[] = blueprint.routes.map((r) => {
    const waypoints = reversed ? [...r.waypoints].reverse() : r.waypoints
    const placeNames = reversed ? [...r.placeNames].reverse() : r.placeNames
    const geometry = interpolatePolyline(waypoints, 88)

    const checkpoints: Checkpoint[] = []
    const steps = Math.max(1, Math.ceil(r.distanceMiles / interval))

    for (let i = 0; i <= steps; i++) {
      const mile = Math.min(r.distanceMiles, i * interval)
      const prevMile = i === 0 ? 0 : (i - 1) * interval
      const segmentMiles = i === 0 ? 0 : mile - prevMile
      const frac = r.distanceMiles > 0 ? mile / r.distanceMiles : 0
      const etaOffsetHours = (r.durationMinutes / 60) * frac
      const etaIso = new Date(depMs + etaOffsetHours * 3_600_000).toISOString()
      const { coord, label } = samplePointAtFraction(waypoints, placeNames, frac)
      const weather = sampleStormField(
        coord.lat,
        coord.lng,
        etaOffsetHours,
        blueprint.storms,
      )
      const risk = evaluateWeatherRisk(weather, req.loadWeightLb)

      checkpoints.push({
        index: i,
        mileMarker: mile,
        lat: coord.lat,
        lng: coord.lng,
        etaIso,
        etaOffsetHours: Number(etaOffsetHours.toFixed(1)),
        segmentMiles,
        locationLabel:
          i === 0 ? origin.label : i === steps ? destination.label : label,
        weather,
        risk,
      })
    }

    return {
      id: r.id,
      name: r.name,
      corridorCode: r.corridorCode,
      viaSummary: r.viaSummary,
      distanceMiles: r.distanceMiles,
      durationMinutes: r.durationMinutes,
      geometry,
      checkpoints,
      breakdown: computeRouteBreakdown(checkpoints),
      isRecommended: false,
      rank: 0,
      recommendationReason: '',
    }
  })

  const ranked = rankRoutes(rawRoutes)

  // Build 0–48 hour corridor heatmap slices (every 1h for smooth scrubbing)
  const allPts = ranked.flatMap((r) => r.geometry)
  const minLat = Math.min(...allPts.map((p) => p.lat)) - 1.4
  const maxLat = Math.max(...allPts.map((p) => p.lat)) + 1.4
  const minLng = Math.min(...allPts.map((p) => p.lng)) - 1.6
  const maxLng = Math.max(...allPts.map((p) => p.lng)) + 1.6

  const rows = 14
  const cols = 22
  const heatmapSlices: HeatmapSlice[] = []

  for (let hour = 0; hour <= 48; hour++) {
    const points: HeatmapPoint[] = []
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lat = minLat + (maxLat - minLat) * (r / (rows - 1))
        const lng = minLng + (maxLng - minLng) * (c / (cols - 1))
        const weather = sampleStormField(lat, lng, hour, blueprint.storms)
        const evaluated = evaluateWeatherRisk(weather, req.loadWeightLb)
        // Include moderate+ and a sparse wind layer so canvas stays crisp & fast
        if (evaluated.score > 0 || weather.windMph >= 18) {
          points.push({
            lat,
            lng,
            windMph: weather.windMph,
            rainInHr: weather.rainInHr,
            snowInHr: weather.snowInHr,
            riskLevel: evaluated.level,
            score: evaluated.score,
            dominantFactor: evaluated.dominantFactor,
          })
        }
      }
    }
    heatmapSlices.push({
      hourOffset: hour,
      timestampIso: new Date(depMs + hour * 3_600_000).toISOString(),
      points,
    })
  }

  return {
    origin,
    destination,
    departureIso: req.departureIso,
    loadWeightLb: req.loadWeightLb,
    sampleIntervalMiles: interval,
    routes: ranked,
    recommendedRouteId: ranked[0].id,
    heatmapSlices,
    fetchedAtIso: new Date().toISOString(),
    dataSource: 'preview',
    statusNotice:
      'Live backend unreachable — displaying scored preview corridor data.',
  }
}
