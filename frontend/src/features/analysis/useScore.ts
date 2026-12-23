import { useMemo } from 'react'
import { chessAt, type GameLine } from '../game/game'
import { reviewedPosition, useAnalysisStore } from './analysisStore'
import { finalScore, type Score } from './score'

interface CurrentScore {
  score: Score | null
  /** True while the engine has not answered yet for the position shown. */
  stale: boolean
}

/** The best score known for the position on the board, or null with nothing to show. */
export function useScore(line: GameLine): CurrentScore {
  const engineOn = useAnalysisStore((state) => state.engineOn)
  const live = useAnalysisStore((state) => state.live)
  const review = useAnalysisStore((state) => state.review)
  const final = useMemo(() => finalScore(chessAt(line)), [line])

  const reviewed = reviewedPosition(review, line)?.score
  if (final) return { score: engineOn || reviewed ? final : null, stale: false }

  const liveScore = live?.lines[0]?.score
  if (engineOn && liveScore && live.line === line) return { score: liveScore, stale: false }
  if (reviewed) return { score: reviewed, stale: false }
  // Hold the previous score for a moment, so the bar glides instead of blinking.
  if (engineOn && liveScore) return { score: liveScore, stale: true }
  return { score: null, stale: false }
}
