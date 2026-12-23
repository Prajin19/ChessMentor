import { Chess, DEFAULT_POSITION } from 'chess.js'
import { chessAt, type GameInfo, type GameLine } from './game'

export type ImportResult = { line: GameLine } | { error: string }

const known = (value: string | undefined) => (value && !/^[?.*\s]*$/.test(value) ? value : undefined)

export function importPgn(text: string): ImportResult {
  const pgn = text.replace(/^\uFEFF/, '').trim()
  if (!pgn) return { error: 'Paste a game or choose a file first.' }

  const games = pgn.match(/^\[Event\s/gm)?.length ?? 1
  if (games > 1) return { error: `This contains ${games} games. Import one game at a time.` }

  const chess = new Chess()
  try {
    chess.loadPgn(pgn)
  } catch (cause) {
    const illegal = /Invalid move in PGN: (.+)/.exec(cause instanceof Error ? cause.message : '')
    return {
      error: illegal
        ? `“${illegal[1]?.slice(0, 20)}” is not a legal move in this game. Check the text and try again.`
        : 'This is not a PGN that ChessMentor can read. Check that you copied the whole game.',
    }
  }

  const headers = chess.getHeaders()
  if (headers.FEN && headers.FEN !== DEFAULT_POSITION) {
    return { error: 'This game starts from a custom position, which ChessMentor can’t import yet.' }
  }

  const moves = chess
    .history({ verbose: true })
    .map(({ san, from, to, promotion }) => ({ san, from, to, promotion }))
  if (moves.length === 0) return { error: 'No moves were found in this text.' }

  const white = known(headers.White)
  const black = known(headers.Black)
  const result = known(headers.Result)
  const info: GameInfo | undefined =
    white || black || result ? { white: white ?? 'White', black: black ?? 'Black', result } : undefined
  return { line: { moves, ply: 0, info } }
}

const results = ['1-0', '0-1', '1/2-1/2']

/** The whole game as PGN, with its result if it has one. */
export function exportPgn(line: GameLine): { pgn: string; result?: string } {
  const chess = chessAt({ ...line, ply: line.moves.length })
  let result = results.find((known) => known === line.info?.result)
  if (chess.isCheckmate()) result = chess.turn() === 'w' ? '0-1' : '1-0'
  else if (chess.isGameOver()) result = '1/2-1/2'

  if (line.info) {
    chess.setHeader('White', line.info.white)
    chess.setHeader('Black', line.info.black)
  }
  if (result) chess.setHeader('Result', result)
  return { pgn: chess.pgn(), result }
}
