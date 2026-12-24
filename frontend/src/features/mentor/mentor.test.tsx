import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { renderApp } from '../../test/renderApp'
import type { AnalysisRequest, EngineLine } from '../analysis/engine'
import { useAnalysisStore } from '../analysis/analysisStore'
import { useVisitorPlayer } from '../chesscom/chesscom'
import { useGameStore } from '../game/gameStore'
import { chooseMove, ratingAfter, searchFor, strengthNow } from './mentor'
import { useMentorStore } from './mentorStore'

const analyse = vi.hoisted(() => vi.fn<(request: AnalysisRequest) => Promise<EngineLine[]>>())
vi.mock('../analysis/stockfish', () => ({ getEngine: () => ({ analyse }) }))

const line = (move: string, value: number): EngineLine => ({ moves: [move], depth: 6, score: { kind: 'cp', value } })

beforeEach(() => {
  localStorage.clear()
  analyse.mockReset()
  useAnalysisStore.setState({ showBest: false })
  useVisitorPlayer.setState({ username: null })
  useMentorStore.setState({ rating: null, played: 0, game: null })
  useGameStore.setState(useGameStore.getInitialState(), true)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) =>
      path.endsWith('/ada/stats')
        ? Response.json({ chess_blitz: { last: { rating: 1512 } }, chess_rapid: { last: { rating: 1204 } } })
        : Response.json({ user: null }),
    ),
  )
})

/** How often each move comes up over an even spread of chances. */
function share(lines: EngineLine[], turn: 'w' | 'b', level: number) {
  const count: Record<string, number> = {}
  for (let index = 0; index < 1000; index++) {
    const move = chooseMove(lines, turn, level, () => (index + 0.5) / 1000)
    count[move] = (count[move] ?? 0) + 1 / 1000
  }
  return count
}

test('a weaker mentor errs more often, but does not throw everything away', () => {
  const lines = [line('a2a3', 0), line('b2b3', -100), line('c2c3', -900)]
  const [weak, strong] = [share(lines, 'w', 500), share(lines, 'w', 2000)]
  expect(weak.a2a3).toBeGreaterThan(weak.b2b3!)
  expect(weak.b2b3).toBeGreaterThan(2 * strong.b2b3!)
  expect(strong.c2c3).toBeUndefined()
  // For Black, a low score is a good one.
  expect(share(lines, 'b', 2000).a2a3).toBeUndefined()
})

test('it tries harder when behind and eases off when far ahead', () => {
  expect(strengthNow(1200, 50)).toBe(1200)
  expect(strengthNow(1200, 30)).toBe(1400)
  expect(strengthNow(1200, 0)).toBe(1600)
  expect(strengthNow(1200, 60)).toBe(1200)
  expect(strengthNow(1200, 100)).toBe(1000)
  expect(strengthNow(400, 100)).toBe(400)
})

test('a stronger mentor looks further ahead', () => {
  const depth = (level: number) => Number(/depth (\d+)/.exec(searchFor(level, 30).limit)![1])
  expect([400, 1000, 1600, 2400].map(depth)).toEqual([1, 5, 7, 11])
  expect(searchFor(400, 3).lineCount).toBe(3)
})

test('ratings move quickly at first and stay in range', () => {
  expect(ratingAfter(1000, 0, 'won')).toBe(1080)
  expect(ratingAfter(1000, 5, 'lost')).toBe(950)
  expect(ratingAfter(1000, 20, 'won')).toBe(1025)
  expect(ratingAfter(1000, 0, 'drew')).toBe(1000)
  expect(ratingAfter(420, 0, 'lost')).toBe(400)
})

function type(move: string) {
  const input = screen.getByLabelText<HTMLInputElement>('Type a move')
  fireEvent.change(input, { target: { value: move } })
  fireEvent.submit(input.form!)
}

test('plays a whole game, then plays easier after a loss', async () => {
  analyse.mockResolvedValueOnce([line('e7e5', 0)]).mockResolvedValueOnce([line('d8h4', -1000)])
  renderApp('/mentor')
  fireEvent.click(await screen.findByRole('button', { name: /^Casual/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Start the game' }))
  type('f3')
  expect(screen.getByRole('heading', { name: 'The mentor is thinking' })).toBeInTheDocument()
  expect(screen.getByLabelText('Type a move')).toBeDisabled()
  expect(await screen.findByText('The mentor played e5.')).toBeInTheDocument()
  type('g4')
  expect(await screen.findByRole('heading', { name: 'The mentor wins' })).toBeInTheDocument()
  expect(screen.getByText(/goes down from 900 to 820/)).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Go through it with the coach' }))
  await waitFor(() => expect(document.title).toBe('Board · ChessMentor'))
  expect(useGameStore.getState().line).toMatchObject({ ply: 4, info: { white: 'You', black: 'Mentor (900)', result: '0-1' } })
})

test('starts from the Chess.com rating, and lets the mentor begin', async () => {
  useVisitorPlayer.setState({ username: 'Ada' })
  analyse.mockResolvedValue([line('d2d4', 20)])
  renderApp('/mentor')
  expect(await screen.findByLabelText('Your rating')).toHaveValue('1204')
  expect(screen.getByText('Your Rapid rating on Chess.com.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('radio', { name: 'Black' }))
  fireEvent.click(screen.getByRole('button', { name: 'Start the game' }))
  expect(await screen.findByText('The mentor played d4.')).toBeInTheDocument()
  expect(useMentorStore.getState().game?.level).toBe(1204)
})

test('a game with a move taken back does not change the level', () => {
  const { start, move, takeBack, resign } = useMentorStore.getState()
  start(1000, 'w')
  for (const san of ['e4', 'e5', 'Nf3']) move(san)
  // The mentor has not answered, so only the player's move goes back.
  takeBack()
  expect(useMentorStore.getState().game?.moves).toHaveLength(2)
  takeBack()
  expect(useMentorStore.getState().game?.moves).toHaveLength(0)
  resign()
  expect(useMentorStore.getState()).toMatchObject({ rating: 1000, played: 0, game: { result: 'lost' } })
})

test('asks before resigning, and a new game starts clean', async () => {
  useMentorStore.getState().start(1000, 'w')
  for (const san of ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']) useMentorStore.getState().move(san)
  renderApp('/mentor')
  fireEvent.click(await screen.findByRole('button', { name: 'Resign' }))
  expect(useMentorStore.getState().game?.result).toBeUndefined()
  fireEvent.click(screen.getByRole('button', { name: 'Resign' }))
  expect(screen.getByText('You resigned.')).toBeInTheDocument()
  analyse.mockReturnValue(new Promise(() => {}))
  fireEvent.click(screen.getByRole('button', { name: 'Play again as Black' }))
  expect(screen.queryByText('Give up this game?')).not.toBeInTheDocument()
  expect(useMentorStore.getState().game).toMatchObject({ level: 920, side: 'b', moves: [] })
})

test('says so when the engine fails, and tries again', async () => {
  analyse.mockRejectedValueOnce(new Error('broken')).mockResolvedValueOnce([line('e7e5', 0)])
  useMentorStore.getState().start(1000, 'w')
  renderApp('/mentor')
  await screen.findByLabelText('Type a move')
  act(() => type('e4'))
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('The mentor played e5.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
})
