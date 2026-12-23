import { useMemo } from 'react'
import { Button } from '../../ui/Button'
import { chessAt, formatEngineLine, type GameLine } from '../game/game'
import { useAnalysisStore, verdictsFor } from './analysisStore'
import { formatScore, type Verdict } from './score'
import { useLiveAnalysis } from './useLiveAnalysis'
import { useScore } from './useScore'

interface EnginePanelProps {
  line: GameLine
  /** Leaves out the introduction when there is nothing to report. */
  compact?: boolean
}

export function EnginePanel({ line, compact = false }: EnginePanelProps) {
  useLiveAnalysis(line)
  const { engineOn, reviewing, review, failed, toggleEngine, startReview, cancelReview } = useAnalysisStore()
  const { score, stale } = useScore(line)
  const hasReport = failed || reviewing || engineOn
  const reviewed = review !== null && !reviewing && review.moves === line.moves

  return (
    <section aria-label="Engine analysis" className="rounded-lg border border-line bg-surface">
      <div className="flex h-14 items-center gap-3 px-3">
        <button
          type="button"
          role="switch"
          aria-checked={engineOn}
          onClick={toggleEngine}
          className="group flex h-11 items-center gap-2.5 rounded-md px-1"
        >
          <span className="relative h-6 w-10 rounded-full bg-line transition-colors duration-150 group-aria-checked:bg-square-dark">
            <span className="absolute top-1 left-1 size-4 rounded-full bg-ivory transition-transform duration-150 group-aria-checked:translate-x-4" />
          </span>
          Engine
        </button>
        {score && (
          <span className={`font-semibold tabular-nums ${stale ? 'text-muted' : ''}`}>{formatScore(score)}</span>
        )}
        <div className="ml-auto">
          {reviewing ? (
            <Button variant="quiet" onClick={cancelReview}>
              Cancel
            </Button>
          ) : (
            <Button
              variant="quiet"
              disabled={line.moves.length === 0 || reviewed}
              onClick={() => void startReview(line.moves)}
            >
              {reviewed ? 'Reviewed' : 'Review game'}
            </Button>
          )}
        </div>
      </div>
      <div hidden={compact && !hasReport && !reviewed} className="h-22 border-t border-line px-4 py-2 text-sm">
        {failed ? (
          <p role="alert" className="text-bad">
            The engine could not run. Check your connection, then turn it on or start the review again.
          </p>
        ) : reviewing ? (
          <ReviewProgress />
        ) : engineOn ? (
          <EngineLines line={line} />
        ) : reviewed ? (
          <ReviewSummary line={line} />
        ) : (
          <p className="text-muted">
            Turn on the engine to see the best moves here, or review the whole game to find mistakes.
          </p>
        )}
      </div>
    </section>
  )
}

function EngineLines({ line }: { line: GameLine }) {
  const live = useAnalysisStore((state) => state.live)
  const isOver = useMemo(() => chessAt(line).isGameOver(), [line])
  if (isOver) return <p className="text-muted">The game is over, so there is nothing to analyse.</p>
  if (!live || live.line !== line) return <p className="text-muted">Thinking…</p>

  return (
    <ol aria-label="Best lines">
      {live.lines.map((engineLine, index) => {
        const text = formatEngineLine(line, engineLine.moves)
        return (
          <li key={index} className="flex h-6 items-center gap-3">
            <span className="w-11 shrink-0 text-right font-semibold tabular-nums">
              {formatScore(engineLine.score)}
            </span>
            <span className="truncate text-muted" title={text}>
              {text}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function ReviewProgress() {
  const review = useAnalysisStore((state) => state.review)
  const done = review?.positions.length ?? 0
  const total = (review?.moves.length ?? 0) + 1
  return (
    <>
      <label htmlFor="review-progress">Reviewing the game</label>
      <progress id="review-progress" value={done} max={total} className="review-progress mt-2 block h-1.5 w-full" />
      <p className="mt-1.5 text-muted tabular-nums">
        {done} of {total} positions
      </p>
    </>
  )
}

const counted: { verdict: Verdict; one: string; many: string }[] = [
  { verdict: 'inaccuracy', one: 'inaccuracy', many: 'inaccuracies' },
  { verdict: 'mistake', one: 'mistake', many: 'mistakes' },
  { verdict: 'blunder', one: 'blunder', many: 'blunders' },
]

function ReviewSummary({ line }: { line: GameLine }) {
  const review = useAnalysisStore((state) => state.review)
  const verdicts = verdictsFor(review, line)

  const summary = (side: 0 | 1) => {
    const own = verdicts.filter((_, index) => index % 2 === side)
    const parts = counted.flatMap(({ verdict, one, many }) => {
      const count = own.filter((item) => item === verdict).length
      return count > 0 ? [`${count} ${count === 1 ? one : many}`] : []
    })
    return parts.join(', ') || 'No mistakes found'
  }

  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
      <dt className="text-muted">White</dt>
      <dd>{summary(0)}</dd>
      <dt className="text-muted">Black</dt>
      <dd>{summary(1)}</dd>
    </dl>
  )
}
