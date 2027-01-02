import { useEffect, useRef, useState } from 'react'

const COUNTDOWN_START = 32

/**
 * Tracks whether the backend is asleep and drives a visible countdown.
 *
 * Rules:
 * - Counter starts at COUNTDOWN_START (32) the moment backendStatus is not 'connected'.
 * - Ticks down by 1 every second.
 * - At 0: reloads the page so the health probe re-fires against the now-awake Render dyno.
 * - If backendStatus switches to 'connected' before 0: counter is cleared immediately.
 * - If the page is already at 0 and the backend is still offline after reload, the counter
 *   restarts — giving the user visibility that another attempt is in progress.
 */
export function useBackendWakeMonitor(
  backendStatus: 'checking' | 'connected' | 'offline',
): number | null {
  const [countdown, setCountdown] = useState<number | null>(null)
  // Ref to prevent the interval closure from capturing stale status
  const statusRef = useRef(backendStatus)
  statusRef.current = backendStatus

  useEffect(() => {
    // Backend just connected — clear any running countdown immediately
    if (backendStatus === 'connected') {
      setCountdown(null)
      return
    }

    // Backend is asleep/checking — start the countdown
    setCountdown(COUNTDOWN_START)

    const id = window.setInterval(() => {
      // Check live ref so we don't need to re-register the interval on status change
      if (statusRef.current === 'connected') {
        setCountdown(null)
        window.clearInterval(id)
        return
      }

      setCountdown((prev) => {
        if (prev === null) return null
        if (prev <= 1) {
          // Reload fires on next microtask so state update can commit first
          window.clearInterval(id)
          window.setTimeout(() => window.location.reload(), 0)
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => window.clearInterval(id)
  }, [backendStatus]) // re-run only when status actually changes

  return countdown
}
