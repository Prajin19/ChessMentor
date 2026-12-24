import { Chess, type Move } from 'chess.js'
import { bestCapture, exchange, fromUci, values } from '../coach/tactics'
import { inBook } from './book'
import { judgeMove, winPercent, type Score, type Verdict } from './score'

/** What the engine said about a position. */
export interface ReviewedPosition {
  score: Score
  /** The best play from here in engine notation. Missing once the game is over. */
  best?: string[]
  /** What the second-best move leads to. Missing if there is only one legal move. */
  second?: Score
}

interface Positions {
  before: ReviewedPosition
  after: ReviewedPosition
  /** The position before the opponent's last move. */
  earlier?: ReviewedPosition
}

/** Losing, about equal or winning. */
const outcome = (chance: number) => (chance < 35 ? 0 : chance > 65 ? 2 : 1)

/**
 * The category of a move, after the rules Chess.com publishes. Those leave out the
 * numbers for brilliant, great and miss, so the numbers for these three are our own.
 */
export function classifyMove(start: Chess, uci: string, { before, after, earlier }: Positions): Verdict {
  const mover = start.turn()
  const chance = (score: Score) => (mover === 'w' ? winPercent(score) : 100 - winPercent(score))
  const move = new Chess(start.fen()).move(fromUci(uci))
  if (inBook(move.after)) return 'book'
  if (start.moves().length === 1) return 'forced'

  const wasBest = uci === before.best?.[0]
  const verdict = judgeMove(before.score, after.score, mover, wasBest)
  const possible = chance(before.score)
  const reached = wasBest ? possible : chance(after.score)

  if (verdict === 'best' || verdict === 'excellent') {
    // What the player would have had without finding this move.
    const other = wasBest ? before.second : before.score
    if (!other) return verdict
    const without = chance(other)
    if (reached >= 45 && without < 90 && isSacrifice(move)) return 'brilliant'
    const gap = possible - without
    const critical = gap >= 20 || (gap >= 10 && outcome(possible) !== outcome(without))
    const last = start.history({ verbose: true }).at(-1)
    const takesBack = last?.captured !== undefined && last.to === move.to
    // Anyone would take a piece that is free.
    const obvious = move.captured !== undefined && (takesBack || exchange(new Chess(move.before), move) > 0)
    return wasBest && critical && !obvious ? 'great' : verdict
  }

  if ((verdict === 'mistake' || verdict === 'blunder') && earlier) {
    const had = chance(earlier.score)
    // The opponent slipped, and this move gives the better result away again without making things worse than before.
    if (possible - had >= 10 && reached >= had - 5 && outcome(reached) < outcome(possible)) return 'miss'
  }
  return verdict
}

/** True if the opponent can win a piece for less, and taking it can't simply be answered by taking something else. */
function isSacrifice(move: Move): boolean {
  const chess = new Chess(move.after)
  const offer = bestCapture(chess)
  if (!offer || offer.move.captured === 'p') return false
  const price = offer.gain - (move.captured ? values[move.captured] : 0)
  if (price < 2) return false

  chess.move(offer.move)
  const elsewhere = chess
    .moves({ verbose: true })
    .filter(({ captured, to }) => captured && to !== offer.move.to)
    .map((reply) => exchange(chess, reply))
  return price - Math.max(0, ...elsewhere) >= 2
}
