import { Box, Chip, List, ListItemButton, Stack, Typography } from '@mui/material'
import { Check } from 'lucide-react'
import { getRouteCompleteness } from '../lib/driverAdvice'
import { RISK_COLORS, ROUTE_LINE_STYLES } from '../lib/riskColors'
import { formatDuration, formatEtaTime } from '../lib/riskEngine'
import type { RouteOption } from '../types/routing'

interface RouteComparisonTableProps {
  routes: RouteOption[]
  selectedRouteId: string
  onSelectRoute: (routeId: string) => void
}

export function RouteComparisonTable({
  routes,
  selectedRouteId,
  onSelectRoute,
}: RouteComparisonTableProps) {
  return (
    <List disablePadding sx={{ borderTop: '1px solid #E2E8F0' }}>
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
        const completeness = getRouteCompleteness(route)
        const finalCp = route.checkpoints[route.checkpoints.length - 1]
        const hasNoTravel = b.noTravelMiles > 0

        const segs = [
          { key: 'low', miles: b.lowMiles, color: RISK_COLORS.low.solid },
          { key: 'mod', miles: b.moderateMiles, color: RISK_COLORS.moderate.solid },
          { key: 'high', miles: b.highMiles, color: RISK_COLORS.high.solid },
          { key: 'sev', miles: b.severeMiles, color: RISK_COLORS.severe.solid },
          { key: 'no', miles: b.noTravelMiles, color: RISK_COLORS.no_travel.solid },
        ].filter((s) => s.miles > 0)

        return (
          <ListItemButton
            key={route.id}
            selected={isSelected}
            onClick={() => onSelectRoute(route.id)}
            sx={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'stretch',
              gap: 0.65,
              px: 1.75,
              py: 1.15,
              borderBottom: '1px solid #E2E8F0',
              borderLeft: `3px solid ${isSelected ? lineColor : 'transparent'}`,
              '&.Mui-selected': { bgcolor: '#F8FAFC' },
              '&.Mui-selected:hover': { bgcolor: '#F1F5F9' },
            }}
          >
            {/* Header row */}
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
                <Box sx={{ width: 10, height: 3, bgcolor: lineColor, flexShrink: 0 }} />
                <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 11.5, fontWeight: 600 }}>
                  {route.corridorCode}
                </Typography>
                <Typography variant="body2" color="text.secondary" noWrap sx={{ fontSize: 12 }}>
                  {route.name}
                </Typography>
              </Stack>

              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexShrink: 0 }}>
                {hasNoTravel && (
                  <Chip
                    size="small"
                    label="NO TRAVEL"
                    sx={{
                      height: 18,
                      fontFamily: 'var(--font-data)',
                      fontSize: 9,
                      bgcolor: RISK_COLORS.no_travel.tintBg,
                      color: RISK_COLORS.no_travel.text,
                      border: `1px solid ${RISK_COLORS.no_travel.border}`,
                    }}
                  />
                )}
                {route.isRecommended ? (
                  <Chip
                    size="small"
                    icon={<Check size={10} />}
                    label="BEST"
                    sx={{
                      height: 19,
                      fontSize: 9.5,
                      bgcolor: '#EFF6FF',
                      color: '#1D4ED8',
                      border: '1px solid #BFDBFE',
                      '& .MuiChip-icon': { color: '#1D4ED8', ml: 0.4 },
                    }}
                  />
                ) : (
                  <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 10.5, color: 'text.secondary' }}>
                    #{route.rank}
                  </Typography>
                )}
              </Stack>
            </Stack>

            {/* Primary metrics + ETA */}
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: '60px 72px 54px 1fr',
                gap: 0.5,
                alignItems: 'center',
                fontFamily: 'var(--font-data)',
                fontSize: 11,
              }}
            >
              <Typography component="span" sx={{ fontFamily: 'inherit', fontSize: 'inherit', fontWeight: 600, whiteSpace: 'nowrap' }}>
                {formatDuration(route.durationMinutes)}
              </Typography>
              <Typography component="span" sx={{ fontFamily: 'inherit', fontSize: 'inherit', color: 'text.secondary', whiteSpace: 'nowrap' }}>
                {Math.round(route.distanceMiles).toLocaleString()} mi
              </Typography>
              <Typography component="span" sx={{ fontFamily: 'inherit', fontSize: 'inherit', color: 'text.secondary', whiteSpace: 'nowrap' }}>
                avg {b.averageRiskScore.toFixed(2)}
              </Typography>
              <Chip
                size="small"
                label={maxMeta.shortLabel}
                sx={{
                  justifySelf: 'end',
                  height: 18,
                  fontFamily: 'var(--font-data)',
                  fontSize: 9,
                  bgcolor: maxMeta.tintBg,
                  color: maxMeta.text,
                  border: `1px solid ${maxMeta.border}`,
                }}
              />
            </Box>

            {/* Proportional risk bar */}
            <Box sx={{ display: 'flex', width: '100%', height: 4, bgcolor: '#E2E8F0', gap: '1px' }}>
              {segs.map((s) => (
                <Box key={s.key} sx={{ width: `${(s.miles / total) * 100}%`, height: '100%', bgcolor: s.color }} />
              ))}
            </Box>

            {/* Explicit miles by risk + ETA + completeness */}
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
              <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 9.5, color: 'text.secondary' }}>
                L:{b.lowMiles} · M:{b.moderateMiles} · H:{b.highMiles} · S:{b.severeMiles} · NT:{b.noTravelMiles}
              </Typography>
              <Typography
                sx={{
                  fontFamily: 'var(--font-data)',
                  fontSize: 9.5,
                  color: completeness.pct < 100 ? '#9A3412' : 'text.secondary',
                }}
              >
                {finalCp ? `ETA ${formatEtaTime(finalCp.etaIso)}` : ''} · {completeness.knownCount}/{completeness.totalCount}
              </Typography>
            </Stack>

            <Typography variant="caption" color="text.secondary" noWrap sx={{ fontSize: 10.5 }}>
              {route.recommendationReason}
            </Typography>
          </ListItemButton>
        )
      })}
    </List>
  )
}
