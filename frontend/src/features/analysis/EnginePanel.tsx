import { useMemo } from 'react'
import { Button } from '../../ui/Button'
import { Switch } from '../../ui/Switch'
import { VerdictIcon } from '../../ui/VerdictIcon'
import { chessAt, formatEngineLine, type GameLine } from '../game/game'
import { useAnalysisStore, verdictsFor } from './analysisStore'
import { formatScore, type Verdict } from './score'
import { useScore } from './useScore'

interface EnginePanelProps {
  line: GameLine
  /** Leaves out the introduction when there is nothing to report. */
  compact?: boolean
}

export function EnginePanel({ line, compact = false }: EnginePanelProps) {
  const { engineOn, reviewing, review, failed, toggleEngine, startReview, cancelReview } = useAnalysisStore()
  const { score, stale } = useScore(line)
  const hasReport = failed || reviewing || engineOn
  const reviewed = review !== null && !reviewing && review.moves === line.moves

  return (
    <section aria-label="Engine analysis" className="rounded-lg border border-line bg-surface">
      <div className="flex h-14 items-center gap-3 px-3">
        <Switch label="Engine" checked={engineOn} onChange={toggleEngine} />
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
            Turn on the engine to compare the three best lines, or review the whole game to find mistakes.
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
  { verdict: 'brilliant', one: 'brilliant move', many: 'brilliant moves' },
  { verdict: 'great', one: 'great move', many: 'great moves' },
  { verdict: 'inaccuracy', one: 'inaccuracy', many: 'inaccuracies' },
  { verdict: 'mistake', one: 'mistake', many: 'mistakes' },
  { verdict: 'miss', one: 'missed chance', many: 'missed chances' },
  { verdict: 'blunder', one: 'blunder', many: 'blunders' },
]

function ReviewSummary({ line }: { line: GameLine }) {
  const review = useAnalysisStore((state) => state.review)
  const verdicts = verdictsFor(review, line)

  const summary = (side: 0 | 1) => {
    const own = verdicts.filter((_, index) => index % 2 === side)
    const parts = counted.flatMap(({ verdict, one, many }) => {
      const count = own.filter((item) => item === verdict).length
      if (count === 0) return []
      const text = `${count} ${count === 1 ? one : many}`
      return [
        <li key={verdict} title={text} className="flex items-center gap-1 tabular-nums">
          <VerdictIcon verdict={verdict} className="size-5" />
          <span aria-hidden="true">{count}</span>
          <span className="sr-only">{text}</span>
        </li>,
      ]
    })
    return parts.length > 0 ? <ul className="flex flex-wrap gap-x-3">{parts}</ul> : 'No mistakes found'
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
