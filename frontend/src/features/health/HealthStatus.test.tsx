import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { HealthStatus } from './HealthStatus'

function renderWith(fetchMock: () => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(fetchMock))
  render(
    <QueryClientProvider client={new QueryClient()}>
      <HealthStatus />
    </QueryClientProvider>,
  )
}

const row = (name: string) => screen.getByText(name).parentElement

test('shows a checking state before the first answer', () => {
  renderWith(() => new Promise(() => {}))
  expect(screen.getAllByText('Checking')).toHaveLength(2)
})

test('shows both services running', async () => {
  renderWith(async () => Response.json({ status: 'UP', components: { db: { status: 'UP' } } }))
  expect(await screen.findAllByText('Running')).toHaveLength(2)
})

test('shows only the database as down on a 503 health body', async () => {
  renderWith(async () =>
    Response.json({ status: 'DOWN', components: { db: { status: 'DOWN' } } }, { status: 503 }),
  )
  await screen.findByText('Running')
  expect(row('API')).toHaveTextContent('Running')
  expect(row('Database')).toHaveTextContent('Not responding')
})

test.each([
  ['the network fails', () => Promise.reject(new TypeError('Failed to fetch'))],
  ['the dev proxy returns an empty error', async () => new Response('', { status: 502 })],
])('shows the API as down when %s', async (_name, fetchMock) => {
  renderWith(fetchMock)
  await screen.findByText('Not responding')
  expect(row('API')).toHaveTextContent('Not responding')
  expect(row('Database')).toHaveTextContent('Unknown')
})
