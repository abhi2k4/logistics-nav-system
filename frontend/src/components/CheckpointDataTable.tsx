import { useState } from 'react'
import { describeCheckpointAction } from '../lib/driverAdvice'
import { RISK_COLORS } from '../lib/riskColors'
import { formatEtaTime } from '../lib/riskEngine'
import type { RouteOption } from '../types/routing'

interface CheckpointDataTableProps {
  route: RouteOption
  loadWeightLb: number
  activeCheckpointIndex: number | null
  onSelectCheckpoint: (index: number, etaHour: number) => void
}

/**
 * Dense industrial checkpoint data table (.kiro §5.3: weather data tables, not cards).
 * Defaults to highlighting hazard checkpoints so a driver scans trouble spots in 2 seconds.
 */
export function CheckpointDataTable({
  route,
  loadWeightLb,
  activeCheckpointIndex,
  onSelectCheckpoint,
}: CheckpointDataTableProps) {
  const [filterMode, setFilterMode] = useState<'hazards' | 'all'>('hazards')

  const hazardCps = route.checkpoints.filter((c) => c.risk.score >= 1)
  const visibleCps =
    filterMode === 'hazards' && hazardCps.length > 0
      ? hazardCps
      : route.checkpoints

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
      {/* Table Header Controls */}
      <div
        style={{
          padding: '8px 14px',
          background: '#f8fafc',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <span className="font-data" style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--ink-muted)', letterSpacing: '0.05em' }}>
          CHECKPOINTS ({visibleCps.length}/{route.checkpoints.length})
        </span>
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            type="button"
            onClick={() => setFilterMode('hazards')}
            style={{
              height: 22,
              padding: '0 7px',
              border: filterMode === 'hazards' ? '1px solid #0f172a' : '1px solid var(--border)',
              borderRadius: 2,
              background: filterMode === 'hazards' ? '#0f172a' : '#ffffff',
              color: filterMode === 'hazards' ? '#ffffff' : 'var(--ink-secondary)',
              fontSize: 10.5,
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            Hazards ({hazardCps.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            style={{
              height: 22,
              padding: '0 7px',
              border: filterMode === 'all' ? '1px solid #0f172a' : '1px solid var(--border)',
              borderRadius: 2,
              background: filterMode === 'all' ? '#0f172a' : '#ffffff',
              color: filterMode === 'all' ? '#ffffff' : 'var(--ink-secondary)',
              fontSize: 10.5,
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            All
          </button>
        </div>
      </div>

      {/* Column Labels */}
      <div
        className="font-data"
        style={{
          display: 'grid',
          gridTemplateColumns: '48px 1fr 56px 52px',
          gap: 6,
          padding: '5px 14px',
          fontSize: 9.5,
          color: 'var(--ink-muted)',
          borderBottom: '1px solid var(--border)',
          background: '#ffffff',
        }}
      >
        <span>MILE</span>
        <span>LOCATION / ETA</span>
        <span style={{ textAlign: 'right' }}>WIND</span>
        <span style={{ textAlign: 'right' }}>RISK</span>
      </div>

      {/* Scrollable Data Rows */}
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {hazardCps.length === 0 && filterMode === 'hazards' ? (
          <div style={{ padding: '14px', fontSize: 12, color: '#166534', background: '#f0fdf4' }}>
            All {route.checkpoints.length} checkpoints are Low risk. Switch to <strong>All</strong> to inspect individual mileposts.
          </div>
        ) : (
          visibleCps.map((cp) => {
            const rc = RISK_COLORS[cp.risk.level]
            const isActive = cp.index === activeCheckpointIndex
            return (
              <button
                key={cp.index}
                type="button"
                onClick={() => onSelectCheckpoint(cp.index, Math.min(48, Math.round(cp.etaOffsetHours)))}
                title={describeCheckpointAction(cp, loadWeightLb)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  display: 'grid',
                  gridTemplateColumns: '48px 1fr 56px 52px',
                  gap: 6,
                  alignItems: 'center',
                  padding: '8px 14px',
                  border: 'none',
                  borderBottom: '1px solid #f1f5f9',
                  borderLeft: `3px solid ${isActive ? '#0f172a' : 'transparent'}`,
                  background: isActive ? '#f1f5f9' : '#ffffff',
                  cursor: 'pointer',
                }}
              >
                <span className="font-data" style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--ink-primary)' }}>
                  {cp.mileMarker}
                </span>
                <span style={{ minWidth: 0 }}>
                  <span
                    style={{
                      display: 'block',
                      fontSize: 12,
                      fontWeight: 500,
                      color: 'var(--ink-primary)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {cp.locationLabel}
                  </span>
                  <span className="font-data" style={{ display: 'block', fontSize: 10, color: 'var(--ink-muted)' }}>
                    {formatEtaTime(cp.etaIso)}
                    {cp.risk.loadEscalated ? ' · LOAD RULE' : ''}
                  </span>
                </span>
                <span className="font-data" style={{ textAlign: 'right', fontSize: 11.5, color: 'var(--ink-secondary)' }}>
                  {Math.round(cp.weather.windMph)} mph
                </span>
                <span style={{ textAlign: 'right' }}>
                  <span
                    className="font-data"
                    style={{
                      display: 'inline-block',
                      fontSize: 9.5,
                      fontWeight: 600,
                      padding: '1px 5px',
                      borderRadius: 2,
                      background: rc.tintBg,
                      color: rc.text,
                      border: `1px solid ${rc.border}`,
                    }}
                  >
                    {rc.shortLabel}
                  </span>
                </span>
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}
