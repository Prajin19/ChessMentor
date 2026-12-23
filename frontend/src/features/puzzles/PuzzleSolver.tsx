import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ApiError } from '../../api/client'
import { Button } from '../../ui/Button'
import { useReducedMotion } from '../../ui/useReducedMotion'
import { Board } from '../game/Board'
import type { MoveInput as Move } from '../game/game'
import { MoveInput } from '../game/MoveInput'
import { nameOf, positionAfter, toEngineMove } from '../game/position'
import { giveUp, requestHint, sendMove, type Outcome, type Puzzle } from './puzzles'

interface PuzzleSolverProps {
  puzzle: Puzzle
  /** True while another puzzle is on its way. */
  loading: boolean
  onNext: () => void
  onProblem: (error: unknown) => void
  themePicker: ReactNode
}

const hintLabels = ['Hint', 'Show the piece', 'Show the move']

export function PuzzleSolver({ puzzle, loading, onNext, onProblem, themePicker }: PuzzleSolverProps) {
  const reducedMotion = useReducedMotion()
  // Starts one move early, so the opponent's last move is seen being played.
  const [moves, setMoves] = useState(() => puzzle.moves.slice(0, -1))
  const [busy, setBusy] = useState(true)
  const [hint, setHint] = useState(puzzle.hint)
  const [message, setMessage] = useState<{ text: string; tone: 'good' | 'bad' } | null>(null)
  const [end, setEnd] = useState<{ outcome: Outcome; gaveUp: boolean } | null>(null)
  const mounted = useRef(true)

  const { chess, lastMove, text } = useMemo(() => positionAfter(puzzle.fen, moves), [puzzle.fen, moves])
  const opponent = puzzle.fen.split(' ')[1]
  const side = opponent === 'w' ? 'Black' : 'White'
  const locked = busy || loading || end !== null

  /** Resolves to false if the puzzle has left the screen meanwhile. */
  async function pause(milliseconds: number) {
    await new Promise((resolve) => setTimeout(resolve, reducedMotion ? 0 : milliseconds))
    return mounted.current
  }

  useEffect(() => {
    mounted.current = true
    const timer = setTimeout(
      () => {
        setMoves(puzzle.moves)
        setBusy(false)
      },
      reducedMotion ? 0 : 500,
    )
    return () => {
      mounted.current = false
      clearTimeout(timer)
    }
    // The solver is replaced, not updated, when the puzzle changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function fail(error: unknown) {
    if (!mounted.current) return
    setMessage({ text: error instanceof ApiError ? error.message : 'Something went wrong. Try again.', tone: 'bad' })
    onProblem(error)
  }

  async function check(before: string[], move: string) {
    setBusy(true)
    setMessage(null)
    setMoves([...before, move])
    try {
      const { correct, reply, outcome } = await sendMove(puzzle.id, before.length, move)
      if (!correct) {
        if (!(await pause(450))) return
        setMoves(before)
        setMessage({ text: 'That’s not it. Look again.', tone: 'bad' })
      } else if (outcome) {
        setEnd({ outcome, gaveUp: false })
      } else if (reply) {
        if (!(await pause(400))) return
        setMoves([...before, move, reply])
        setHint(null)
        setMessage({ text: 'Right. Keep going.', tone: 'good' })
      }
    } catch (error) {
      setMoves(before)
      fail(error)
    } finally {
      setBusy(false)
    }
  }

  function play(input: Move): boolean {
    const move = locked ? null : toEngineMove(chess, input)
    if (!move) return false
    void check(moves, move)
    return true
  }

  async function showHint() {
    setBusy(true)
    try {
      setHint(await requestHint(puzzle.id))
      setMessage(null)
    } catch (error) {
      fail(error)
    } finally {
      setBusy(false)
    }
  }

  async function showSolution() {
    setBusy(true)
    try {
      const outcome = await giveUp(puzzle.id)
      setHint(null)
      setMessage(null)
      setEnd({ outcome, gaveUp: true })
      for (let count = 1; count <= outcome.solution.length; count++) {
        if (!(await pause(700))) return
        setMoves([...moves, ...outcome.solution.slice(0, count)])
      }
    } catch (error) {
      fail(error)
    } finally {
      setBusy(false)
    }
  }

  const marked = end ? [] : hint?.move ? [hint.move.slice(0, 2), hint.move.slice(2, 4)] : hint?.square ? [hint.square] : []

  return (
    <div className="game-layout">
      <section aria-label="Chessboard" className="self-start lg:pr-6">
        <Board
          chess={chess}
          lastMove={lastMove}
          orientation={side === 'White' ? 'white' : 'black'}
          onMove={play}
          locked={locked}
          marked={marked}
        />
      </section>

      <section aria-label="Puzzle" className="flex flex-col gap-4">
        <div aria-live="polite">
          <h2 className="font-serif text-3xl lg:text-4xl">{end ? endTitle(end) : `${side} to move`}</h2>
          {message ? (
            <p className={`mt-1 ${message.tone === 'good' ? 'text-good' : 'text-bad'}`}>{message.text}</p>
          ) : (
            <p className="mt-1 text-muted">{end ? endDetail(end) : `Find the best move for ${side}.`}</p>
          )}
        </div>

        <div className="rounded-lg border border-line bg-surface">
          <div className="p-4">
            {end ? (
              <Result outcome={end.outcome} />
            ) : (
              <>
                <div aria-live="polite">
                  {hint && (
                    <p className="mb-3">
                      {hint.idea}
                      {hint.square && !hint.move && ` Move the piece on ${hint.square}.`}
                      {hint.move && ` Play ${nameOf(chess, hint.move)}.`}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 *:grow">
                  {(hint?.stage ?? 0) < 3 && (
                    <Button disabled={locked} onClick={() => void showHint()}>
                      {hintLabels[hint?.stage ?? 0]}
                    </Button>
                  )}
                  <Button variant="quiet" disabled={locked} onClick={() => void showSolution()}>
                    Show solution
                  </Button>
                </div>
              </>
            )}
            {end && (
              <Button variant="primary" className="mt-4 w-full" autoFocus disabled={busy || loading} onClick={onNext}>
                Next puzzle
              </Button>
            )}
          </div>
          <p className="border-t border-line px-4 py-3">
            <span className="sr-only">Moves: </span>
            {text || '…'}
          </p>
          {!end && <MoveInput disabled={false} onMove={play} />}
        </div>

        <div className="grid gap-3 rounded-lg border border-line bg-surface p-4">
          <p className="flex justify-between gap-3">
            <span className="text-muted">Your puzzle rating</span>
            <span className="font-semibold tabular-nums">{end?.outcome.userRating ?? puzzle.userRating}</span>
          </p>
          {themePicker}
        </div>

        <p className="text-sm text-muted">
          Puzzles from the{' '}
          <a
            className="underline decoration-line underline-offset-4 hover:text-ivory"
            href="https://database.lichess.org/#puzzles"
          >
            Lichess database
          </a>
          .
        </p>
      </section>
    </div>
  )
}

function endTitle({ outcome, gaveUp }: { outcome: Outcome; gaveUp: boolean }) {
  if (gaveUp) return 'The solution'
  return outcome.result === 'SOLVED' ? 'Solved' : outcome.result === 'HELPED' ? 'Solved with help' : 'Solved in the end'
}

function endDetail({ outcome, gaveUp }: { outcome: Outcome; gaveUp: boolean }) {
  if (gaveUp) return 'Watch how it goes, and look for the idea next time.'
  if (outcome.result === 'SOLVED') return 'You found every move yourself.'
  if (outcome.result === 'HELPED') return 'Hints count against your rating.'
  return 'The first wrong move counts, but you worked it out.'
}

function Result({ outcome }: { outcome: Outcome }) {
  const { ratingChange, puzzleRating, themes } = outcome
  const change = ratingChange === 0 ? 'No change' : `${ratingChange > 0 ? '+' : '−'}${Math.abs(ratingChange)}`
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
      <dt className="text-muted">Rating change</dt>
      <dd className="tabular-nums">{change}</dd>
      <dt className="text-muted">Puzzle rating</dt>
      <dd className="tabular-nums">{puzzleRating}</dd>
      {themes.length > 0 && (
        <>
          <dt className="text-muted">Themes</dt>
          <dd>{themes.join(', ')}</dd>
        </>
      )}
    </dl>
  )
}
