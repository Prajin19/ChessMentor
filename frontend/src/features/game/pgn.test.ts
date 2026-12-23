// @vitest-environment node
import { expect, test } from 'vitest'
import { playMove } from './game'
import { exportPgn, importPgn } from './pgn'

function lineFrom(pgn: string) {
  const result = importPgn(pgn)
  if ('error' in result) throw new Error(result.error)
  return result.line
}
const errorFrom = (pgn: string) => {
  const result = importPgn(pgn)
  return 'error' in result ? result.error : null
}

test('reads moves and players, ignoring comments, clocks and variations', () => {
  const line = lineFrom(`\uFEFF[Event "Test"]
[White "Ada"]
[Black "?"]
[Result "1-0"]

1. e4 { [%clk 0:03:00] } (1. d4 d5) 1... e5 $1 2. Nf3 {solid} Nc6 1-0`)
  expect(line.moves.map((move) => move.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6'])
  expect(line.info).toEqual({ white: 'Ada', black: 'Black', result: '1-0' })
  expect(line.ply).toBe(0)
})

test('leaves out player details when the PGN has none', () => {
  expect(lineFrom('1. e4 e5').info).toBeUndefined()
})

test('drops the player details once a different move is played', () => {
  const line = lineFrom('[White "Ada"]\n\n1. e4 e5 *')
  expect(playMove(line, 'e4')?.info?.white).toBe('Ada')
  expect(playMove(line, 'd4')?.info).toBeUndefined()
})

test.each([
  ['nothing', '   ', /first/],
  ['an illegal move', '1. e4 e5 2. Ke4', /“Ke4” is not a legal move/],
  ['no moves', '[Event "x"]\n\n*', /No moves/],
  ['several games', '[Event "a"]\n\n1. e4 *\n\n[Event "b"]\n\n1. d4 *', /2 games/],
  ['a custom start', '[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 *', /custom position/],
  ['broken headers', '[Event "x\n1. e4', /not a PGN/],
])('explains the problem with %s', (_name, pgn, message) => {
  expect(errorFrom(pgn)).toMatch(message)
})

test('exports a game that imports back unchanged', () => {
  const line = lineFrom('[White "Ada"]\n[Black "Alan"]\n[Result "0-1"]\n\n1. e4 e5 2. Nf3 Nc6 0-1')
  // The whole game is exported, whatever position is on the board.
  const { pgn, result } = exportPgn({ ...line, ply: 1 })
  expect(result).toBe('0-1')
  expect(lineFrom(pgn)).toEqual(line)
})

test('works out the result of a finished game', () => {
  expect(exportPgn(lineFrom('1. f3 e5 2. g4 Qh4#')).result).toBe('0-1')
  expect(exportPgn(lineFrom('1. e4 e5')).result).toBeUndefined()
})
