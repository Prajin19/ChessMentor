import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'

export type MoveInput = string | { from: string; to: string; promotion?: string }

export interface PlayedMove {
  san: string
  from: Square
  to: Square
  promotion?: PieceSymbol
}

export interface GameInfo {
  white: string
  black: string
  result?: string
}

export interface GameLine {
  moves: PlayedMove[]
  /** How many of the moves are on the board. 0 is the starting position. */
  ply: number
  /** Set on imported games. Dropped once a different move is played. */
  info?: GameInfo
}

export const emptyLine: GameLine = { moves: [], ply: 0 }

/** Replays from the start, because draw by repetition depends on the whole history. */
export function chessAt({ moves, ply }: GameLine): Chess {
  const chess = new Chess()
  for (const move of moves.slice(0, ply)) chess.move(move)
  return chess
}

/** Returns the new line, or null if the move is not legal in the position shown. */
export function playMove(line: GameLine, input: MoveInput): GameLine | null {
  const chess = chessAt(line)
  if (chess.isGameOver()) return null

  let played: Move
  try {
    played = chess.move(input)
  } catch {
    return null
  }

  const next = line.moves[line.ply]
  if (next?.san === played.san) return { ...line, ply: line.ply + 1 }

  const move: PlayedMove = {
    san: played.san,
    from: played.from,
    to: played.to,
    promotion: played.promotion,
  }
  return { moves: [...line.moves.slice(0, line.ply), move], ply: line.ply + 1 }
}

/** The moves on the board in engine notation, such as e2e4 or e7e8q. */
export function toUci({ moves, ply }: GameLine): string[] {
  return moves.slice(0, ply).map(({ from, to, promotion = '' }) => from + to + promotion)
}

/** Turns engine moves into numbered notation: "3... Nf6 4. d3". */
export function formatEngineLine(line: GameLine, uciMoves: string[], limit = 10): string {
  const chess = chessAt(line)
  const parts: string[] = []
  for (const uci of uciMoves.slice(0, limit)) {
    const isWhite = chess.turn() === 'w'
    const number = chess.moveNumber()
    let san: string
    try {
      san = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
    } catch {
      break
    }
    if (isWhite) parts.push(`${number}.`)
    else if (parts.length === 0) parts.push(`${number}...`)
    parts.push(san)
  }
  return parts.join(' ')
}

export function legalMovesFrom(chess: Chess, square: string): Move[] {
  if (chess.isGameOver()) return []
  return chess.moves({ square: square as Square, verbose: true })
}

const names: Record<Color, string> = { w: 'White', b: 'Black' }

export function describePosition(chess: Chess): { title: string; detail: string } {
  const side = names[chess.turn()]
  const opponent = names[chess.turn() === 'w' ? 'b' : 'w']

  if (chess.isCheckmate()) return { title: `${opponent} wins`, detail: `${side} is checkmated.` }
  if (chess.isStalemate()) {
    return { title: 'Draw', detail: `Stalemate. ${side} has no legal move and is not in check.` }
  }
  if (chess.isInsufficientMaterial()) {
    return { title: 'Draw', detail: 'Neither side has enough pieces to checkmate.' }
  }
  if (chess.isThreefoldRepetition()) {
    return { title: 'Draw', detail: 'The same position has appeared three times.' }
  }
  if (chess.isDrawByFiftyMoves()) {
    return { title: 'Draw', detail: 'Fifty moves each without a capture or pawn move.' }
  }
  return {
    title: `${side} to move`,
    detail: chess.isCheck() ? `${side} is in check.` : `Move ${chess.moveNumber()}`,
  }
}
