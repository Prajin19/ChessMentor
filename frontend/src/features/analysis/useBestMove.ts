import type { GameLine } from '../game/game'
import { reviewedPosition, useAnalysisStore, type AnalysisStore, type ReviewedPosition } from './analysisStore'

/** Below this the engine still changes its mind often, and the preview would start over. */
const READY_DEPTH = 12

function bestPlay({ live, review }: AnalysisStore, line: GameLine): string[] | undefined {
  const first = live?.line === line ? live.lines[0] : undefined
  if (first && (live?.done || first.depth >= READY_DEPTH)) return first.moves
  return reviewedPosition(review, line)?.best
}

/**
 * The best move from the position on the board, such as "e2e4", once the engine is reasonably
 * sure. Only a different move draws the board again, and not everything the engine reports.
 */
export const useBestMove = (line: GameLine): string | undefined =>
  useAnalysisStore((state) => bestPlay(state, line)?.[0])

/** The same with the score and the moves that follow, for explaining it. */
export function useBestPlay(line: GameLine): ReviewedPosition | undefined {
  const best = useAnalysisStore((state) => bestPlay(state, line))
  const { live, review } = useAnalysisStore.getState()
  if (!best) return undefined
  const first = live?.line === line ? live.lines[0] : undefined
  return first?.moves === best ? { score: first.score, best } : reviewedPosition(review, line)
}
