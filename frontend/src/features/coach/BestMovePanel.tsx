import { useMemo } from 'react'
import { Switch } from '../../ui/Switch'
import { useAnalysisStore } from '../analysis/analysisStore'
import { useBestPlay } from '../analysis/useBestMove'
import { chessAt, formatEngineLine, type GameLine } from '../game/game'
import { whyBest } from './explain'

interface BestMovePanelProps {
  line: GameLine
  /** The coach is open and asks the player to find the move. */
  hidden: boolean
}

/** Says in words what the board acts out, and why it is a good move. */
export function BestMovePanel({ line, hidden }: BestMovePanelProps) {
  const showBest = useAnalysisStore((state) => state.showBest)
  const failed = useAnalysisStore((state) => state.failed)
  const toggleBest = useAnalysisStore((state) => state.toggleBest)
  const position = useBestPlay(line)
  const isOver = useMemo(() => chessAt(line).isGameOver(), [line])
  const shown = showBest && !hidden && !isOver ? position : undefined
  const why = shown ? whyBest(line, shown) : ''

  return (
    <section aria-label="Best move" className="rounded-lg border border-line bg-surface px-3 pb-2">
      <div className="flex h-12 items-center justify-between gap-3">
        <Switch label="Show best move" checked={showBest} onChange={toggleBest} />
        {shown?.best && <span className="truncate font-semibold">{formatEngineLine(line, shown.best, 1)}</span>}
      </div>
      {showBest && (
        // Two lines high from the start, so nothing below it jumps.
        <p className="min-h-10 px-1 text-sm text-muted">
          {hidden
            ? 'Hidden while the coach is open, so you can look for it yourself.'
            : isOver
              ? 'The game is over.'
              : shown
                ? why
                : failed
                  ? 'The engine could not run.'
                  : 'Looking for the best move…'}
        </p>
      )}
    </section>
  )
}
