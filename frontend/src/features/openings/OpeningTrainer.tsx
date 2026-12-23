import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Button, buttonClass } from '../../ui/Button'
import { useReducedMotion } from '../../ui/useReducedMotion'
import { Board } from '../game/Board'
import type { MoveInput as Move } from '../game/game'
import { MoveInput } from '../game/MoveInput'
import { nameOf, positionAfter, toEngineMove } from '../game/position'
import { describeWait, engineMoves, startFen, useSaveReview, type OpeningLine } from './openings'
import { PageTitle } from '../../ui/PageTitle'

interface OpeningTrainerProps {
  line: OpeningLine
  /** The line to train after this one, if any. */
  next: OpeningLine | undefined
  /** Visitors have none, and nothing is saved for them. */
  userId: string | undefined
}

/** Learning shows every move first. Practising asks for it from memory. */
type Mode = 'learn' | 'practise'

export function OpeningTrainer({ line, next, userId }: OpeningTrainerProps) {
  const reducedMotion = useReducedMotion()
  const save = useSaveReview(line, userId)
  const solution = useMemo(() => engineMoves(line), [line])
  const [mode, setMode] = useState<Mode>(line.dueAt === null ? 'learn' : 'practise')
  /** How many moves of the line are on the board. */
  const [ply, setPly] = useState(0)
  /** A wrong move, shown for a moment before it is taken back. */
  const [wrong, setWrong] = useState<string | null>(null)
  /** Moves the user missed or asked to see, as places in the line. */
  const [missed, setMissed] = useState<number[]>([])
  /** Counts the starts. A start in the same instant as an opponent's move must set off that move again. */
  const [run, setRun] = useState(0)

  const heading = useRef<HTMLHeadingElement>(null)
  const { chess, lastMove, text } = useMemo(
    () => positionAfter(startFen, wrong ? [...solution.slice(0, ply), wrong] : solution.slice(0, ply)),
    [solution, ply, wrong],
  )

  const userParity = line.side === 'white' ? 0 : 1
  const finished = ply === solution.length
  const usersTurn = !finished && ply % 2 === userParity && wrong === null
  const expected = solution[ply]
  const stuck = missed.includes(ply)
  const shown = usersTurn && expected !== undefined && (mode === 'learn' || stuck)
  const reasonBefore = line.reasons[Math.floor(ply / 2) - (ply % 2 === userParity ? 1 : 0)]

  // Plays the opponent's moves, and takes wrong ones back.
  useEffect(() => {
    if (finished || usersTurn) return
    const timer = setTimeout(
      () => {
        if (wrong) setWrong(null)
        else setPly(ply + 1)
      },
      reducedMotion ? 0 : wrong ? 600 : 500,
    )
    return () => clearTimeout(timer)
  }, [finished, usersTurn, wrong, ply, run, reducedMotion])

  function start(newMode: Mode) {
    setMode(newMode)
    setPly(0)
    setWrong(null)
    setMissed([])
    setRun((before) => before + 1)
    save.reset()
    heading.current?.focus()
  }

  const miss = () => setMissed((before) => (before.includes(ply) ? before : [...before, ply]))

  function play(input: Move): boolean {
    const move = usersTurn ? toEngineMove(chess, input) : null
    if (!move) return false
    if (move !== expected) {
      if (mode === 'practise') miss()
      setWrong(move)
      return true
    }
    setPly(ply + 1)
    if (ply + 1 === solution.length && mode === 'practise' && userId) save.mutate(missed.length === 0)
    return true
  }

  return (
    <div className="game-layout">
      <section aria-label="Chessboard" className="self-start lg:pr-6">
        <Board
          chess={chess}
          lastMove={lastMove}
          orientation={line.side}
          onMove={play}
          locked={!usersTurn}
          marked={shown ? [expected.slice(0, 2), expected.slice(2, 4)] : []}
        />
      </section>

      <section aria-label="Opening" className="flex flex-col gap-4">
        <div>
          <Link
            to="/openings"
            className="text-sm text-muted underline decoration-line underline-offset-4 hover:text-ivory"
          >
            All openings
          </Link>
          <PageTitle>{line.name}</PageTitle>
          <h2 ref={heading} tabIndex={-1} className="mt-2 font-serif text-3xl outline-none">
            {line.name}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {line.eco}. You play {line.side === 'white' ? 'White' : 'Black'}.
          </p>
          <p className="mt-3 max-w-prose">{line.idea}</p>
        </div>

        <div className="rounded-lg border border-line bg-surface">
          <div aria-live="polite" className="grid gap-2 p-4">
            {finished ? (
              <Result
                mode={mode}
                missed={missed.map((place) => positionAfter(startFen, solution.slice(0, place + 1)).text)}
                lastReason={line.reasons.at(-1)!}
              />
            ) : (
              <>
                {/* Explains the move just played. While learning, the next move is what matters. */}
                {mode === 'practise' && !stuck && !wrong && reasonBefore && <p>{reasonBefore}</p>}
                {wrong && <p className="text-bad">That isn’t the move in this line.</p>}
                {shown ? (
                  <p>
                    <strong className="font-semibold">Play {nameOf(chess, expected)}.</strong>{' '}
                    {line.reasons[Math.floor(ply / 2)]}
                  </p>
                ) : (
                  usersTurn && (
                    <p className="text-muted">
                      {ply < 2 ? 'Play the line from memory. What is your first move?' : 'What do you play now?'}
                    </p>
                  )
                )}
                {!usersTurn && !wrong && <p className="text-muted">Your opponent moves…</p>}
              </>
            )}
          </div>
          <p className="border-t border-line px-4 py-3">
            <span className="sr-only">Moves: </span>
            {text || 'No moves yet'}
          </p>
          {!finished && <MoveInput key={mode} disabled={false} onMove={play} />}
        </div>

        {finished ? (
          <div className="grid gap-2">
            {mode === 'practise' && userId && (
              <p role="status" className={save.isError ? 'text-bad' : 'text-muted'}>
                {save.isError
                  ? `This wasn’t saved. ${save.error.message}`
                  : save.data
                    ? `This line comes back ${describeWait(save.data.dueAt)}.`
                    : 'Saving…'}
              </p>
            )}
            {mode === 'practise' && !userId && (
              <p className="text-muted">
                <Link
                  to="/register"
                  state={{ from: '/openings' }}
                  className="text-ivory underline decoration-line underline-offset-4"
                >
                  Create a free account
                </Link>{' '}
                to be reminded when this line is due.
              </p>
            )}
            {mode === 'learn' ? (
              <Button variant="primary" onClick={() => start('practise')}>
                Now play it from memory
              </Button>
            ) : (
              <>
                {next && (
                  <Link to={`/openings/${next.slug}`} className={buttonClass('primary')}>
                    {next.due ? 'Next line' : 'Learn a new line'}
                  </Link>
                )}
                <Button disabled={save.isPending} onClick={() => start('practise')}>
                  Practise again
                </Button>
              </>
            )}
          </div>
        ) : mode === 'learn' ? (
          <Button variant="quiet" onClick={() => start('practise')}>
            I know it already, test me
          </Button>
        ) : (
          <div className="flex flex-wrap gap-2 *:grow">
            <Button disabled={!usersTurn || stuck} onClick={miss}>
              Show the move
            </Button>
            <Button variant="quiet" onClick={() => start('learn')}>
              Learn it again
            </Button>
          </div>
        )}
      </section>
    </div>
  )
}

function Result({ mode, missed, lastReason }: { mode: Mode; missed: string[]; lastReason: string }) {
  if (mode === 'learn') {
    return (
      <>
        <p>{lastReason}</p>
        <p className="text-muted">That is the whole line.</p>
      </>
    )
  }
  if (missed.length === 0) return <p className="text-good">Every move was right.</p>
  return (
    <>
      <p>You missed {missed.length === 1 ? 'one move' : `${missed.length} moves`}. Remember:</p>
      <ul className="grid gap-1">
        {missed.map((line) => (
          <li key={line} className="text-muted">
            {line.split(' ').slice(0, -1).join(' ')} <strong className="text-ivory">{line.split(' ').at(-1)}</strong>
          </li>
        ))}
      </ul>
    </>
  )
}
