import { Check } from 'lucide-react'
import { RISK_COLORS, ROUTE_LINE_STYLES } from '../lib/riskColors'
import { formatDuration } from '../lib/riskEngine'
import type { RouteOption } from '../types/routing'

interface RouteComparisonTableProps {
  routes: RouteOption[]
  selectedRouteId: string
  onSelectRoute: (routeId: string) => void
}

/**
 * Dense industrial route comparison table (zero rounded card soup, per .kiro §5.3).
 */
export function RouteComparisonTable({
  routes,
  selectedRouteId,
  onSelectRoute,
}: RouteComparisonTableProps) {
  return (
    <div style={{ borderTop: '1px solid var(--border)' }}>
      {routes.map((route) => {
        const isSelected = route.id === selectedRouteId
        const b = route.breakdown
        const total = Math.max(1, route.distanceMiles)
        const lineColor = route.isRecommended
          ? ROUTE_LINE_STYLES.recommended.color
          : isSelected
            ? ROUTE_LINE_STYLES.selectedAlt.color
            : ROUTE_LINE_STYLES.unselected.color
        const maxMeta = RISK_COLORS[b.maxRiskLevel]

        const segs = [
          { key: 'low', miles: b.lowMiles, color: RISK_COLORS.low.solid },
          { key: 'mod', miles: b.moderateMiles, color: RISK_COLORS.moderate.solid },
          { key: 'high', miles: b.highMiles, color: RISK_COLORS.high.solid },
          { key: 'sev', miles: b.severeMiles, color: RISK_COLORS.severe.solid },
          { key: 'no', miles: b.noTravelMiles, color: RISK_COLORS.no_travel.solid },
        ].filter((s) => s.miles > 0)

        return (
          <button
            key={route.id}
            type="button"
            onClick={() => onSelectRoute(route.id)}
            style={{
              width: '100%',
              textAlign: 'left',
              padding: '11px 14px',
              background: isSelected ? '#f8fafc' : '#ffffff',
              border: 'none',
              borderBottom: '1px solid var(--border)',
              borderLeft: `3px solid ${isSelected ? lineColor : 'transparent'}`,
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              transition: 'background 0.12s ease',
            }}
          >
            {/* Row 1: Route Identifier + Status */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                <span
                  style={{
                    width: 10,
                    height: 3,
                    background: lineColor,
                    flexShrink: 0,
                  }}
                />
                <span className="font-data" style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--ink-primary)' }}>
                  {route.corridorCode}
                </span>
                <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {route.name}
                </span>
              </div>

              {route.isRecommended ? (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                    fontSize: 10,
                    fontWeight: 600,
                    padding: '1px 6px',
                    borderRadius: 2,
                    background: '#eff6ff',
                    color: '#1d4ed8',
                    border: '1px solid #bfdbfe',
                    flexShrink: 0,
                  }}
                >
                  <Check size={10} strokeWidth={2.5} />
                  BEST
                </span>
              ) : (
                <span className="font-data" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                  #{route.rank}
                </span>
              )}
            </div>

            {/* Row 2: Tabular Data Metrics */}
            <div
              className="font-data"
              style={{
                display: 'grid',
                gridTemplateColumns: '64px 68px 54px 1fr',
                gap: 6,
                fontSize: 11.5,
                alignItems: 'center',
              }}
            >
              <span style={{ fontWeight: 600, color: 'var(--ink-primary)' }}>
                {formatDuration(route.durationMinutes)}
              </span>
              <span style={{ color: 'var(--ink-secondary)' }}>
                {route.distanceMiles.toLocaleString()} mi
              </span>
              <span style={{ color: 'var(--ink-secondary)' }}>
                {Math.round(b.peakWindMph)} mph
              </span>
              <span
                style={{
                  justifySelf: 'end',
                  fontSize: 10,
                  fontWeight: 600,
                  padding: '1px 5px',
                  borderRadius: 2,
                  background: maxMeta.tintBg,
                  color: maxMeta.text,
                  border: `1px solid ${maxMeta.border}`,
                }}
              >
                {maxMeta.shortLabel}
              </span>
            </div>

            {/* Row 3: Proportional Risk Exposure Strip */}
            <div style={{ display: 'flex', width: '100%', height: 4, background: '#e2e8f0', gap: 1 }}>
              {segs.map((s) => (
                <div
                  key={s.key}
                  style={{
                    width: `${(s.miles / total) * 100}%`,
                    height: '100%',
                    background: s.color,
                  }}
                />
              ))}
            </div>

            {/* Row 4: Concrete numeric summary line */}
            <div style={{ fontSize: 11, color: 'var(--ink-secondary)', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {route.recommendationReason}
              </span>
              <span className="font-data" style={{ fontSize: 10.5, color: 'var(--ink-muted)', flexShrink: 0 }}>
                avg {b.averageRiskScore.toFixed(2)}
              </span>
            </div>
          </button>
        )
      })}
    </div>
  )
}
