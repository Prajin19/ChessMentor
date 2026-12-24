// @vitest-environment node
import { describe, expect, test, vi } from 'vitest'
import type { Review, ReviewedPosition } from '../analysis/analysisStore'
import type { Score } from '../analysis/score'
import { emptyLine, playMove, type GameLine } from '../game/game'
import { describeWin, explainMove, hintsFor, practiceFor, whyBest } from './explain'
import { bestCapture, findTactic, threatenedPiece } from './tactics'
import { Chess } from 'chess.js'

vi.mock('../analysis/stockfish', () => ({ getEngine: vi.fn() }))

const lineOf = (sans: string) => sans.split(' ').reduce<GameLine>((line, san) => playMove(line, san)!, emptyLine)
const at = (value: number, best = ''): ReviewedPosition => ({
  score: { kind: 'cp', value },
  best: best ? best.split(' ') : undefined,
})
const mate = (winner: 'w' | 'b', moves: number, best = ''): ReviewedPosition => ({
  score: { kind: 'mate', winner, moves } satisfies Score,
  best: best ? best.split(' ') : undefined,
})

describe('recognises', () => {
  test.each([
    ['fork', 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5c7 e8d7 c7a8', 5],
    ['skewer', '4q3/8/4k3/8/8/8/8/R5K1 w - - 0 1', 'a1e1 e6d7 e1e8 d7e8', 4],
    ['hangingPiece', '4k3/8/8/3n4/8/8/3R4/4K3 w - - 0 1', 'd2d5 e8e7', 3],
    ['promotion', '8/P7/8/8/8/8/8/k3K3 w - - 0 1', 'a7a8q a1b2', 8],
    ['discoveredAttack', '7k/3q4/8/8/3B4/8/8/3R2K1 w - - 0 1', 'd4e5 h8g8 d1d7', 9],
  ])('a %s', (kind, fen, moves, gain) => {
    expect(findTactic(fen, moves.split(' '))).toMatchObject({ kind, gain })
  })

  test('back-rank mate, but not a mate where the king had a way out', () => {
    expect(findTactic('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', ['a1a8'])).toMatchObject({ kind: 'backRankMate', mateIn: 1 })
    expect(findTactic('6k1/5p1p/7Q/8/8/8/8/R5K1 w - - 0 1', ['a1a8'])).toMatchObject({ kind: 'mate' })
  })

  test('nothing in an even trade, taking back, or a piece won and lost again', () => {
    expect(findTactic('3rk3/8/8/8/8/8/8/3RK3 w - - 0 1', ['d1d8', 'e8d8'])).toBeNull()
    expect(findTactic('4k3/8/8/3n4/8/8/3R4/4K3 w - - 0 1', ['d2d5'], { taken: ['r'] })).toBeNull()
    expect(findTactic('4k3/8/4p3/3n4/8/8/3R4/4K3 w - - 0 1', ['d2d5', 'e6d5'])).toBeNull()
  })

  test('which piece is in danger, counting what protects it', () => {
    expect(threatenedPiece('4k3/8/8/3n4/8/8/3R4/4K3 b - - 0 1')).toEqual({ piece: 'n', square: 'd5' })
    expect(threatenedPiece('4k3/8/4p3/3n4/8/8/3R4/4K3 b - - 0 1')).toBeNull()
    expect(bestCapture(new Chess('4k3/8/4p3/3n4/8/8/3R4/4K3 w - - 0 1'))).toBeNull()
  })
})

test('says what was won in words', () => {
  expect(describeWin({ won: ['q'], lost: ['r'], gain: 4 })).toBe('a queen for a rook')
  expect(describeWin({ won: ['b', 'p', 'p'], lost: ['n'], gain: 2 })).toBe('two pawns')
  expect(describeWin({ won: [], lost: [], gain: 8 })).toBe('a new queen')
})

describe('explains', () => {
  test('a piece put where it can be taken', () => {
    const line = lineOf('e4 e5 Nf3 Qh4')
    const text = explainMove(line, at(30, 'b8c6 f1b5'), at(910, 'f3h4 b8c6'))
    expect(text).toMatchObject({ verdict: 'blunder', pattern: 'hangingPiece', title: '2... Qh4 is a blunder' })
    expect(text.reasons).toEqual(['It puts the queen on h4, where nothing protects it.', 'White wins a queen: 3. Nxh4'])
    // The better move stays hidden until it is asked for.
    expect(JSON.stringify(text.reasons)).not.toContain('Nc6')
    expect(text.better?.line).toBe('2... Nc6 3. Bb5')
  })

  test('a checkmate that was allowed, and one that was missed', () => {
    const allowed = explainMove(lineOf('e4 e5 Qh5 Nc6 Bc4 Nf6'), at(-20, 'g7g6 h5f3'), mate('w', 1, 'h5f7'))
    expect(allowed.pattern).toBe('mate')
    expect(allowed.reasons[0]).toBe('It lets White force checkmate in 1 move: 4. Qxf7#')

    const missed = explainMove(lineOf('e4 e5 Qh5 Nc6 Bc4 Nf6 Nf3'), mate('w', 1, 'h5f7'), at(-300, 'f6h5'))
    expect(missed.reasons).toContain('White had a forced checkmate in 1 move.')
  })

  test('a trade that loses material', () => {
    const line = lineOf('e4 e5 Nf3 Nc6 Nxe5')
    const { pattern, reasons } = explainMove(line, at(30, 'f1b5 a7a6'), at(-350, 'c6e5 d2d4'))
    expect(pattern).toBe('badTrade')
    expect(reasons).toEqual([
      'It takes a pawn, but Black takes back and comes out ahead.',
      'Black wins a knight for a pawn: 3... Nxe5',
    ])
  })

  test('a mistake without a tactic honestly, and lost castling', () => {
    const { pattern, reasons } = explainMove(lineOf('e4 e5 Ke2'), at(30, 'g1f3 b8c6'), at(-90, 'g8f6 b1c3'))
    expect(pattern).toBe('castling')
    expect(reasons[0]).toMatch(/^No simple tactic explains this one.* White’s chances at 42%, down from 53%\.$/)
    expect(reasons[1]).toBe('White can also no longer castle.')
  })

  test('good moves without inventing a problem', () => {
    const best = explainMove(lineOf('e4 e5 Nf3 Qh4 Nxh4'), at(910, 'f3h4 b8c6'), at(910, 'b8c6'))
    expect(best).toMatchObject({ verdict: 'best', reasons: ['It wins a queen.'] })
    expect(best.better).toBeUndefined()
    expect(explainMove(lineOf('e4'), at(30, 'd2d4'), at(28, 'e7e5')).pattern).toBeUndefined()
  })
})

test('hints start with the idea and never give the move', () => {
  const line = lineOf('e4 e5 Nf3 Qh4')
  expect(hintsFor(line, at(910, 'f3h4 b8c6'))).toEqual([
    'One of Black’s pieces isn’t protected well enough.',
    'Look at the knight on f3.',
  ])
})

test('practice counts only the chosen side’s mistakes', () => {
  const line = lineOf('e4 e5 Nf3 Qh4 Nc3')
  const review: Review = {
    moves: line.moves,
    positions: [
      at(30, 'e2e4'),
      at(30, 'e7e5'),
      at(30, 'g1f3'),
      at(30, 'b8c6 f1b5'),
      at(910, 'f3h4 b8c6'),
      at(100, 'h4h5 d2d4'),
    ],
  }
  expect(practiceFor(review, line, 'b')).toEqual({ mistakes: 1, points: [{ pattern: 'hangingPiece', plies: [4] }] })
  expect(practiceFor(review, line, 'w')).toEqual({ mistakes: 1, points: [{ pattern: 'hangingPiece', plies: [5] }] })
})

test.each([
  ['', at(30, 'e2e4'), 'It takes space in the centre with a pawn.'],
  ['e4 e5', at(30, 'g1f3'), 'It brings the knight from g1 into play.'],
  ['e4 e5 Nf3', at(30, 'b8c6'), 'It saves the pawn on e5, which was in danger.'],
  ['e4 e5 Nf3 Nc6 Bc4 Bc5', at(30, 'e1g1'), 'It brings the king to safety and a rook into play.'],
  ['e4 d5', at(30, 'e4d5'), 'It takes a pawn.'],
  ['e4 e5 Qh5 Nc6 Bc4 Nf6', mate('w', 1, 'h5f7'), 'It leads to checkmate in 1 move.'],
  ['e4 e5', at(30, 'a2a3'), 'There is nothing to win right away. The engine likes this move best for the moves to come.'],
])('says why the best move is good after "%s"', (sans, position, reason) => {
  expect(whyBest(sans ? lineOf(sans) : emptyLine, position)).toBe(reason)
})
