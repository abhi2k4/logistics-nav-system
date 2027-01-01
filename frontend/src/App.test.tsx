import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import App from './App'

// Mock maplibre-gl WebGL canvas cleanly in jsdom
vi.mock('./components/CorridorMap3D', () => ({
  CorridorMap3D: () => <div data-testid="corridor-map-3d">Map Ready</div>,
}))

vi.mock('./api/client', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: { status: 'ok' } }),
    post: vi.fn().mockRejectedValue(new Error('501 stub')),
  },
}))

describe('App', () => {
  it('renders the dispatch workspace and loads initial routes via TanStack Query', async () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    render(
      <QueryClientProvider client={qc}>
        <App />
      </QueryClientProvider>,
    )
    expect(screen.getByText('Weather-Aware Truck Routing')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByText('API Connected')).toBeInTheDocument()
    })
    await waitFor(() => {
      expect(screen.getByTestId('corridor-map-3d')).toBeInTheDocument()
    })
  })
})
