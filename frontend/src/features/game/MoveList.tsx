import { useEffect, useRef } from 'react'
import { errorMarks, type Verdict } from '../analysis/score'
import type { GameLine } from './game'

interface MoveListProps {
  line: GameLine
  verdicts: Verdict[]
  onSelect: (ply: number) => void
}

const markColours: Partial<Record<Verdict, string>> = {
  inaccuracy: 'text-inaccuracy',
  mistake: 'text-mistake',
  blunder: 'text-bad',
}

export function MoveList({ line, verdicts, onSelect }: MoveListProps) {
  const scroller = useRef<HTMLDivElement>(null)

  // Scroll the list itself, never the page, so the board stays put on phones.
  useEffect(() => {
    const list = scroller.current
    if (!list) return
    const current = list.querySelector<HTMLElement>('[aria-current]')
    if (!current) {
      list.scrollTop = 0
      return
    }
    const top = current.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop
    list.scrollTop = top - list.clientHeight / 2
  }, [line])

  if (line.moves.length === 0) {
    return (
      <p className="px-4 py-5 text-muted">
        No moves yet. Play on the board, type a move below, or import a game.
      </p>
    )
  }

  const rounds = Array.from({ length: Math.ceil(line.moves.length / 2) }, (_, index) => index)

  return (
    <div ref={scroller} className="max-h-56 overflow-y-auto p-2 lg:h-0 lg:max-h-none lg:min-h-32 lg:grow">
      <ol aria-label="Moves">
        {rounds.map((round) => (
          <li key={round} className="grid grid-cols-[2.5rem_1fr_1fr] items-center gap-1">
            <span className="pr-2 text-right text-sm text-muted tabular-nums">{round + 1}.</span>
            {[round * 2, round * 2 + 1].map((index) => {
              const move = line.moves[index]
              if (!move) return null
              const isCurrent = line.ply === index + 1
              const verdict = verdicts[index]
              const mark = verdict && errorMarks[verdict]
              return (
                <button
                  key={index}
                  type="button"
                  aria-label={mark ? `${move.san}, ${verdict}` : undefined}
                  aria-current={isCurrent ? 'step' : undefined}
                  onClick={() => onSelect(index + 1)}
                  className={`h-9 rounded px-2 text-left ${
                    isCurrent
                      ? 'bg-gold font-semibold text-canvas'
                      : `hover:bg-raised ${index >= line.ply ? 'text-muted' : ''}`
                  }`}
                >
                  {move.san}
                  {mark && (
                    <span className={`ml-1 font-semibold ${isCurrent ? '' : markColours[verdict]}`}>{mark}</span>
                  )}
                </button>
              )
            })}
          </li>
        ))}
      </ol>
    </div>
  )
}
