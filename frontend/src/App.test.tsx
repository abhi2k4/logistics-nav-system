import { ThemeProvider } from '@mui/material'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import App from './App'
import { spotterTheme } from './theme'

vi.mock('./components/TruckRig3D', () => ({
  TruckRig3D: ({ truckLengthFt, loadWeightLb }: { truckLengthFt: number; loadWeightLb: number }) => (
    <div data-testid="truck-rig-3d">
      {truckLengthFt} ft · {loadWeightLb} lb
    </div>
  ),
}))

vi.mock('./components/PreviewCorridorMap', () => ({
  PreviewCorridorMap: () => <div data-testid="preview-corridor-map">Preview Map</div>,
}))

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
  it('renders the MUI homepage on / with preview map and 3D truck rig', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <ThemeProvider theme={spotterTheme}>
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={['/']}>
            <App />
          </MemoryRouter>
        </QueryClientProvider>
      </ThemeProvider>,
    )
    expect(screen.getByText('Weather-Aware Truck Routing')).toBeInTheDocument()
    expect(screen.getByText('Know the weather risk on every mile before you roll.')).toBeInTheDocument()
    expect(screen.getByTestId('preview-corridor-map')).toBeInTheDocument()
    expect(screen.getByTestId('truck-rig-3d')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByText('API Connected')).toBeInTheDocument()
    })
  })
})
