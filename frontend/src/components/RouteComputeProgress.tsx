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
    }, 180)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div
      style={{
        padding: '16px 14px',
        background: '#f8fafc',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
      role="status"
      aria-live="polite"
    >
      <div className="font-data" style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--ink-muted)', letterSpacing: '0.06em' }}>
        COMPUTING CORRIDOR ({intervalMiles} MI INTERVAL)
      </div>
      {STAGES.map((label, i) => {
        const done = i < step
        const current = i === step
        return (
          <div
            key={label}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 12,
              color: done || current ? 'var(--ink-primary)' : 'var(--ink-muted)',
              fontWeight: current ? 500 : 400,
            }}
          >
            <span>{label}</span>
            {done ? (
              <Check size={13} color="#22C55E" strokeWidth={2.5} />
            ) : current ? (
              <Loader2 size={13} color="#2563EB" className="spin" />
            ) : (
              <span className="font-data" style={{ color: '#cbd5e1' }}>
                –
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}
