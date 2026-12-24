import { create } from 'zustand'
import { chessAt, toUci, type GameLine, type PlayedMove } from '../game/game'
import type { EngineLine } from './engine'
import { finalScore, judgeMove, type Score, type Verdict } from './score'
import { getEngine } from './stockfish'

/** Roughly a second per move, which is plenty to spot human mistakes. */
const REVIEW_LIMIT = 'nodes 100000'

export interface ReviewedPosition {
  score: Score
  /** The best play from here in engine notation. Missing once the game is over. */
  best?: string[]
}

export interface Review {
  moves: PlayedMove[]
  /** positions[n] is the position after n moves. Fills up while the review runs. */
  positions: ReviewedPosition[]
}

interface AnalysisStore {
  engineOn: boolean
  failed: boolean
  live: { line: GameLine; lines: EngineLine[] } | null
  review: Review | null
  reviewing: boolean
  /** True while the coach uses the engine. Live analysis pauses so it doesn't wait in line. */
  coachWaiting: boolean
  toggleEngine: () => void
  setLive: (line: GameLine, lines: EngineLine[]) => void
  setFailed: () => void
  startReview: (moves: PlayedMove[]) => Promise<void>
  cancelReview: () => void
}

let reviewRun: AbortController | null = null

export const useAnalysisStore = create<AnalysisStore>()((set) => ({
  engineOn: false,
  failed: false,
  live: null,
  review: null,
  reviewing: false,
  coachWaiting: false,

  toggleEngine: () => set(({ engineOn }) => ({ engineOn: !engineOn, failed: false, live: null })),
  setLive: (line, lines) => set({ live: { line, lines } }),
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
          const [best] = await getEngine().analyse({
            moves: toUci(line),
            turn: chess.turn(),
            lineCount: 1,
            limit: REVIEW_LIMIT,
            fresh: ply === 0,
            signal: run.signal,
          })
          if (!best) throw new Error('The engine returned no evaluation.')
          positions.push({ score: best.score, best: best.moves })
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

/** One verdict per move, stopping where the line leaves the reviewed game. */
export function verdictsFor(review: Review | null, line: GameLine): Verdict[] {
  if (!review) return []
  const verdicts: Verdict[] = []
  const shared = sharedPlies(review, line)
  for (let index = 0; index < shared; index++) {
    const before = review.positions[index]
    const after = review.positions[index + 1]
    if (!before || !after) break
    const [played] = toUci({ moves: line.moves.slice(index, index + 1), ply: 1 })
    verdicts.push(
      judgeMove(before.score, after.score, index % 2 === 0 ? 'w' : 'b', played === before.best?.[0]),
    )
  }
  return verdicts
}
