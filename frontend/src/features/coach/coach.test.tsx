import { act, fireEvent, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { renderApp } from '../../test/renderApp'
import { useAnalysisStore } from '../analysis/analysisStore'
import type { AnalysisRequest, EngineLine } from '../analysis/engine'
import { useGameStore } from '../game/gameStore'
import { useCoachStore } from './coachStore'

const analyse = vi.hoisted(() => vi.fn<(request: AnalysisRequest) => Promise<EngineLine[]>>())
vi.mock('../analysis/stockfish', () => ({ getEngine: () => ({ analyse }) }))

const user = { id: 'u1', email: 'ada@example.com', displayName: 'Ada' }
const engineLine = (value: number, moves: string[]): EngineLine => ({ score: { kind: 'cp', value }, depth: 12, moves })

/** A backend whose coach sends exactly the chunks the test pushes. */
function startServer({ loggedIn = true, available = true, remaining = 5 } = {}) {
  const server = {
    remaining,
    bodies: [] as Record<string, unknown>[],
    refuse: null as Response | null,
    signal: undefined as AbortSignal | null | undefined,
    push: (() => {}) as (text: string) => void,
    end: () => {},
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit = {}) => {
      if (path === '/api/auth/me') return Response.json({ user: loggedIn ? user : null })
      if (path === '/api/coach') return Response.json({ available, dailyLimit: 5, remaining: server.remaining })
      if (path !== '/api/coach/answers') return Response.json({ status: 'UP' })
      server.bodies.push(JSON.parse(init.body as string))
      if (server.refuse) return server.refuse
      server.remaining--
      server.signal = init.signal
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          server.push = (text) => controller.enqueue(new TextEncoder().encode(text))
          server.end = () => controller.close()
          init.signal?.addEventListener('abort', () => controller.error(new DOMException('Stopped', 'AbortError')))
        },
      })
      return new Response(stream)
    }),
  )
  return server
}

const play = (...moves: string[]) => act(() => moves.forEach((move) => useGameStore.getState().play(move)))
const openCoach = () => fireEvent.click(screen.getByRole('button', { name: 'Coach' }))
const asked = (server: { bodies: unknown[] }, count = 1) =>
  vi.waitFor(() => expect(server.bodies).toHaveLength(count), 4000)

beforeEach(() => {
  document.cookie = 'XSRF-TOKEN=token-1'
  localStorage.clear()
  useGameStore.setState(useGameStore.getInitialState(), true)
  useAnalysisStore.setState(useAnalysisStore.getInitialState(), true)
  useCoachStore.setState(useCoachStore.getInitialState(), true)
  analyse.mockReset()
  analyse.mockImplementation(async ({ moves }) =>
    moves.length === 4 ? [engineLine(910, ['f3h4'])] : [engineLine(30, ['b8c6', 'f1b5'])],
  )
})

test('explains a move with engine facts, streaming the answer', async () => {
  const server = startServer()
  renderApp()
  play('e4', 'e5', 'Nf3', 'Qh4')
  openCoach()
  fireEvent.click(await screen.findByRole('button', { name: 'Explain 2... Qh4' }))
  await asked(server)
  expect(server.bodies[0]).toMatchObject({
    level: 'BEGINNER',
    moves: '1. e4 e5 2. Nf3 Qh4',
    lines: [{ score: '+9.1', moves: '3. Nxh4' }],
    lastMove: {
      move: '2... Qh4',
      verdict: 'BLUNDER',
      score: '+9.1',
      alternatives: [{ score: '+0.3', moves: '2... Nc6 3. Bb5' }],
    },
    ask: { kind: 'EXPLAIN_MOVE' },
    earlier: [],
  })

  // Pieces can arrive split in the middle of a line.
  server.push('{"text":"The queen')
  server.push(' is lost."}\n{"text":"\\n\\nLook for')
  expect(await screen.findByText('The queen is lost.')).toBeInTheDocument()
  server.push(' captures."}\n{"done":true,"cutShort":false}\n')
  server.end()
  expect(await screen.findByText('Look for captures.')).toBeInTheDocument()
  expect(await screen.findByText('4 of 5 left today')).toBeInTheDocument()
  expect(useAnalysisStore.getState().coachWaiting).toBe(false)
})

test('follow-up questions include the earlier answer and reuse the engine facts', async () => {
  const server = startServer()
  renderApp()
  play('e4')
  openCoach()
  fireEvent.click(await screen.findByRole('button', { name: 'Suggest a plan' }))
  await asked(server)
  server.push('{"text":"Develop."}\n{"done":true,"cutShort":false}\n')
  server.end()
  await screen.findByRole('button', { name: 'Suggest a plan' })
  const searches = analyse.mock.calls.length

  fireEvent.change(screen.getByLabelText('Ask about this position'), { target: { value: 'Which piece first?' } })
  fireEvent.click(screen.getByRole('button', { name: 'Ask' }))
  await asked(server, 2)
  expect(server.bodies[1]).toMatchObject({
    ask: { kind: 'QUESTION', text: 'Which piece first?' },
    earlier: [{ ask: { kind: 'SUGGEST_PLAN' }, answer: 'Develop.' }],
  })
  expect(analyse.mock.calls).toHaveLength(searches)
})

test('keeps answers with their own position', async () => {
  const server = startServer()
  renderApp()
  play('e4')
  openCoach()
  fireEvent.click(await screen.findByRole('button', { name: 'Explain 1. e4' }))
  await asked(server)
  play('e5')
  expect(screen.getByText('The coach is answering about another position.')).toBeInTheDocument()
  server.push('{"text":"It takes the centre."}\n{"done":true,"cutShort":false}\n')
  server.end()
  await screen.findByRole('button', { name: 'Explain 1... e5' })
  expect(screen.queryByText('It takes the centre.')).not.toBeInTheDocument()
  act(() => useGameStore.getState().goTo(1))
  expect(screen.getByText('It takes the centre.')).toBeInTheDocument()
})

test('stops on request and keeps what was written', async () => {
  const server = startServer()
  renderApp()
  play('e4')
  openCoach()
  fireEvent.click(await screen.findByRole('button', { name: 'Explain 1. e4' }))
  await asked(server)
  server.push('{"text":"A good start"}\n')
  await screen.findByText('A good start')
  fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
  expect(await screen.findByText('You stopped this answer.')).toBeInTheDocument()
  expect(server.signal?.aborted).toBe(true)
  expect(screen.getByText('A good start')).toBeInTheDocument()
})

test('shows the server’s reason, and a dropped connection', async () => {
  const server = startServer()
  server.refuse = Response.json({ detail: 'The coach can’t answer right now.', errors: {} }, { status: 502 })
  renderApp()
  play('e4')
  openCoach()
  fireEvent.click(await screen.findByRole('button', { name: 'Explain 1. e4' }))
  expect(await screen.findByText('The coach can’t answer right now.')).toBeInTheDocument()

  server.refuse = null
  fireEvent.click(await screen.findByRole('button', { name: 'Explain 1. e4' }))
  await asked(server, 2)
  server.push('{"text":"Half an"}\n')
  server.end()
  expect(await screen.findByText(/The answer was interrupted/)).toBeInTheDocument()
  expect(screen.queryByText('The coach can’t answer right now.')).not.toBeInTheDocument()
})

test('says why the coach can’t be asked', async () => {
  startServer({ remaining: 0 })
  const { unmount } = renderApp()
  play('e4')
  openCoach()
  expect(await screen.findByText('No answers left today')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Explain 1. e4' })).toBeDisabled()
  unmount()

  startServer({ available: false })
  const second = renderApp()
  openCoach()
  expect(await screen.findByText(/isn’t set up on this server/)).toBeInTheDocument()
  second.unmount()

  startServer({ loggedIn: false })
  renderApp()
  openCoach()
  expect(await screen.findByRole('link', { name: 'Log in to ask the coach' })).toBeInTheDocument()
})
