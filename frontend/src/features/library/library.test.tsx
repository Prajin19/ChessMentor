import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { renderApp } from '../../test/renderApp'
import { useAnalysisStore } from '../analysis/analysisStore'
import { useGameStore } from '../game/gameStore'

vi.mock('../analysis/stockfish', () => ({ getEngine: vi.fn() }))

interface StoredGame {
  id: string
  pgn: string
  white?: string
  black?: string
  result?: string
  openingMoves: string
  moveCount: number
}

/** A small stand-in for the backend that keeps its state between requests. */
function startServer() {
  const server = {
    user: null as { id: string; email: string; displayName: string } | null,
    games: [] as StoredGame[],
    requests: [] as { method: string; path: string; token: string | undefined }[],
    /** Answers the next request that isn't a GET, instead of the normal behaviour. */
    failNext: null as Response | null,
  }
  const missing = () => Response.json({ detail: 'This game no longer exists.', errors: {} }, { status: 404 })

  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET'
      const headers = init.headers as Record<string, string> | undefined
      server.requests.push({ method, path, token: headers?.['X-XSRF-TOKEN'] })
      if (method !== 'GET' && server.failNext) {
        const response = server.failNext
        server.failNext = null
        return response
      }
      const body = init.body ? JSON.parse(init.body as string) : undefined
      const id = path.split('/')[3]
      const game = server.games.find((candidate) => candidate.id === id)

      if (path === '/api/health') return Response.json({ status: 'UP' })
      if (path === '/api/auth/login' || path === '/api/auth/register') {
        server.user = { id: 'u1', email: body.email, displayName: body.displayName ?? 'Ada' }
      }
      if (path === '/api/auth/logout') {
        server.user = null
        return new Response(null, { status: 204 })
      }
      if (path.startsWith('/api/auth/')) return Response.json({ user: server.user })
      if (!server.user) return new Response(null, { status: 401 })
      if (path === '/api/games' && method === 'GET') {
        return Response.json(
          server.games.map((stored) => ({ white: null, black: null, result: null, ...stored, updatedAt: '2026-01-02T10:00:00Z' })),
        )
      }
      if (path === '/api/games') {
        const created = { ...body, id: `g${server.games.length + 1}` }
        server.games.push(created)
        return Response.json(created, { status: 201 })
      }
      if (!game) return missing()
      if (method === 'PUT') Object.assign(game, body)
      if (method === 'DELETE') {
        server.games = server.games.filter((stored) => stored !== game)
        return new Response(null, { status: 204 })
      }
      return Response.json(game)
    }),
  )
  return server
}

const ada = { id: 'u1', email: 'ada@example.com', displayName: 'Ada' }
const play = (move: string) => act(() => void useGameStore.getState().play(move))
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

let server: ReturnType<typeof startServer>
beforeEach(() => {
  // There is no engine here.
  useAnalysisStore.setState({ showBest: false })
  useGameStore.setState(useGameStore.getInitialState(), true)
  document.cookie = 'XSRF-TOKEN=token-1'
  server = startServer()
})

test('a visitor can log in from the board without losing the game, then save it', async () => {
  renderApp()
  play('e4')
  fireEvent.click(await screen.findByRole('link', { name: 'Log in to save' }))
  fill('Email', 'ada@example.com')
  fill('Password', 'a long password')
  click('Log in')

  fireEvent.click(await screen.findByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('button', { name: 'Saved' })).toBeDisabled()
  expect(server.games).toHaveLength(1)
  expect(server.games[0]).toMatchObject({ openingMoves: '1. e4', moveCount: 1 })
  expect(server.requests.filter((request) => request.method !== 'GET').map((request) => request.token)).toEqual([
    'token-1',
    'token-1',
  ])
})

test('shows the server’s message beside the field it is about', async () => {
  server.failNext = Response.json(
    { detail: 'Some details need to be corrected.', errors: { password: 'Use at least 10 characters.' } },
    { status: 400 },
  )
  renderApp('/register')
  click('Create account')
  expect(await screen.findByText('Use at least 10 characters.')).toBeInTheDocument()
  expect(screen.getByLabelText('Password')).toHaveAttribute('aria-invalid', 'true')
  expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'false')
})

test('later moves update the same saved game', async () => {
  server.user = ada
  renderApp()
  play('e4')
  fireEvent.click(await screen.findByRole('button', { name: 'Save' }))
  await screen.findByRole('button', { name: 'Saved' })
  play('e5')
  fireEvent.click(await screen.findByRole('button', { name: 'Save changes' }))
  await screen.findByRole('button', { name: 'Saved' })
  expect(server.games).toHaveLength(1)
  expect(server.games[0]?.moveCount).toBe(2)
})

test('changing a saved import keeps the original and saves a new game', async () => {
  server.user = ada
  server.games = [
    { id: 'g1', pgn: '[White "Paul"]\n[Black "Karl"]\n\n1. e4 e5 2. Nf3 *', white: 'Paul', black: 'Karl', openingMoves: '1. e4 e5 2. Nf3', moveCount: 3 },
  ]
  renderApp('/games')
  fireEvent.click(await screen.findByRole('button', { name: 'Open Paul vs Karl' }))
  expect(await screen.findByRole('button', { name: 'Saved' })).toBeDisabled()

  play('d6')
  fireEvent.click(await screen.findByRole('button', { name: 'Save' }))
  await screen.findByRole('button', { name: 'Saved' })
  expect(server.games.map((game) => game.moveCount)).toEqual([3, 4])

  act(() => useGameStore.getState().undo())
  expect(await screen.findByText(/Paul vs Karl/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Saved' })).toBeDisabled()
})

test('asks before deleting', async () => {
  server.user = ada
  server.games = [{ id: 'g1', pgn: '1. e4', openingMoves: '1. e4', moveCount: 1 }]
  renderApp('/games')
  fireEvent.click(await screen.findByRole('button', { name: 'Delete Your game' }))
  click('Keep')
  expect(server.games).toHaveLength(1)
  click('Delete Your game')
  click('Delete')
  expect(await screen.findByText(/haven’t saved any games/)).toBeInTheDocument()
  expect(server.games).toHaveLength(0)
})

test('says when the session has ended, and offers to log in again', async () => {
  server.user = ada
  renderApp()
  play('e4')
  await screen.findByRole('button', { name: 'Save' })
  server.user = null
  click('Save')
  expect(await screen.findByText('Your session has ended. Log in again.')).toBeInTheDocument()
  expect(await screen.findByRole('link', { name: 'Log in to save' })).toBeInTheDocument()
  expect(useGameStore.getState().line.moves).toHaveLength(1)
})

test('My games needs a login, and logging out leaves the page', async () => {
  renderApp('/games')
  expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
  fill('Email', 'ada@example.com')
  fill('Password', 'a long password')
  click('Log in')
  expect(await screen.findByRole('heading', { name: 'My games' })).toBeInTheDocument()
  click('Log out')
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument())
})
