import { useEffect } from 'react'
import { chessAt, toUci, type GameLine } from '../game/game'
import { knownPosition, reviewedPosition, useAnalysisStore } from './analysisStore'
import type { EngineLine } from './engine'
import { getEngine } from './stockfish'

/** Pointing out one move needs less work than the engine panel, which saves a phone's battery. */
const LIGHT_LIMIT = 'depth 16 movetime 3000'

/** What a cut-off search must have reached to be worth keeping. */
const USEFUL_DEPTH = 10

/**
 * Analyses the position on the board while the engine is on, or to find the best move.
 * Pauses during a review or for the coach.
 */
export function useLiveAnalysis(line: GameLine, wantsBest: boolean) {
  const engineOn = useAnalysisStore((state) => state.engineOn)
  const active = useAnalysisStore(
    (state) =>
      !state.reviewing &&
      !state.coachWaiting &&
      !state.failed &&
      // A reviewed game already has its best moves.
      (state.engineOn || (wantsBest && !reviewedPosition(state.review, line)?.best)),
  )

  useEffect(() => {
    if (!active) return
    const chess = chessAt(line)
    if (chess.isGameOver()) return

    const { setLive, setFailed, remember } = useAnalysisStore.getState()
    const search = new AbortController()
    let latest: EngineLine[] = []
    getEngine()
      .analyse({
        moves: toUci(line),
        turn: chess.turn(),
        lineCount: engineOn ? 3 : 2,
        limit: engineOn ? 'depth 20 movetime 10000' : LIGHT_LIMIT,
        signal: search.signal,
        onUpdate: (lines) => {
          latest = lines
          setLive(line, lines)
        },
      })
      .then(async (lines) => {
        latest = []
        setLive(line, lines, true)
        remember(line, lines)

        // After quick moves the engine may never have seen where this move came from, and can't judge it.
        const start = { ...line, ply: line.ply - 1 }
        const { review, known } = useAnalysisStore.getState()
        if (line.ply === 0 || knownPosition(review, known, start)) return
        const missing = await getEngine().analyse({
          moves: toUci(start),
          turn: chess.turn() === 'w' ? 'b' : 'w',
          lineCount: 2,
          limit: LIGHT_LIMIT,
          signal: search.signal,
        })
        remember(start, missing)
      })
      .catch(() => {
        if (!search.signal.aborted) setFailed()
      })
    return () => {
      search.abort()
      // The player was quicker than the engine.
      if ((latest[0]?.depth ?? 0) >= USEFUL_DEPTH) remember(line, latest)
    }
  }, [active, engineOn, line])
}
