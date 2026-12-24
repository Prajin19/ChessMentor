import { act, fireEvent, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { useAnalysisStore } from '../analysis/analysisStore'
import type { AnalysisRequest, EngineLine } from '../analysis/engine'
import { renderApp } from '../../test/renderApp'
import { useGameStore } from './gameStore'

const analyse = vi.hoisted(() => vi.fn<(request: AnalysisRequest) => Promise<EngineLine[]>>())
vi.mock('../analysis/stockfish', () => ({ getEngine: () => ({ analyse }) }))

function paste(pgn: string) {
  fireEvent.click(button('Import PGN'))
  fireEvent.change(screen.getByLabelText(/Paste the PGN/), { target: { value: pgn } })
  fireEvent.click(button('Import game'))
}

const square = (name: string) => {
  const element = document.querySelector(`[data-square="${name}"]`)
  if (!element) throw new Error(`No square ${name}`)
  return element
}
const pieceOn = (name: string) => square(name).querySelector('[data-piece]')?.getAttribute('data-piece')
const button = (name: string) => screen.getByRole('button', { name })

function type(move: string) {
  const input = screen.getByLabelText<HTMLInputElement>('Type a move')
  fireEvent.change(input, { target: { value: move } })
  // Submitting directly avoids a slow whole-page role search on every move.
  fireEvent.submit(input.form!)
}

beforeEach(() => {
  analyse.mockReset()
  // Only the tests about it need the best move, and the engine it takes.
  useAnalysisStore.setState({ ...useAnalysisStore.getInitialState(), showBest: false }, true)
  useGameStore.setState(useGameStore.getInitialState(), true)
  // Visitors without an account can use the whole board.
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ user: null })))
  renderApp()
})

test('plays a move by clicking a piece and then a square', () => {
  fireEvent.click(square('e2'))
  fireEvent.click(square('e4'))
  expect(pieceOn('e4')).toBe('wP')
  expect(screen.getByRole('heading', { name: 'Black to move' })).toBeInTheDocument()
  expect(button('e4')).toHaveAttribute('aria-current', 'step')
})

test('ignores clicks on an illegal target or the wrong side', () => {
  fireEvent.click(square('e2'))
  fireEvent.click(square('e5'))
  fireEvent.click(square('e7'))
  fireEvent.click(square('e5'))
  expect(pieceOn('e2')).toBe('wP')
  expect(pieceOn('e7')).toBe('bP')
})

test('explains an illegal typed move and accepts castling with zeros', () => {
  fireEvent.change(screen.getByLabelText('Type a move'), { target: { value: 'e5' } })
  fireEvent.click(button('Play'))
  expect(screen.getByText(/“e5” is not a legal move here/)).toBeInTheDocument()
  for (const move of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', '0-0']) type(move)
  expect(pieceOn('g1')).toBe('wK')
})

test('steps through moves with buttons and keys, and undoes', () => {
  type('e4')
  type('e5')
  fireEvent.click(button('Previous move'))
  expect(pieceOn('e7')).toBe('bP')
  fireEvent.keyDown(document.body, { key: 'Home' })
  expect(pieceOn('e2')).toBe('wP')
  fireEvent.keyDown(document.body, { key: 'End' })
  expect(pieceOn('e5')).toBe('bP')
  fireEvent.click(button('Undo'))
  expect(pieceOn('e7')).toBe('bP')
  expect(screen.queryByRole('button', { name: 'e5' })).not.toBeInTheDocument()
})

test('says when a move replaced later ones, and undo brings them back', () => {
  for (const move of ['e4', 'e5', 'Nf3']) type(move)
  fireEvent.click(button('e4'))
  expect(screen.queryByText(/replaced the later moves/)).not.toBeInTheDocument()
  type('c5')
  expect(screen.getByText(/replaced the later moves/)).toBeInTheDocument()
  fireEvent.click(button('Undo'))
  expect(button('Nf3')).toBeInTheDocument()
  expect(screen.queryByText(/replaced the later moves/)).not.toBeInTheDocument()
})

test('arrow keys in the move box do not change the position', () => {
  type('e4')
  fireEvent.keyDown(screen.getByLabelText('Type a move'), { key: 'ArrowLeft' })
  expect(pieceOn('e4')).toBe('wP')
})

test('names every piece for screen readers', () => {
  expect(screen.getByRole('button', { name: 'White rook on a1' })).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: /^(White|Black) \w+ on [a-h][1-8]$/ })).toHaveLength(32)
})

test('flips the board', () => {
  const firstSquare = () => document.querySelector('[data-square]')?.getAttribute('data-square')
  expect(firstSquare()).toBe('a8')
  fireEvent.click(button('Flip board'))
  expect(firstSquare()).toBe('h1')
})

test('asks which piece to promote to, and can be cancelled', () => {
  for (const move of ['a4', 'b5', 'axb5', 'a6', 'bxa6', 'Bb7', 'axb7', 'Nc6']) type(move)
  fireEvent.click(square('b7'))
  fireEvent.click(square('a8'))
  fireEvent.click(button('Cancel'))
  expect(pieceOn('b7')).toBe('wP')

  fireEvent.click(square('b7'))
  fireEvent.click(square('a8'))
  expect(button('Queen')).toHaveFocus()
  fireEvent.click(button('Knight'))
  expect(pieceOn('a8')).toBe('wN')
  expect(button('bxa8=N')).toBeInTheDocument()
})

test('shows the engine’s lines and evaluation, and clears them when turned off', async () => {
  analyse.mockImplementation(async ({ onUpdate }) => {
    const lines: EngineLine[] = [
      { score: { kind: 'cp', value: 35 }, depth: 20, moves: ['e2e4', 'e7e5'] },
      { score: { kind: 'cp', value: 28 }, depth: 20, moves: ['d2d4'] },
    ]
    onUpdate?.(lines)
    return lines
  })
  fireEvent.click(screen.getByRole('switch', { name: 'Engine' }))
  expect(await screen.findByText('1. e4 e5')).toBeInTheDocument()
  expect(screen.getByRole('img', { name: 'Evaluation: White is ahead by 0.3 pawns' })).toBeInTheDocument()

  fireEvent.click(screen.getByRole('switch', { name: 'Engine' }))
  expect(screen.queryByText('1. e4 e5')).not.toBeInTheDocument()
  expect(screen.queryByRole('img', { name: /Evaluation/ })).not.toBeInTheDocument()
})

test('reports an engine failure and turns the switch off', async () => {
  analyse.mockRejectedValue(new Error('broken'))
  fireEvent.click(screen.getByRole('switch', { name: 'Engine' }))
  expect(await screen.findByText(/engine could not run/)).toBeInTheDocument()
  expect(screen.getByRole('switch', { name: 'Engine' })).not.toBeChecked()
})

test('imports a game, reviews it and explains the mistake', async () => {
  const score = (value: number, best: string): EngineLine[] => [
    { score: { kind: 'cp', value }, depth: 12, moves: [best] },
  ]
  analyse
    .mockResolvedValueOnce(score(30, 'e2e4'))
    .mockResolvedValueOnce(score(30, 'e7e5'))
    .mockResolvedValueOnce(score(400, 'g1f3'))
  paste('[White "Ada"]\n[Black "Alan"]\n[Result "1-0"]\n\n1. e4 g5 1-0')
  expect(screen.getByText(/Ada vs Alan/)).toBeInTheDocument()

  fireEvent.click(button('Review game'))
  fireEvent.click(await screen.findByRole('button', { name: 'g5, blunder' }))
  expect(screen.getByText('1... g5 is a blunder. 1... e5 was best.')).toBeInTheDocument()
  expect(screen.getByText('1 blunder')).toBeInTheDocument()
  expect(screen.getByText('No mistakes found')).toBeInTheDocument()
})

test('keeps the import window open on a bad PGN, and undo restores a replaced game', () => {
  type('d4')
  paste('1. e4 Ke4')
  expect(screen.getByText(/is not a legal move in this game/)).toBeInTheDocument()
  expect(pieceOn('d4')).toBe('wP')

  fireEvent.change(screen.getByLabelText(/Paste the PGN/), { target: { value: '1. e4 e5' } })
  fireEvent.click(button('Import game'))
  expect(screen.queryByLabelText(/Paste the PGN/)).not.toBeInTheDocument()
  expect(button('e5')).toBeInTheDocument()
  fireEvent.click(button('Undo'))
  expect(pieceOn('d4')).toBe('wP')
})

test('points out the best move before it is played, and remembers when that is turned off', async () => {
  analyse.mockImplementation(async ({ moves }) => [
    { score: { kind: 'cp', value: 30 }, depth: 16, moves: moves.length === 0 ? ['e2e4', 'e7e5'] : ['g8f6'] },
  ])
  const toggle = screen.getByRole('switch', { name: 'Show best move' })
  fireEvent.click(toggle)
  expect(await screen.findByText('1. e4')).toBeInTheDocument()
  for (const name of ['e2', 'e4']) expect(square(name).innerHTML + square(name).outerHTML).toContain('31, 107, 69')
  expect(screen.getByText('It takes space in the centre with a pawn.')).toBeInTheDocument()
  expect(analyse).toHaveBeenCalledWith(expect.objectContaining({ lineCount: 2 }))
  // The evaluation stays away until the engine itself is on.
  expect(screen.queryByRole('img', { name: /Evaluation/ })).not.toBeInTheDocument()

  type('d4')
  expect(await screen.findByText('1... Nf6')).toBeInTheDocument()
  expect(screen.getByText('It brings the knight from g8 into play.')).toBeInTheDocument()
  // The move just played gets its category, in words and with a badge on the board and in the list.
  expect(await screen.findByText('1. d4 is a book move.')).toBeInTheDocument()
  expect(button('d4, book')).toBeInTheDocument()
  expect(document.querySelectorAll('[data-verdict="book"]')).toHaveLength(2)

  fireEvent.click(button('Coach'))
  expect(screen.queryByText('1... Nf6')).not.toBeInTheDocument()
  expect(screen.getByText(/Hidden while the coach is open/)).toBeInTheDocument()

  expect(localStorage.getItem('chessmentor.show-best-move')).toBe('on')
  fireEvent.click(toggle)
  expect(localStorage.getItem('chessmentor.show-best-move')).toBe('off')
})

test('waits until the engine is sure, and does not search a reviewed game again', async () => {
  analyse.mockImplementation(({ onUpdate }) => {
    onUpdate?.([{ score: { kind: 'cp', value: 30 }, depth: 4, moves: ['a2a3'] }])
    return new Promise(() => {})
  })
  fireEvent.click(screen.getByRole('switch', { name: 'Show best move' }))
  expect(screen.getByText('Looking for the best move…')).toBeInTheDocument()
  expect(screen.queryByText('1. a3')).not.toBeInTheDocument()

  type('e4')
  analyse.mockClear()
  const { line } = useGameStore.getState()
  const position = { score: { kind: 'cp' as const, value: 30 }, best: ['c7c5'] }
  act(() => useAnalysisStore.setState({ review: { moves: line.moves, positions: [position, position] } }))
  expect(screen.getByText('1... c5')).toBeInTheDocument()
  expect(analyse).not.toHaveBeenCalled()
})

test('goes back to judge a move that was played faster than the engine could follow', async () => {
  // The first search never gets anywhere before it is cancelled.
  analyse.mockImplementationOnce(() => new Promise(() => {}))
  analyse.mockImplementation(async ({ moves }) => [
    { score: { kind: 'cp', value: moves.length === 1 ? 0 : 600 }, depth: 16, moves: [moves.length === 1 ? 'g8f6' : 'd2d4'] },
  ])
  type('a3')
  fireEvent.click(screen.getByRole('switch', { name: 'Show best move' }))
  type('g5')
  expect(await screen.findByText('1... g5 is a blunder. 1... Nf6 was best.')).toBeInTheDocument()
})
