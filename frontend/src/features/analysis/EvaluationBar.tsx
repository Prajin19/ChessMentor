import type { GameLine } from '../game/game'
import { describeScore, winPercent } from './score'
import { useScore } from './useScore'

interface EvaluationBarProps {
  line: GameLine
  orientation: 'white' | 'black'
}

/** White's share of the winning chances, filled from White's side of the board. */
export function EvaluationBar({ line, orientation }: EvaluationBarProps) {
  const { score } = useScore(line)
  // Keeps its space when empty, so the board never shifts.
  if (!score) return <div className="w-3 shrink-0 lg:w-4" />

  return (
    <div
      role="img"
      aria-label={`Evaluation: ${describeScore(score)}`}
      className="relative w-3 shrink-0 overflow-hidden rounded-sm bg-raised lg:w-4"
    >
      <div
        className={`absolute inset-0 bg-ivory transition-transform duration-300 ease-out ${
          orientation === 'white' ? 'origin-bottom' : 'origin-top'
        }`}
        style={{ transform: `scaleY(${winPercent(score) / 100})` }}
      />
      <div className="absolute inset-x-0 top-1/2 h-px bg-gold" />
    </div>
  )
}
