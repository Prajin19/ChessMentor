import { create } from 'zustand'
import { useAnalysisStore, reviewedPosition, type Review, type ReviewedPosition } from '../analysis/analysisStore'
import { finalScore } from '../analysis/score'
import { getEngine } from '../analysis/stockfish'
import { chessAt, toUci, type GameLine } from '../game/game'

/** About a second and a half per position. */
const LIMIT = 'nodes 150000'

interface CoachStore {
  /** What the engine said, by the moves that led to the position. */
  positions: Record<string, ReviewedPosition>
  checking: boolean
  failed: boolean
  /** Looks at each position the coach doesn't know yet. */
  check: (lines: GameLine[]) => Promise<void>
}

const keyOf = (line: GameLine) => toUci(line).join(' ')

/** The game review's view of a position if there is one, otherwise the coach's own. */
export const knownPosition = (
  review: Review | null,
  positions: Record<string, ReviewedPosition>,
  line: GameLine,
): ReviewedPosition | undefined => reviewedPosition(review, line) ?? positions[keyOf(line)]

async function look(line: GameLine): Promise<ReviewedPosition> {
  const chess = chessAt(line)
  const final = finalScore(chess)
  if (final) return { score: final }
  const [best] = await getEngine().analyse({
    moves: toUci(line),
    turn: chess.turn(),
    lineCount: 1,
    limit: LIMIT,
    signal: new AbortController().signal,
  })
  if (!best) throw new Error('The engine returned no evaluation.')
  return { score: best.score, best: best.moves }
}

export const useCoachStore = create<CoachStore>()((set, get) => ({
  positions: {},
  checking: false,
  failed: false,

  check: async (lines) => {
    if (get().checking) return
    set({ checking: true, failed: false })
    useAnalysisStore.setState({ coachWaiting: true })
    try {
      for (const line of lines) {
        if (knownPosition(useAnalysisStore.getState().review, get().positions, line)) continue
        const position = await look(line)
        set(({ positions }) => ({ positions: { ...positions, [keyOf(line)]: position } }))
      }
    } catch {
      set({ failed: true })
    } finally {
      set({ checking: false })
      useAnalysisStore.setState({ coachWaiting: false })
    }
  },
}))
