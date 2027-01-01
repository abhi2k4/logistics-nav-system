import { render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import App from './App'

// Prevent real HTTP calls during tests
vi.mock('./api/client', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: { status: 'ok' } }),
  },
}))

describe('App', () => {
  it('renders the page heading without crashing', () => {
    render(<App />)
    expect(
      screen.getByText('Weather-Aware Truck Routing')
    ).toBeInTheDocument()
  })
})
