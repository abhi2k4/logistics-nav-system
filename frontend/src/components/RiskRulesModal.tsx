import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { RISK_COLORS } from '../lib/riskColors'

interface RiskRulesModalProps {
  open: boolean
  loadWeightLb: number
  onClose: () => void
}

export function RiskRulesModal({
  open,
  loadWeightLb,
  onClose,
}: RiskRulesModalProps) {
  const isOver30k = loadWeightLb > 30_000
  const isOver40k = loadWeightLb > 40_000

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(17, 19, 21, 0.36)',
              zIndex: 1200,
            }}
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Weather risk and load rules"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 36 }}
            style={{
              position: 'fixed',
              top: 0,
              right: 0,
              bottom: 0,
              width: 'min(480px, 100vw)',
              background: '#FFFFFF',
              borderLeft: '1px solid var(--border)',
              zIndex: 1201,
              display: 'flex',
              flexDirection: 'column',
              padding: '24px 28px',
              overflowY: 'auto',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingBottom: 16,
                borderBottom: '1px solid var(--border)',
                marginBottom: 20,
              }}
            >
              <div>
                <p
                  className="font-mono"
                  style={{
                    fontSize: 10.5,
                    color: 'var(--ink-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                  }}
                >
                  Spotter Assessment Spec
                </p>
                <h2
                  className="font-display"
                  style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', marginTop: 2 }}
                >
                  Risk &amp; Load Rules Matrix
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close risk rules"
                style={{
                  width: 32,
                  height: 32,
                  border: '1px solid var(--border)',
                  background: '#f8fafc',
                  borderRadius: 'var(--radius-sm)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={15} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
              <section>
                <h3 style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 10 }}>
                  Checkpoint Weather Thresholds
                </h3>
                <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}>
                  <table
                    style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      fontSize: 11.5,
                      textAlign: 'left',
                    }}
                  >
                    <thead>
                      <tr style={{ background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border)' }}>
                        <th style={{ padding: '8px 10px', fontWeight: 600 }}>Factor</th>
                        <th style={{ padding: '8px 8px', color: RISK_COLORS.low.text }}>Low</th>
                        <th style={{ padding: '8px 8px', color: RISK_COLORS.moderate.text }}>Mod</th>
                        <th style={{ padding: '8px 8px', color: RISK_COLORS.high.text }}>High</th>
                        <th style={{ padding: '8px 8px', color: RISK_COLORS.severe.text }}>Severe</th>
                        <th style={{ padding: '8px 8px', color: RISK_COLORS.no_travel.text }}>Stop</th>
                      </tr>
                    </thead>
                    <tbody className="font-mono">
                      <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '8px 10px', fontWeight: 600 }}>Wind</td>
                        <td style={{ padding: '8px 8px' }}>&lt;25</td>
                        <td style={{ padding: '8px 8px' }}>25–34</td>
                        <td style={{ padding: '8px 8px' }}>35–44</td>
                        <td style={{ padding: '8px 8px' }}>45–54</td>
                        <td style={{ padding: '8px 8px', fontWeight: 600 }}>≥55 mph</td>
                      </tr>
                      <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '8px 10px', fontWeight: 600 }}>Rain</td>
                        <td style={{ padding: '8px 8px' }}>&lt;0.10</td>
                        <td style={{ padding: '8px 8px' }}>0.10–0.25</td>
                        <td style={{ padding: '8px 8px' }}>0.25–0.50</td>
                        <td style={{ padding: '8px 8px' }}>0.50–1.00</td>
                        <td style={{ padding: '8px 8px', fontWeight: 600 }}>&gt;1.00"/h</td>
                      </tr>
                      <tr>
                        <td style={{ padding: '8px 10px', fontWeight: 600 }}>Snow</td>
                        <td style={{ padding: '8px 8px' }}>&lt;0.5</td>
                        <td style={{ padding: '8px 8px' }}>0.5–1.0</td>
                        <td style={{ padding: '8px 8px' }}>1.0–2.0</td>
                        <td style={{ padding: '8px 8px' }}>2.0–3.0</td>
                        <td style={{ padding: '8px 8px', fontWeight: 600 }}>&gt;3.0"/h</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              <section>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <h3 style={{ fontSize: 12.5, fontWeight: 600 }}>
                    Load Weight Escalation Rules
                  </h3>
                  <span className="font-data" style={{ fontSize: 11, color: 'var(--accent-blue)', fontWeight: 600 }}>
                    Active: {loadWeightLb.toLocaleString()} lb
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {[
                    {
                      rule: '≥55 mph wind → No Travel',
                      sub: 'Applies to any load weight.',
                      active: true,
                    },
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
                    <div
                      key={item.rule}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-sm)',
                        border: item.active
                          ? '1px solid var(--ink-primary)'
                          : '1px solid var(--border)',
                        background: item.active ? '#f8fafc' : '#FFFFFF',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                      }}
                    >
                      <div>
                        <div className="font-mono" style={{ fontSize: 12, fontWeight: 600 }}>
                          {item.rule}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)', marginTop: 2 }}>
                          {item.sub}
                        </div>
                      </div>
                      <span
                        className="font-mono"
                        style={{
                          fontSize: 10,
                          fontWeight: 600,
                          textTransform: 'uppercase',
                          padding: '2px 6px',
                          borderRadius: 2,
                          background: item.active ? 'var(--bg-dark)' : 'var(--bg-app)',
                          color: item.active ? 'var(--ink-inverse)' : 'var(--ink-muted)',
                        }}
                      >
                        {item.active ? 'Active' : 'Standby'}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <h3 style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 8 }}>
                  Route Recommendation Priority
                </h3>
                <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--ink-secondary)', lineHeight: 1.75 }}>
                  <li><strong>Fewest No Travel miles</strong> (hard safety gate)</li>
                  <li><strong>Fewest Severe miles</strong></li>
                  <li><strong>Fewest High miles</strong></li>
                  <li><strong>Lowest average risk score</strong> across checkpoints</li>
                  <li><strong>Shortest travel time</strong></li>
                </ol>
              </section>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}
