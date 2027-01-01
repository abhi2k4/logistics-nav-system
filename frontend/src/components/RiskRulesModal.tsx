import {
  Box,
  Chip,
  Divider,
  Drawer,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import { X } from 'lucide-react'
import { RISK_COLORS } from '../lib/riskColors'

interface RiskRulesModalProps {
  open: boolean
  loadWeightLb: number
  onClose: () => void
}

export function RiskRulesModal({ open, loadWeightLb, onClose }: RiskRulesModalProps) {
  const isOver30k = loadWeightLb > 30_000
  const isOver40k = loadWeightLb > 40_000

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{ paper: { sx: { width: { xs: '100vw', sm: 480 }, p: 3 } } }}
    >
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', pb: 2 }}>
        <Box>
          <Typography variant="overline" sx={{ fontFamily: 'var(--font-data)', color: 'text.secondary', letterSpacing: '0.08em' }}>
            Spotter Assessment Spec
          </Typography>
          <Typography variant="h6">Risk &amp; Load Rules Matrix</Typography>
        </Box>
        <IconButton onClick={onClose} aria-label="Close risk rules" size="small" sx={{ border: '1px solid #E2E8F0', borderRadius: 1 }}>
          <X size={16} />
        </IconButton>
      </Stack>

      <Divider sx={{ mb: 2.5 }} />

      <Stack spacing={3}>
        <Box>
          <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1 }}>
            Checkpoint Weather Thresholds
          </Typography>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: '#F8FAFC' }}>
                  <TableCell sx={{ fontWeight: 600 }}>Factor</TableCell>
                  <TableCell sx={{ color: RISK_COLORS.low.text }}>Low</TableCell>
                  <TableCell sx={{ color: RISK_COLORS.moderate.text }}>Mod</TableCell>
                  <TableCell sx={{ color: RISK_COLORS.high.text }}>High</TableCell>
                  <TableCell sx={{ color: RISK_COLORS.severe.text }}>Severe</TableCell>
                  <TableCell sx={{ color: RISK_COLORS.no_travel.text }}>Stop</TableCell>
                </TableRow>
              </TableHead>
              <TableBody sx={{ '& td': { fontFamily: 'var(--font-data)', fontSize: 11.5 } }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600 }}>Wind</TableCell>
                  <TableCell>&lt;25</TableCell>
                  <TableCell>25–34</TableCell>
                  <TableCell>35–44</TableCell>
                  <TableCell>45–54</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>≥55 mph</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600 }}>Rain</TableCell>
                  <TableCell>&lt;0.10</TableCell>
                  <TableCell>0.10–0.25</TableCell>
                  <TableCell>0.25–0.50</TableCell>
                  <TableCell>0.50–1.00</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>&gt;1.00"/h</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600 }}>Snow</TableCell>
                  <TableCell>&lt;0.5</TableCell>
                  <TableCell>0.5–1.0</TableCell>
                  <TableCell>1.0–2.0</TableCell>
                  <TableCell>2.0–3.0</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>&gt;3.0"/h</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </TableContainer>
        </Box>

        <Box>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
              Load Weight Escalation Rules
            </Typography>
            <Chip
              size="small"
              label={`Active: ${loadWeightLb.toLocaleString()} lb`}
              sx={{ fontFamily: 'var(--font-data)', fontSize: 11, bgcolor: '#EFF6FF', color: '#1D4ED8' }}
            />
          </Stack>
          <Stack spacing={1}>
            {[
              { rule: '≥55 mph wind → No Travel', sub: 'Applies to any load weight.', active: true },
              {
                rule: '45–54 mph + >30,000 lb → No Travel',
                sub: isOver30k ? 'Triggered by your current load weight.' : 'Inactive below 30,001 lb.',
                active: isOver30k,
              },
              {
                rule: '35–44 mph + >40,000 lb → Severe',
                sub: isOver40k ? 'Triggered by your current load weight.' : 'Inactive below 40,001 lb.',
                active: isOver40k,
              },
            ].map((item) => (
              <Paper
                key={item.rule}
                variant="outlined"
                sx={{ p: 1.5, borderColor: item.active ? '#0F172A' : '#E2E8F0', bgcolor: item.active ? '#F8FAFC' : '#FFFFFF' }}
              >
                <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <Box>
                    <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 12, fontWeight: 600 }}>
                      {item.rule}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {item.sub}
                    </Typography>
                  </Box>
                  <Chip
                    size="small"
                    label={item.active ? 'ACTIVE' : 'STANDBY'}
                    sx={{
                      height: 20,
                      fontFamily: 'var(--font-data)',
                      fontSize: 10,
                      bgcolor: item.active ? '#0F172A' : '#F1F5F9',
                      color: item.active ? '#FFFFFF' : '#64748B',
                    }}
                  />
                </Stack>
              </Paper>
            ))}
          </Stack>
        </Box>

        <Box>
          <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1 }}>
            Route Recommendation Priority
          </Typography>
          <Box component="ol" sx={{ m: 0, pl: 2.5, fontSize: 13, color: 'text.secondary', lineHeight: 1.8 }}>
            <li><strong>Fewest No Travel miles</strong> (hard safety gate)</li>
            <li><strong>Fewest Severe miles</strong></li>
            <li><strong>Fewest High miles</strong></li>
            <li><strong>Lowest average risk score</strong> across checkpoints</li>
            <li><strong>Shortest travel time</strong></li>
          </Box>
        </Box>
      </Stack>
    </Drawer>
  )
}
