import { create } from 'zustand'
import { knownPosition, useAnalysisStore } from '../analysis/analysisStore'
import { finalScore } from '../analysis/score'
import { getEngine } from '../analysis/stockfish'
import { chessAt, toUci, type GameLine } from '../game/game'

/** About a second and a half per position. */
const LIMIT = 'nodes 200000'

interface CoachStore {
  checking: boolean
  failed: boolean
  /** Looks at each position the coach doesn't know yet. */
  check: (lines: GameLine[]) => Promise<void>
}

async function look(line: GameLine) {
  const chess = chessAt(line)
  const { remember } = useAnalysisStore.getState()
  const final = finalScore(chess)
  if (final) return remember(line, [{ score: final, depth: Infinity, moves: [] }])
  const lines = await getEngine().analyse({
    moves: toUci(line),
    turn: chess.turn(),
    lineCount: 2,
    limit: LIMIT,
    signal: new AbortController().signal,
  })
  if (lines.length === 0) throw new Error('The engine returned no evaluation.')
  remember(line, lines)
}

export const useCoachStore = create<CoachStore>()((set, get) => ({
  checking: false,
  failed: false,

  check: async (lines) => {
    if (get().checking) return
    set({ checking: true, failed: false })
    useAnalysisStore.setState({ coachWaiting: true })
    try {
      for (const line of lines) {
        const { review, known } = useAnalysisStore.getState()
        if (!knownPosition(review, known, line)) await look(line)
      }
    } catch {
      set({ failed: true })
    } finally {
      set({ checking: false })
      useAnalysisStore.setState({ coachWaiting: false })
    }
  },
}))
