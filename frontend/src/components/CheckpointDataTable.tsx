import {
  Box,
  Chip,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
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

export function CheckpointDataTable({
  route,
  loadWeightLb,
  activeCheckpointIndex,
  onSelectCheckpoint,
}: CheckpointDataTableProps) {
  // Scope user's filter preference to the active route so switching routes auto-resets cleanly
  const [filterChoice, setFilterChoice] = useState<{ routeId: string; mode: 'hazards' | 'all' } | null>(null)
  const hazardCps = route.checkpoints.filter((c) => c.risk.score >= 1)
  const filterMode: 'hazards' | 'all' =
    filterChoice && filterChoice.routeId === route.id
      ? filterChoice.mode
      : hazardCps.length > 0
        ? 'hazards'
        : 'all'
  const setFilterMode = (mode: 'hazards' | 'all') =>
    setFilterChoice({ routeId: route.id, mode })

  const visibleCps =
    filterMode === 'hazards' && hazardCps.length > 0
      ? hazardCps
      : route.checkpoints

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
      <Stack
        direction="row"
        sx={{
          justifyContent: 'space-between',
          alignItems: 'center',
          px: 1.75,
          py: 0.9,
          bgcolor: '#F8FAFC',
          borderBottom: '1px solid #E2E8F0',
        }}
      >
        <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 10.5, fontWeight: 600, color: 'text.secondary' }}>
          CHECKPOINTS ({visibleCps.length}/{route.checkpoints.length})
        </Typography>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={filterMode}
          onChange={(_, val) => {
            if (val === 'hazards' || val === 'all') setFilterMode(val)
          }}
        >
          <ToggleButton value="hazards" sx={{ height: 22, px: 1, fontSize: 10.5 }}>
            Hazards ({hazardCps.length})
          </ToggleButton>
          <ToggleButton value="all" sx={{ height: 22, px: 1, fontSize: 10.5 }}>
            All
          </ToggleButton>
        </ToggleButtonGroup>
      </Stack>

      <TableContainer sx={{ flex: 1, overflowY: 'auto' }}>
        {hazardCps.length === 0 && filterMode === 'hazards' ? (
          <Box sx={{ p: 1.75, fontSize: 12, color: '#166534', bgcolor: '#F0FDF4' }}>
            All {route.checkpoints.length} checkpoints are Low risk. Switch to <strong>All</strong> to inspect mileposts.
          </Box>
        ) : (
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontFamily: 'var(--font-data)', fontSize: 9.5, py: 0.6, px: 1.5, color: 'text.secondary' }}>
                  MILE
                </TableCell>
                <TableCell sx={{ fontFamily: 'var(--font-data)', fontSize: 9.5, py: 0.6, px: 0.75, color: 'text.secondary' }}>
                  LOCATION / ETA
                </TableCell>
                <TableCell align="right" sx={{ fontFamily: 'var(--font-data)', fontSize: 9.5, py: 0.6, px: 0.75, color: 'text.secondary' }}>
                  WIND
                </TableCell>
                <TableCell align="right" sx={{ fontFamily: 'var(--font-data)', fontSize: 9.5, py: 0.6, px: 1.5, color: 'text.secondary' }}>
                  RISK
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {visibleCps.map((cp) => {
                const rc = RISK_COLORS[cp.risk.level]
                const isActive = cp.index === activeCheckpointIndex
                return (
                  <TableRow
                    key={cp.index}
                    hover
                    selected={isActive}
                    onClick={() => onSelectCheckpoint(cp.index, Math.min(48, Math.round(cp.etaOffsetHours)))}
                    title={describeCheckpointAction(cp, loadWeightLb)}
                    sx={{ cursor: 'pointer', borderLeft: `3px solid ${isActive ? '#0F172A' : 'transparent'}` }}
                  >
                    <TableCell sx={{ fontFamily: 'var(--font-data)', fontSize: 11.5, fontWeight: 600, px: 1.5, py: 0.9 }}>
                      {cp.mileMarker}
                    </TableCell>
                    <TableCell sx={{ px: 0.75, py: 0.9, maxWidth: 165 }}>
                      <Typography variant="body2" noWrap sx={{ fontWeight: 500, fontSize: 12 }}>
                        {cp.locationLabel}
                      </Typography>
                      <Typography variant="caption" sx={{ fontFamily: 'var(--font-data)', fontSize: 10, color: 'text.secondary' }}>
                        {formatEtaTime(cp.etaIso)}
                        {cp.risk.loadEscalated ? ' · LOAD RULE' : ''}
                        {cp.risk.highProfileAdvisory ? ' · HIGH-PROFILE' : ''}
                      </Typography>
                    </TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'var(--font-data)', fontSize: 11.5, px: 0.75, py: 0.9, whiteSpace: 'nowrap' }}>
                      {Math.round(cp.weather.windMph)} mph
                    </TableCell>
                    <TableCell align="right" sx={{ px: 1.5, py: 0.9 }}>
                      <Chip
                        size="small"
                        label={rc.shortLabel}
                        sx={{
                          height: 19,
                          fontFamily: 'var(--font-data)',
                          fontSize: 9.5,
                          bgcolor: rc.tintBg,
                          color: rc.text,
                          border: `1px solid ${rc.border}`,
                        }}
                      />
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </TableContainer>
    </Box>
  )
}
