import { act, fireEvent, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { renderApp } from '../../test/renderApp'
import { useAnalysisStore } from '../analysis/analysisStore'
import type { AnalysisRequest, EngineLine } from '../analysis/engine'
import { useGameStore } from '../game/gameStore'
import { useCoachStore } from './coachStore'

const analyse = vi.hoisted(() => vi.fn<(request: AnalysisRequest) => Promise<EngineLine[]>>())
vi.mock('../analysis/stockfish', () => ({ getEngine: () => ({ analyse }) }))

const engineLine = (value: number, moves: string[]): EngineLine => ({ score: { kind: 'cp', value }, depth: 12, moves })
const play = (...moves: string[]) => act(() => moves.forEach((move) => useGameStore.getState().play(move)))
const click = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }))

beforeEach(() => {
  localStorage.clear()
  useGameStore.setState(useGameStore.getInitialState(), true)
  useAnalysisStore.setState({ ...useAnalysisStore.getInitialState(), showBest: false }, true)
  useCoachStore.setState(useCoachStore.getInitialState(), true)
  analyse.mockReset()
  analyse.mockImplementation(async ({ moves }) =>
    moves.length === 4 ? [engineLine(910, ['f3h4', 'b8c6'])] : [engineLine(30, ['b8c6', 'f1b5'])],
  )
  // Visitors without an account can use the coach too.
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => Response.json(path === '/api/auth/me' ? { user: null } : { status: 'UP' })),
  )
})

test('explains a mistake, then gives hints before the better move', async () => {
  renderApp()
  play('e4', 'e5', 'Nf3', 'Qh4')
  await click('Coach')
  await click('Explain 2... Qh4')
  expect(await screen.findByText('It puts the queen on h4, where nothing protects it.')).toBeInTheDocument()
  expect(screen.getByText('White wins a queen: 3. Nxh4')).toBeInTheDocument()
  expect(screen.queryByText(/2\.\.\. Nc6/)).not.toBeInTheDocument()
  expect(useAnalysisStore.getState().coachWaiting).toBe(false)

  await click('Help me find a better move')
  await click('Another hint')
  expect(screen.getByText('Look at the knight on b8.')).toBeInTheDocument()
  await click('Show the move')
  expect(screen.getByText('2... Nc6 3. Bb5')).toBeInTheDocument()
})

test('lets the player try again, without asking the engine twice', async () => {
  renderApp()
  play('e4', 'e5', 'Nf3', 'Qh4')
  await click('Coach')
  await click('Explain 2... Qh4')
  await click('Try again on the board')
  expect(useGameStore.getState().line.ply).toBe(3)
  expect(await screen.findByRole('button', { name: 'Explain 2. Nf3' })).toBeInTheDocument()
  await click('Give me a hint')
  expect(await screen.findByText('Black’s pawn on e5 is in danger.')).toBeInTheDocument()
  expect(analyse).toHaveBeenCalledTimes(2)
})

test('reviews the game and links each kind of mistake to practice', async () => {
  renderApp()
  play('e4', 'e5', 'Nf3', 'Qh4')
  act(() => useGameStore.getState().flip())
  await click('Coach')
  await click('What to practise')
  await click('Review the game')
  expect(await screen.findByRole('heading', { name: 'Unprotected pieces' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Practise with puzzles' })).toHaveAttribute('href', '/puzzles?theme=hangingPiece')
  expect(screen.getByRole('link', { name: 'Lesson: What the pieces are worth' })).toHaveAttribute('href', '/lessons/piece-values')

  act(() => useGameStore.getState().goTo(0))
  await click('Go to 2... Qh4')
  expect(useGameStore.getState().line.ply).toBe(4)
  // The heading above must not give the answer away either.
  expect(await screen.findByText('2... Qh4 is a blunder')).toBeInTheDocument()
  expect(screen.queryByText(/was best/)).not.toBeInTheDocument()
})

test('says so when the engine fails, and can try again', async () => {
  analyse.mockRejectedValueOnce(new Error('broken'))
  renderApp()
  play('e4', 'e5', 'Nf3', 'Qh4')
  await click('Coach')
  await click('Explain 2... Qh4')
  expect(await screen.findByText(/could not check this position/)).toBeInTheDocument()
  await click('Explain 2... Qh4')
  expect(await screen.findByText('White wins a queen: 3. Nxh4')).toBeInTheDocument()
})
