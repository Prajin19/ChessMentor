import { Chess } from 'chess.js'
import { create } from 'zustand'
import { chessAt, toUci, type GameLine, type PlayedMove } from '../game/game'
import type { EngineLine } from './engine'
import { inBook } from './book'
import { classifyMove, type ReviewedPosition } from './classify'
import { finalScore, type Verdict } from './score'
import { getEngine } from './stockfish'

export type { ReviewedPosition }

/** One to two seconds per move, which is plenty to spot human mistakes. */
const REVIEW_LIMIT = 'nodes 150000'

/** Remembered from live analysis or the coach, by the moves that led there. */
export interface KnownPosition extends ReviewedPosition {
  depth: number
}

export interface Review {
  moves: PlayedMove[]
  /** positions[n] is the position after n moves. Fills up while the review runs. */
  positions: ReviewedPosition[]
}

const SHOW_BEST = 'chessmentor.show-best-move'

/** On until the visitor turns it off. Some browsers refuse storage, and then it is just not remembered. */
function readShowBest(): boolean {
  try {
    return localStorage.getItem(SHOW_BEST) !== 'off'
  } catch {
    return true
  }
}

function rememberShowBest(on: boolean) {
  try {
    localStorage.setItem(SHOW_BEST, on ? 'on' : 'off')
  } catch {
    // Nothing to do.
  }
}

export interface AnalysisStore {
  engineOn: boolean
  /** Points out the best move on the board before it is played. */
  showBest: boolean
  failed: boolean
  live: { line: GameLine; lines: EngineLine[]; done: boolean } | null
  known: Record<string, KnownPosition>
  review: Review | null
  reviewing: boolean
  /** True while the coach uses the engine. Live analysis pauses so it doesn't wait in line. */
  coachWaiting: boolean
  toggleEngine: () => void
  toggleBest: () => void
  setLive: (line: GameLine, lines: EngineLine[], done?: boolean) => void
  /** Keeps what the engine said, unless it looked deeper before. */
  remember: (line: GameLine, lines: EngineLine[]) => void
  setFailed: () => void
  startReview: (moves: PlayedMove[]) => Promise<void>
  cancelReview: () => void
}

export function reviewedFrom([first, second]: EngineLine[]): ReviewedPosition {
  if (!first) throw new Error('The engine returned no evaluation.')
  return { score: first.score, best: first.moves, second: second?.score }
}

let reviewRun: AbortController | null = null

export const useAnalysisStore = create<AnalysisStore>()((set) => ({
  engineOn: false,
  showBest: readShowBest(),
  failed: false,
  live: null,
  known: {},
  review: null,
  reviewing: false,
  coachWaiting: false,

  toggleEngine: () => set(({ engineOn }) => ({ engineOn: !engineOn, failed: false, live: null })),
  toggleBest: () =>
    set(({ showBest }) => {
      rememberShowBest(!showBest)
      return { showBest: !showBest, failed: false }
    }),
  setLive: (line, lines, done = false) => set({ live: { line, lines, done } }),
  remember: (line, lines) =>
    set(({ known }) => {
      const [first] = lines
      const key = keyOf(line)
      if (!first || (known[key]?.depth ?? 0) >= first.depth) return {}
      return { known: { ...known, [key]: { ...reviewedFrom(lines), depth: first.depth } } }
    }),
  setFailed: () => set({ failed: true, engineOn: false }),

  startReview: async (moves) => {
    reviewRun?.abort()
    const run = new AbortController()
    reviewRun = run
    const positions: ReviewedPosition[] = []
    set({ review: { moves, positions }, reviewing: true, failed: false })

    try {
      for (let ply = 0; ply <= moves.length; ply++) {
        const line = { moves, ply }
        const chess = chessAt(line)
        const final = finalScore(chess)
        if (final) {
          positions.push({ score: final })
        } else {
          const lines = await getEngine().analyse({
            moves: toUci(line),
            turn: chess.turn(),
            // The second line tells whether there was only one good move.
            lineCount: 2,
            limit: REVIEW_LIMIT,
            fresh: ply === 0,
            signal: run.signal,
          })
          positions.push(reviewedFrom(lines))
        }
        set({ review: { moves, positions: [...positions] } })
      }
      set({ reviewing: false })
    } catch {
      // A newer review owns the state if this one was replaced.
      if (reviewRun !== run) return
      set({ review: null, reviewing: false, failed: !run.signal.aborted })
    }
  },

  cancelReview: () => reviewRun?.abort(),
}))

/** How many of the line's moves are the same ones the review looked at. */
function sharedPlies(review: Review, line: GameLine): number {
  let count = 0
  while (count < line.moves.length && line.moves[count] === review.moves[count]) count++
  return count
}

export function reviewedPosition(review: Review | null, line: GameLine): ReviewedPosition | undefined {
  if (!review || line.ply > sharedPlies(review, line)) return undefined
  return review.positions[line.ply]
}

const keyOf = (line: GameLine) => toUci(line).join(' ')

/** The game review's view of a position if there is one, otherwise what the engine said about it before. */
export const knownPosition = (
  review: Review | null,
  known: Record<string, KnownPosition>,
  line: GameLine,
): ReviewedPosition | undefined => reviewedPosition(review, line) ?? known[keyOf(line)]

interface Judged {
  uci: string
  after: ReviewedPosition
  earlier?: ReviewedPosition
  verdict: Verdict
}

/** Positions never change once stored, so each move is judged once, not again on every step of a review. */
const judged = new WeakMap<ReviewedPosition, Judged>()

/** One verdict per move of the line, or undefined where the engine hasn't seen enough. */
export function verdictsFor(
  review: Review | null,
  line: GameLine,
  known: Record<string, KnownPosition> = {},
): (Verdict | undefined)[] {
  const moves = toUci({ ...line, ply: line.moves.length })
  const positions = [...moves, ''].map((_, ply) => knownPosition(review, known, { ...line, ply }))
  if (positions.every((position) => !position)) return moves.map(() => undefined)

  const chess = new Chess()
  return moves.map((uci, index) => {
    const before = positions[index]
    const earlier = positions[index - 1]
    let after = positions[index + 1]
    chess.move(line.moves[index]!)
    // These need no engine.
    if (inBook(chess.fen())) return 'book'
    if (!before) return undefined
    if (!after) {
      const final = finalScore(chess)
      // The best move keeps the score, so there is no need to wait for the engine.
      if (final) after = { score: final }
      else if (before.best?.[0] === uci) after = before
      else return undefined
    }
    const last = judged.get(before)
    if (last?.uci === uci && last.after.score === after.score && last.earlier === earlier) return last.verdict
    const verdict = classifyMove(chessAt({ ...line, ply: index }), uci, { before, after, earlier })
    judged.set(before, { uci, after, earlier, verdict })
    return verdict
  })
}
