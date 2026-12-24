import type { Chess, Color } from 'chess.js'

/** Always from White's side: a positive cp value is good for White. */
export type Score =
  | { kind: 'cp'; value: number }
  /** moves is 0 when the mate is already on the board. */
  | { kind: 'mate'; winner: Color; moves: number }

/** The result of a finished game, or null if play can continue. */
export function finalScore(chess: Chess): Score | null {
  if (chess.isCheckmate()) return { kind: 'mate', winner: chess.turn() === 'w' ? 'b' : 'w', moves: 0 }
  return chess.isGameOver() ? { kind: 'cp', value: 0 } : null
}

/**
 * White's chance of winning, 0 to 100. This is the curve Lichess fitted to real
 * games. It matters because losing one pawn is serious in an equal position but
 * changes little when already ten pawns ahead.
 */
export function winPercent(score: Score): number {
  if (score.kind === 'mate') return score.winner === 'w' ? 100 : 0
  const cp = Math.max(-1000, Math.min(1000, score.value))
  return 100 / (1 + Math.exp(-0.00368208 * cp))
}

export function formatScore(score: Score): string {
  if (score.kind === 'mate') {
    if (score.moves === 0) return score.winner === 'w' ? '1–0' : '0–1'
    return `${score.winner === 'w' ? '' : '−'}M${score.moves}`
  }
  const pawns = (Math.abs(score.value) / 100).toFixed(1)
  if (pawns === '0.0') return '0.0'
  return `${score.value > 0 ? '+' : '−'}${pawns}`
}

export function describeScore(score: Score): string {
  if (score.kind === 'mate') {
    const winner = score.winner === 'w' ? 'White' : 'Black'
    return score.moves === 0 ? `${winner} has won` : `${winner} has mate in ${score.moves}`
  }
  const pawns = (Math.abs(score.value) / 100).toFixed(1)
  if (pawns === '0.0') return 'The position is equal'
  return `${score.value > 0 ? 'White' : 'Black'} is ahead by ${pawns} pawns`
}

export type Verdict =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'forced'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder'

export const isError = (verdict: Verdict | undefined) =>
  verdict === 'inaccuracy' || verdict === 'mistake' || verdict === 'miss' || verdict === 'blunder'

/** Finishes a sentence that starts with the move. */
export const verdictText: Record<Verdict, string> = {
  brilliant: 'is a brilliant move',
  great: 'is a great move',
  best: 'is the best move',
  excellent: 'is an excellent move',
  good: 'is a good move',
  book: 'is a book move',
  forced: 'is the only legal move',
  inaccuracy: 'is an inaccuracy',
  mistake: 'is a mistake',
  miss: 'misses a chance',
  blunder: 'is a blunder',
}

/** Judges a move by how much of the mover's winning chance it gave away, in the steps Chess.com publishes. */
export function judgeMove(before: Score, after: Score, mover: Color, wasBest: boolean): Verdict {
  if (wasBest) return 'best'
  const drop = winPercent(before) - winPercent(after)
  const loss = mover === 'w' ? drop : -drop
  if (loss >= 20) return 'blunder'
  if (loss >= 10) return 'mistake'
  if (loss >= 5) return 'inaccuracy'
  if (loss >= 2) return 'good'
  return 'excellent'
}
