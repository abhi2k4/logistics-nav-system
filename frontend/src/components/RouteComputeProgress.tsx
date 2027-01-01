import { Box, LinearProgress, Stack, Typography } from '@mui/material'
import { Check, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'

const STAGES = [
  'Geocoding origin & destination',
  'Requesting 3 corridor alternatives',
  'Sampling checkpoints along ETA',
  'Reading 48h wind, rain & snow forecast',
  'Applying load-weight risk overrides',
]

export function RouteComputeProgress({ intervalMiles }: { intervalMiles: number }) {
  const [step, setStep] = useState(0)

  useEffect(() => {
    const id = window.setInterval(() => {
      setStep((prev) => (prev < STAGES.length - 1 ? prev + 1 : prev))
    }, 240)
    return () => window.clearInterval(id)
  }, [])

  const progressPct = Math.round(((step + 1) / STAGES.length) * 100)

  return (
    <Box role="status" aria-live="polite" sx={{ p: 2, bgcolor: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
      <Typography sx={{ fontFamily: 'var(--font-data)', fontSize: 10.5, fontWeight: 600, color: 'text.secondary', mb: 1 }}>
        COMPUTING CORRIDOR ({intervalMiles} MI INTERVAL)
      </Typography>
      <LinearProgress variant="determinate" value={progressPct} sx={{ mb: 1.5, height: 4, borderRadius: 2 }} />
      <Stack spacing={0.75}>
        {STAGES.map((label, i) => {
          const done = i < step
          const current = i === step
          return (
            <Stack
              key={label}
              direction="row"
              sx={{
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: 12,
                color: done || current ? 'text.primary' : 'text.secondary',
                fontWeight: current ? 500 : 400,
              }}
            >
              <span>{label}</span>
              {done ? (
                <Check size={13} color="#22C55E" strokeWidth={2.5} />
              ) : current ? (
                <Loader2 size={13} color="#2563EB" className="spin" />
              ) : (
                <span className="font-data" style={{ color: '#CBD5E1' }}>–</span>
              )}
            </Stack>
          )
        })}
      </Stack>
    </Box>
  )
}
