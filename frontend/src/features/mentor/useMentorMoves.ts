import { useEffect, useState } from 'react'
import { getEngine } from '../analysis/stockfish'
import { chessAt, toUci } from '../game/game'
import { chooseMove, searchFor } from './mentor'
import { useMentorStore, type MentorGame } from './mentorStore'

/** An answer that comes at once feels like a machine, and is easy to miss. */
const THINKING_MS = 900

/** Plays the mentor's side. */
export function useMentorMoves(): { failed: boolean; retry: () => void } {
  const game = useMentorStore((state) => state.game)
  const [attempt, setAttempt] = useState(0)
  const [failedIn, setFailedIn] = useState<MentorGame | null>(null)

  useEffect(() => {
    if (!game || game.result) return
    const line = { moves: game.moves, ply: game.moves.length }
    const chess = chessAt(line)
    const turn = chess.turn()
    if (turn === game.side) return

    const search = new AbortController()
    let timer = 0
    const pause = new Promise((resolve) => (timer = window.setTimeout(resolve, THINKING_MS)))
    getEngine()
      .analyse({ moves: toUci(line), turn, ...searchFor(game.level, chess.moves().length), signal: search.signal })
      .then(async (lines) => {
        const move = chooseMove(lines, turn, game.level)
        await pause
        if (search.signal.aborted) return
        useMentorStore.getState().move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] })
      })
      .catch(() => {
        if (!search.signal.aborted) setFailedIn(game)
      })
    return () => {
      search.abort()
      window.clearTimeout(timer)
    }
  }, [game, attempt])

  function retry() {
    setFailedIn(null)
    setAttempt(attempt + 1)
  }
  // Any move or take-back starts afresh.
  return { failed: game !== null && failedIn === game, retry }
}
