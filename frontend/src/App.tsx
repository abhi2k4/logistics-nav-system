import { useEffect, useState } from 'react'
import apiClient from './api/client'
import './App.css'

type BackendStatus = 'loading' | 'connected' | 'error'

function App() {
  const [status, setStatus] = useState<BackendStatus>('loading')

  useEffect(() => {
    apiClient
      .get<{ status: string }>('/health/')
      .then((res) => {
        if (res.data.status === 'ok') {
          setStatus('connected')
        } else {
          setStatus('error')
        }
      })
      .catch(() => setStatus('error'))
  }, [])

  return (
    <div className="app">
      <h1>Weather-Aware Truck Routing</h1>

      {status === 'loading' && (
        <p className="status status--loading">Checking backend…</p>
      )}
      {status === 'connected' && (
        <p className="status status--ok">Backend connected ✓</p>
      )}
      {status === 'error' && (
        <p className="status status--error">
          Backend unreachable — make sure Django is running on port 8000.
        </p>
      )}
    </div>
  )
}

export default App
