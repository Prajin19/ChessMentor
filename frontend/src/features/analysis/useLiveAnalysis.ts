import { useEffect } from 'react'
import { chessAt, toUci, type GameLine } from '../game/game'
import { useAnalysisStore } from './analysisStore'
import { getEngine } from './stockfish'

/** Analyses the position on the board while the engine is on. Pauses during a review or for the coach. */
export function useLiveAnalysis(line: GameLine) {
  const active = useAnalysisStore((state) => state.engineOn && !state.reviewing && !state.coachWaiting)

  useEffect(() => {
    if (!active) return
    const chess = chessAt(line)
    if (chess.isGameOver()) return

    const { setLive, setFailed } = useAnalysisStore.getState()
    const search = new AbortController()
    getEngine()
      .analyse({
        moves: toUci(line),
        turn: chess.turn(),
        lineCount: 3,
        limit: 'depth 20 movetime 10000',
        signal: search.signal,
        onUpdate: (lines) => setLive(line, lines),
      })
      .catch(() => {
        if (!search.signal.aborted) setFailed()
      })
    return () => search.abort()
  }, [active, line])
}
