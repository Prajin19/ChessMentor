import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { renderApp } from '../../test/renderApp'
import { useAnalysisStore } from '../analysis/analysisStore'
import { useVisitorPlayer } from '../chesscom/chesscom'
import { emptyLine } from '../game/game'
import { useGameStore } from '../game/gameStore'

vi.mock('../analysis/stockfish', () => ({ getEngine: vi.fn() }))

beforeEach(() => {
  localStorage.clear()
  useAnalysisStore.setState({ showBest: false })
  useVisitorPlayer.setState({ username: null })
  useGameStore.setState({ line: { ...emptyLine, game: 0 }, past: [] })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => {
      if (path === 'https://api.chess.com/pub/player/ada') return Response.json({ url: 'https://www.chess.com/member/Ada' })
      if (path === '/api/auth/me') return Response.json({ user: null })
      return Response.json({}, { status: 404 })
    }),
  )
})

const desk = async () => within(await screen.findByRole('navigation', { name: 'On the desk' }))

test('everything on the desk says where it leads', async () => {
  renderApp('/')
  const links = (await desk()).getAllByRole('link')
  const places = {
    Board: '/board',
    Lessons: '/lessons',
    Openings: '/openings',
    Puzzles: '/puzzles',
    'My games': '/games/chess-com',
    Progress: '/progress',
  }
  expect(links).toHaveLength(Object.keys(places).length)
  for (const [name, address] of Object.entries(places)) {
    expect((await desk()).getByRole('link', { name: new RegExp(`^${name}`) })).toHaveAttribute('href', address)
  }
  expect((await desk()).getByRole('link', { name: 'Puzzles Find the winning move.' })).toBeInTheDocument()
})

test('the board on the desk opens the real one', async () => {
  renderApp('/')
  fireEvent.click((await desk()).getByRole('link', { name: /^Board/ }))
  expect(await screen.findByRole('region', { name: 'Chessboard' })).toBeInTheDocument()
})

test('a known player goes straight to the games', async () => {
  useVisitorPlayer.setState({ username: 'Ada' })
  renderApp('/')
  expect(await screen.findByText(/ready, Ada/)).toBeInTheDocument()
  expect(screen.queryByLabelText('Chess.com profile link')).not.toBeInTheDocument()
})

test('a pasted profile link leads to the games', async () => {
  renderApp('/')
  fireEvent.change(await screen.findByLabelText('Chess.com profile link'), { target: { value: 'chess.com/member/ada' } })
  fireEvent.click(screen.getByRole('button', { name: 'Get my games' }))
  await waitFor(() => expect(document.title).toBe('Chess.com games · ChessMentor'))
})

test('an unfinished game can be continued', async () => {
  useGameStore.getState().play({ from: 'e2', to: 'e4' })
  renderApp('/')
  expect(await screen.findByRole('link', { name: 'Continue your game' })).toHaveAttribute('href', '/board')
})
