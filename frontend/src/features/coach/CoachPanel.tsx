import type { Color } from 'chess.js'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../ui/Button'
import { knownPosition, useAnalysisStore, verdictsFor } from '../analysis/analysisStore'
import { chessAt, formatEngineLine, toUci, type GameLine } from '../game/game'
import { useCoachStore } from './coachStore'
import { explainMove, hintsFor, patterns, practiceFor, type Explanation } from './explain'

interface CoachPanelProps {
  line: GameLine
  /** The side at the bottom of the board, taken to be the player's. */
  side: 'white' | 'black'
  onGoTo: (ply: number) => void
}

const link = 'inline-flex min-h-11 items-center underline underline-offset-4 hover:text-ivory'

export function CoachPanel({ line, side, onGoTo }: CoachPanelProps) {
  const [view, setView] = useState<'move' | 'practice'>('move')
  return (
    <div
      role="region"
      aria-label="Coach"
      tabIndex={0}
      className="max-h-128 overflow-y-auto lg:h-0 lg:max-h-none lg:min-h-48 lg:grow"
    >
      <div role="group" aria-label="Coach topic" className="grid grid-cols-2 gap-1 border-b border-line p-2">
        {(['move', 'practice'] as const).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={view === name}
            onClick={() => setView(name)}
            className="h-11 rounded-md px-3 text-muted transition-colors duration-150 hover:text-ivory aria-pressed:bg-raised aria-pressed:font-semibold aria-pressed:text-ivory"
          >
            {name === 'move' ? 'This move' : 'What to practise'}
          </button>
        ))}
      </div>
      {view === 'move' ? (
        // A new position starts with its answers hidden again.
        <ThisMove key={toUci(line).join(' ')} line={line} onGoTo={onGoTo} />
      ) : (
        <Practice
          line={line}
          side={side === 'white' ? 'w' : 'b'}
          onGoTo={(ply) => {
            onGoTo(ply)
            setView('move')
          }}
        />
      )}
    </div>
  )
}

function ThisMove({ line, onGoTo }: Pick<CoachPanelProps, 'line' | 'onGoTo'>) {
  const review = useAnalysisStore((state) => state.review)
  const reviewing = useAnalysisStore((state) => state.reviewing)
  const known = useAnalysisStore((state) => state.known)
  const { checking, failed, check } = useCoachStore()
  const [hintAsked, setHintAsked] = useState(false)
  const isOver = useMemo(() => chessAt(line).isGameOver(), [line])

  const start = useMemo(() => ({ ...line, ply: line.ply - 1 }), [line])
  const after = knownPosition(review, known, line)
  const before = line.ply > 0 ? knownPosition(review, known, start) : undefined
  const explanation = useMemo(
    () => (before && after ? explainMove(line, before, after, verdictsFor(review, line, known)[line.ply - 1]) : null),
    [line, before, after, review, known],
  )
  const busy = checking || reviewing
  const moveText = line.ply > 0 ? formatEngineLine(start, toUci(line).slice(-1)) : ''

  return (
    <div className="p-4">
      <div aria-live="polite">
        {explanation && <MoveExplanation explanation={explanation} onRetry={() => onGoTo(line.ply - 1)} />}
        {!explanation && line.ply === 0 && (
          <p className="text-muted">
            Play a move or import a game. The coach then explains your mistakes and helps you find better moves.
          </p>
        )}
        {!explanation && line.ply > 0 && !busy && (
          <p className="text-muted">The coach checks the move with the chess engine, then says what it did.</p>
        )}
        {checking && <p className="text-muted">Checking the position with the engine…</p>}
        {reviewing && !explanation && <p className="text-muted">The game review will reach this move soon.</p>}
      </div>
      {failed && !busy && (
        <p role="alert" className="mt-3 text-bad">
          The chess engine could not check this position. Try again.
        </p>
      )}
      {!explanation && line.ply > 0 && (
        <Button className="mt-4 w-full" disabled={busy} onClick={() => void check([start, line])}>
          Explain {moveText}
        </Button>
      )}

      {!isOver && (
        <div className="mt-5 border-t border-line pt-4">
          <h3 className="font-semibold">Your next move</h3>
          {hintAsked && after ? (
            <Hints hints={hintsFor(line, after)} answer={formatEngineLine(line, after.best ?? [], 5)} />
          ) : (
            <Button
              className="mt-3 w-full"
              disabled={busy && !after}
              onClick={() => {
                setHintAsked(true)
                void check([line])
              }}
            >
              Give me a hint
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

function MoveExplanation({ explanation, onRetry }: { explanation: Explanation; onRetry: () => void }) {
  const { title, reasons, pattern, better } = explanation
  const [helping, setHelping] = useState(false)
  return (
    <>
      <h3 className="font-serif text-xl">{title}</h3>
      {reasons.map((reason) => (
        <p key={reason} className="mt-2 leading-relaxed wrap-break-word">
          {reason}
        </p>
      ))}
      {pattern && (
        <p className="mt-3 text-muted">
          <span className="font-semibold text-ivory">Next time:</span> {patterns[pattern].tip}
        </p>
      )}
      {better &&
        (helping ? (
          <>
            <h4 className="mt-4 font-semibold">The better move</h4>
            <Hints hints={better.hints} answer={better.line} />
          </>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2 *:grow">
            <Button onClick={onRetry}>Try again on the board</Button>
            <Button onClick={() => setHelping(true)}>Help me find a better move</Button>
          </div>
        ))}
    </>
  )
}

/** Shows one more hint at a time, then the answer. */
function Hints({ hints, answer }: { hints: string[]; answer: string }) {
  const [shown, setShown] = useState(1)
  return (
    <div aria-live="polite">
      {hints.slice(0, shown).map((hint) => (
        <p key={hint} className="mt-2 leading-relaxed">
          {hint}
        </p>
      ))}
      {shown > hints.length ? (
        <p className="mt-2 font-semibold wrap-break-word">{answer}</p>
      ) : (
        <Button className="mt-3 w-full" onClick={() => setShown(shown + 1)}>
          {shown === hints.length ? 'Show the move' : 'Another hint'}
        </Button>
      )}
    </div>
  )
}

function Practice({ line, side, onGoTo }: { line: GameLine; side: Color; onGoTo: (ply: number) => void }) {
  const { review, reviewing, startReview } = useAnalysisStore()
  const reviewed = review !== null && !reviewing && review.moves === line.moves
  const practice = useMemo(() => (reviewed ? practiceFor(review, line, side) : null), [reviewed, review, line, side])
  const sideName = side === 'w' ? 'White' : 'Black'

  if (!practice) {
    return (
      <div className="p-4">
        <p className="text-muted">
          {line.moves.length === 0
            ? 'Play or import a game first. The coach then finds what your mistakes have in common.'
            : reviewing
              ? 'The coach is ready when the review ends.'
              : 'The coach reviews the whole game, then shows what your mistakes have in common.'}
        </p>
        {line.moves.length > 0 && !reviewing && (
          <Button className="mt-4 w-full" onClick={() => void startReview(line.moves)}>
            Review the game
          </Button>
        )}
      </div>
    )
  }

  const unnamed = practice.mistakes - practice.points.reduce((sum, { plies }) => sum + plies.length, 0)
  return (
    <div className="p-4">
      <p className="text-muted">
        {practice.mistakes === 0
          ? `The review found no mistakes by ${sideName}.`
          : practice.points.length === 0
            ? `${sideName}’s mistakes had no clear pattern. Step through them to see what was better.`
            : `What went wrong for ${sideName}, most frequent first.`}{' '}
        Flip the board to see the other side.
      </p>
      {practice.points.length > 0 && unnamed > 0 && (
        <p className="mt-2 text-muted">
          {unnamed} of the {practice.mistakes} mistakes had no clear pattern.
        </p>
      )}
      <ul>
        {practice.points.map(({ pattern, plies }) => {
          const { name, tip, theme, lesson } = patterns[pattern]
          return (
            <li key={pattern} className="mt-4 border-t border-line pt-4">
              <h3 className="font-semibold">{name}</h3>
              <p className="mt-1 leading-relaxed text-muted">{tip}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {plies.map((ply) => (
                  <Button key={ply} aria-label={`Go to ${moveAt(line, ply)}`} onClick={() => onGoTo(ply)}>
                    {moveAt(line, ply)}
                  </Button>
                ))}
              </div>
              <p className="mt-1 flex flex-wrap gap-x-5">
                <Link className={link} to={theme ? `/puzzles?theme=${theme}` : '/puzzles'}>
                  Practise with puzzles
                </Link>
                {lesson && (
                  <Link className={link} to={`/lessons/${lesson.slug}`}>
                    Lesson: {lesson.title}
                  </Link>
                )}
              </p>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const moveAt = (line: GameLine, ply: number) =>
  formatEngineLine({ ...line, ply: ply - 1 }, toUci({ ...line, ply }).slice(-1))
