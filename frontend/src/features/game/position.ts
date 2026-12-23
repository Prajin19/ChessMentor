import { Chess } from 'chess.js'
import type { MoveInput, PlayedMove } from './game'

export interface Position {
  chess: Chess
  lastMove?: PlayedMove
  /** The moves so far, such as "24. Qxe7 Rb1 25. Nc1". */
  text: string
}

/** Replays moves in engine notation, such as e7e8q, from any position. */
export function positionAfter(fen: string, moves: string[]): Position {
  const chess = new Chess(fen)
  const parts: string[] = []
  let lastMove: PlayedMove | undefined
  for (const uci of moves) {
    if (chess.turn() === 'w') parts.push(`${chess.moveNumber()}.`)
    else if (parts.length === 0) parts.push(`${chess.moveNumber()}...`)
    lastMove = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    parts.push(lastMove.san)
  }
  return { chess, lastMove, text: parts.join(' ') }
}

/** The move in engine notation, or null if it isn't legal. */
export function toEngineMove(chess: Chess, move: MoveInput): string | null {
  try {
    return new Chess(chess.fen()).move(move).lan
  } catch {
    return null
  }
}

/** Turns e6e7 into Qxe7. */
export const nameOf = (chess: Chess, move: string) =>
  chess.moves({ verbose: true }).find(({ lan }) => lan === move)?.san ?? move
