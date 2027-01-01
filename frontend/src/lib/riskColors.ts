import type { RiskLevel } from '../types/routing'

/**
 * Single canonical color and intensity mapping per .kiro/steering/spotter-dev-standards.md §4.2–§4.4.
 * Never inline risk or route hex colors inside component files.
 */
export const RISK_COLORS: Record<
  RiskLevel,
  {
    solid: string
    tintBg: string
    border: string
    text: string
    label: string
    shortLabel: string
    intensity: number
    description: string
  }
> = {
  low: {
    solid: '#22C55E',
    tintBg: '#F0FDF4',
    border: '#BBF7D0',
    text: '#166534',
    label: 'Low',
    shortLabel: 'LOW',
    intensity: 0.2,
    description: 'Normal freight conditions',
  },
  moderate: {
    solid: '#EAB308',
    tintBg: '#FEFCE8',
    border: '#FEF08A',
    text: '#854D0E',
    label: 'Moderate',
    shortLabel: 'MOD',
    intensity: 0.4,
    description: 'Monitor speed and crosswinds',
  },
  high: {
    solid: '#F97316',
    tintBg: '#FFF7ED',
    border: '#FED7AA',
    text: '#9A3412',
    label: 'High',
    shortLabel: 'HIGH',
    intensity: 0.6,
    description: 'Elevated hazard — slow down or detour',
  },
  severe: {
    solid: '#EF4444',
    tintBg: '#FEF2F2',
    border: '#FECACA',
    text: '#991B1B',
    label: 'Severe',
    shortLabel: 'SEV',
    intensity: 0.8,
    description: 'Dangerous for heavy commercial loads',
  },
  no_travel: {
    solid: '#7C3AED',
    tintBg: '#F5F3FF',
    border: '#DDD6FE',
    text: '#5B21B6',
    label: 'No Travel',
    shortLabel: 'STOP',
    intensity: 1.0,
    description: 'Hold or reroute — exceeds safe limit',
  },
  unknown: {
    solid: '#6B7280',
    tintBg: '#F3F4F6',
    border: '#E5E7EB',
    text: '#374151',
    label: 'Unknown',
    shortLabel: 'N/A',
    intensity: 0.1,
    description: 'Weather reading unavailable at checkpoint',
  },
}

/**
 * Route polyline visual hierarchy per .kiro §4.2:
 * - Recommended route: weight 5, saturated blue
 * - Selected (non-recommended): weight 4, teal
 * - Non-selected alternates: weight 3, muted slate
 */
export const ROUTE_LINE_STYLES = {
  recommended: {
    color: '#2563EB',
    weight: 5,
    opacity: 0.96,
  },
  selectedAlt: {
    color: '#0D9488',
    weight: 4,
    opacity: 0.94,
  },
  unselected: {
    color: '#94A3B8',
    weight: 3,
    opacity: 0.72,
  },
} as const
