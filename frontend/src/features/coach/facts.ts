import { useAnalysisStore, verdictsFor } from '../analysis/analysisStore'
import type { EngineLine } from '../analysis/engine'
import { finalScore, formatScore, judgeMove, type Score } from '../analysis/score'
import { getEngine } from '../analysis/stockfish'
import { chessAt, formatEngineLine, toUci, type GameLine } from '../game/game'

/** About a second and a half per position. */
const LIMIT = 'nodes 150000'
const HISTORY_PLIES = 100

interface LineFacts {
  score: string
  moves: string
}

/** What the coach is told about a position. Matches CoachRequest on the server. */
export interface PositionFacts {
  position: string
  moves: string
  lines: LineFacts[]
  lastMove?: {
    move: string
    position: string
    verdict: string
    score: string
    alternatives: LineFacts[]
  }
}

/** The server expects plain hyphens where the screen shows typographic ones. */
const plainScore = (score: Score) => formatScore(score).replace(/[−–]/g, '-')

/** "2... Qh4", for the move that led to the position on the board. */
export function lastMoveText(line: GameLine): string {
  return formatEngineLine({ ...line, ply: line.ply - 1 }, toUci(line).slice(-1))
}

function analyse(line: GameLine, signal: AbortSignal): Promise<EngineLine[]> {
  return getEngine().analyse({
    moves: toUci(line),
    turn: chessAt(line).turn(),
    lineCount: 2,
    limit: LIMIT,
    signal,
  })
}

const describe = (line: GameLine, lines: EngineLine[]): LineFacts[] =>
  lines.map(({ score, moves }) => ({ score: plainScore(score), moves: formatEngineLine(line, moves, 8) }))

/** Asks the engine about the position and the move before it, so the coach doesn't have to guess. */
export async function gatherFacts(line: GameLine, signal: AbortSignal): Promise<PositionFacts> {
  useAnalysisStore.setState({ coachWaiting: true })
  try {
    const chess = chessAt(line)
    const final = finalScore(chess)
    const lines = final ? [] : await analyse(line, signal)
    const score = final ?? lines[0]?.score
    if (!score) throw new Error('The engine returned no evaluation.')

    const start = Math.max(0, line.ply - HISTORY_PLIES)
    const facts: PositionFacts = {
      position: chess.fen(),
      moves: formatEngineLine({ ...line, ply: start }, toUci(line).slice(start), HISTORY_PLIES),
      lines: describe(line, lines),
    }
    if (line.ply === 0) return facts

    const before = { ...line, ply: line.ply - 1 }
    const alternatives = await analyse(before, signal)
    const best = alternatives[0]
    if (!best) throw new Error('The engine returned no evaluation.')
    const chessBefore = chessAt(before)
    // The verdict on screen wins, so the coach never argues with it.
    const verdict =
      verdictsFor(useAnalysisStore.getState().review, line)[line.ply - 1] ??
      judgeMove(best.score, score, chessBefore.turn(), toUci(line).at(-1) === best.moves[0])
    facts.lastMove = {
      move: lastMoveText(line),
      position: chessBefore.fen(),
      verdict: verdict.toUpperCase(),
      score: plainScore(score),
      alternatives: describe(before, alternatives),
    }
    return facts
  } finally {
    useAnalysisStore.setState({ coachWaiting: false })
  }
}
