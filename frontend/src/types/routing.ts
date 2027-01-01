export type RiskLevel =
  | 'low'
  | 'moderate'
  | 'high'
  | 'severe'
  | 'no_travel'
  | 'unknown'

export type SampleIntervalMiles = 10 | 25 | 50

export type WeatherConditionKind = 'clear' | 'wind' | 'rain' | 'snow'

export type DataSourceMode = 'live' | 'preview'

export interface LatLng {
  lat: number
  lng: number
}

export interface FreightHub {
  id: string
  city: string
  state: string
  label: string
  lat: number
  lng: number
}

export interface WeatherSample {
  windMph: number
  rainInHr: number
  snowInHr: number
  temperatureF: number
}

export interface EvaluatedRisk {
  level: RiskLevel
  baseLevel: RiskLevel
  score: number
  windLevel: RiskLevel
  rainLevel: RiskLevel
  snowLevel: RiskLevel
  dominantFactor: WeatherConditionKind
  loadEscalated: boolean
  escalationReason: string | null
  highProfileAdvisory?: string | null
}

export interface Checkpoint {
  index: number
  mileMarker: number
  lat: number
  lng: number
  etaIso: string
  etaOffsetHours: number
  segmentMiles: number
  locationLabel: string
  weather: WeatherSample
  risk: EvaluatedRisk
}

export interface RouteBreakdown {
  lowMiles: number
  moderateMiles: number
  highMiles: number
  severeMiles: number
  noTravelMiles: number
  averageRiskScore: number
  maxRiskLevel: RiskLevel
  peakWindMph: number
  peakRainInHr: number
  peakSnowInHr: number
  dominantWeather: WeatherConditionKind
  highProfileAdvisoryCount?: number
}

export interface RouteOption {
  id: string
  name: string
  corridorCode: string
  viaSummary: string
  distanceMiles: number
  durationMinutes: number
  geometry: LatLng[]
  checkpoints: Checkpoint[]
  breakdown: RouteBreakdown
  isRecommended: boolean
  rank: number
  recommendationReason: string
}

export interface HeatmapPoint {
  lat: number
  lng: number
  windMph: number
  rainInHr: number
  snowInHr: number
  riskLevel: RiskLevel
  score: number
  dominantFactor: WeatherConditionKind
}

export interface HeatmapSlice {
  hourOffset: number
  timestampIso: string
  points: HeatmapPoint[]
}

export interface PlanRequest {
  origin: string
  destination: string
  departureIso: string
  loadWeightLb: number
  truckLengthFt: number
  sampleIntervalMiles: SampleIntervalMiles
}

export interface PlanResponse {
  origin: FreightHub
  destination: FreightHub
  departureIso: string
  loadWeightLb: number
  truckLengthFt?: number
  sampleIntervalMiles: SampleIntervalMiles
  routes: RouteOption[]
  recommendedRouteId: string
  heatmapSlices: HeatmapSlice[]
  fetchedAtIso?: string
  dataSource: DataSourceMode
  statusNotice?: string
}

export interface CorridorPreset {
  id: string
  origin: string
  destination: string
  code: string
  distanceLabel: string
  tagline: string
  defaultLoadLb: number
  weatherKind: WeatherConditionKind
  imageKey: 'plains' | 'snow' | 'rain' | 'wind'
}
