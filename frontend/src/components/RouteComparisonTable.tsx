import { Box, Chip, List, ListItemButton, Stack, Typography } from '@mui/material'
import { Check } from 'lucide-react'
import { RISK_COLORS, ROUTE_LINE_STYLES } from '../lib/riskColors'
import { formatDuration } from '../lib/riskEngine'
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
              gap: 0.75,
              px: 1.75,
              py: 1.25,
              borderBottom: '1px solid #E2E8F0',
              borderLeft: `3px solid ${isSelected ? lineColor : 'transparent'}`,
              '&.Mui-selected': { bgcolor: '#F8FAFC' },
              '&.Mui-selected:hover': { bgcolor: '#F1F5F9' },
            }}
          >
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
                <Box sx={{ width: 10, height: 3, bgcolor: lineColor, flexShrink: 0 }} />
                <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 11.5, fontWeight: 600 }}>
                  {route.corridorCode}
                </Typography>
                <Typography variant="body2" color="text.secondary" noWrap sx={{ fontSize: 12.5 }}>
                  {route.name}
                </Typography>
              </Stack>

              {route.isRecommended ? (
                <Chip
                  size="small"
                  icon={<Check size={11} />}
                  label="BEST"
                  sx={{
                    height: 20,
                    fontSize: 10,
                    bgcolor: '#EFF6FF',
                    color: '#1D4ED8',
                    border: '1px solid #BFDBFE',
                    '& .MuiChip-icon': { color: '#1D4ED8', ml: 0.5 },
                  }}
                />
              ) : (
                <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 10.5, color: 'text.secondary' }}>
                  #{route.rank}
                </Typography>
              )}
            </Stack>

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: '64px 78px 56px 1fr',
                gap: 0.75,
                alignItems: 'center',
                fontFamily: 'var(--font-data)',
                fontSize: 11.5,
              }}
            >
              <Typography component="span" sx={{ fontFamily: 'inherit', fontSize: 'inherit', fontWeight: 600, whiteSpace: 'nowrap' }}>
                {formatDuration(route.durationMinutes)}
              </Typography>
              <Typography component="span" sx={{ fontFamily: 'inherit', fontSize: 'inherit', color: 'text.secondary', whiteSpace: 'nowrap' }}>
                {Math.round(route.distanceMiles).toLocaleString()} mi
              </Typography>
              <Typography component="span" sx={{ fontFamily: 'inherit', fontSize: 'inherit', color: 'text.secondary', whiteSpace: 'nowrap' }}>
                {Math.round(b.peakWindMph)} mph
              </Typography>
              <Chip
                size="small"
                label={maxMeta.shortLabel}
                sx={{
                  justifySelf: 'end',
                  height: 19,
                  fontFamily: 'var(--font-data)',
                  fontSize: 9.5,
                  bgcolor: maxMeta.tintBg,
                  color: maxMeta.text,
                  border: `1px solid ${maxMeta.border}`,
                }}
              />
            </Box>

            <Box sx={{ display: 'flex', width: '100%', height: 4, bgcolor: '#E2E8F0', gap: '1px' }}>
              {segs.map((s) => (
                <Box key={s.key} sx={{ width: `${(s.miles / total) * 100}%`, height: '100%', bgcolor: s.color }} />
              ))}
            </Box>

            <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
              <Typography variant="caption" color="text.secondary" noWrap>
                {route.recommendationReason}
              </Typography>
              <Typography variant="caption" sx={{ fontFamily: 'var(--font-data)', color: 'text.secondary', flexShrink: 0 }}>
                avg {b.averageRiskScore.toFixed(2)}
              </Typography>
            </Stack>
          </ListItemButton>
        )
      })}
    </List>
  )
}
