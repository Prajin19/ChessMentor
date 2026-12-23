import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Button, buttonClass } from '../../ui/Button'
import { useReducedMotion } from '../../ui/useReducedMotion'
import { Board } from '../game/Board'
import type { MoveInput as Move } from '../game/game'
import { MoveInput } from '../game/MoveInput'
import { nameOf, positionAfter, toEngineMove } from '../game/position'
import { useSaveProgress, type Lesson, type PlayStep, type Step } from './lessons'

interface LessonPlayerProps {
  lesson: Lesson
  /** Visitors have none, and nothing is saved for them. */
  userId: string | undefined
}

interface Message {
  text: string
  tone: 'good' | 'bad'
}

const isPlay = (step: Step): step is PlayStep => step.type === 'follow' || step.type === 'find'

export function LessonPlayer({ lesson, userId }: LessonPlayerProps) {
  const { steps } = lesson
  const reducedMotion = useReducedMotion()
  const save = useSaveProgress(lesson, userId)
  // A completed lesson starts over. An unfinished one goes on where it stopped.
  const [index, setIndex] = useState(lesson.completed ? 0 : Math.min(lesson.stepsDone, steps.length - 1))
  const [stepsDone, setStepsDone] = useState(lesson.completed ? steps.length : lesson.stepsDone)
  const [finished, setFinished] = useState(false)

  // These belong to the current step.
  const [moves, setMoves] = useState<string[]>([])
  const [solved, setSolved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [hints, setHints] = useState(0)
  const [message, setMessage] = useState<Message | null>(null)

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  const step = steps[index]!
  const { chess, lastMove } = useMemo(() => positionAfter(step.fen, moves), [step.fen, moves])
  const canContinue = step.type === 'read' || solved || index < stepsDone
  const waitingForMove = isPlay(step) && !solved && !busy
  const expected = isPlay(step) ? step.moves[moves.length] : undefined

  function goTo(next: number) {
    clearTimeout(timer.current)
    setIndex(next)
    setMoves([])
    setSolved(false)
    setBusy(false)
    setHints(0)
    setMessage(null)
    // Screen readers then read the new step, and the page scrolls to it on phones.
    heading.current?.focus()
  }

  function goOn() {
    if (index + 1 > stepsDone) {
      setStepsDone(index + 1)
      if (userId) save.mutate(index + 1)
    }
    if (index + 1 < steps.length) goTo(index + 1)
    else setFinished(true)
  }

  /** Runs at once for people who asked for less motion. */
  function later(milliseconds: number, action: () => void) {
    setBusy(true)
    timer.current = setTimeout(
      () => {
        setBusy(false)
        action()
      },
      reducedMotion ? 0 : milliseconds,
    )
  }

  function play(input: Move): boolean {
    const move = waitingForMove ? toEngineMove(chess, input) : null
    if (!move || !isPlay(step)) return false

    const played = [...moves, move]
    const last = moves.length === step.moves.length - 1
    const mates = (line: string[]) => positionAfter(step.fen, line).chess.isCheckmate()
    const right =
      move === expected || (last && (step.accept?.includes(move) || (mates(step.moves) && mates(played))))

    setMoves(played)
    if (!right) {
      const text =
        step.wrong?.[move] ??
        (step.type === 'follow' ? 'That move is legal, but it isn’t the one to practise here.' : 'Not quite. Look again.')
      setMessage({ text, tone: 'bad' })
      later(600, () => setMoves(moves))
    } else if (last) {
      setSolved(true)
      setMessage({ text: step.success, tone: 'good' })
    } else {
      setHints(0)
      setMessage({ text: 'Right. Keep going.', tone: 'good' })
      later(500, () => setMoves([...played, step.moves[played.length]!]))
    }
    return true
  }

  function marks(): string[] {
    if (step.type === 'read') return step.marks ?? []
    if (!expected || solved || hints < 2) return []
    return [expected.slice(0, 2), expected.slice(2, 4)]
  }

  if (finished) return <Finished lesson={lesson} saved={userId !== undefined && !save.isError} visitor={!userId} />

  return (
    <div className="game-layout">
      <section aria-label="Chessboard" className="self-start lg:pr-6">
        <Board
          chess={chess}
          lastMove={lastMove}
          orientation="white"
          onMove={play}
          locked={!waitingForMove}
          marked={marks()}
        />
      </section>

      <section aria-label="Lesson" className="flex flex-col gap-4">
        <div>
          <div className="flex items-baseline justify-between gap-3 text-sm text-muted">
            <Link to="/lessons" className="underline decoration-line underline-offset-4 hover:text-ivory">
              {lesson.title}
            </Link>
            <span className="shrink-0 tabular-nums">
              Step {index + 1} of {steps.length}
            </span>
          </div>
          <progress
            aria-label="Lesson progress"
            className="review-progress mt-3 block h-1 w-full"
            value={index + (canContinue ? 1 : 0)}
            max={steps.length}
          />
        </div>

        <div>
          <h2 ref={heading} tabIndex={-1} className="font-serif text-3xl outline-none lg:text-4xl">
            {step.title}
          </h2>
          {step.text.split('\n\n').map((paragraph) => (
            <p key={paragraph} className="mt-3 max-w-prose leading-relaxed">
              {paragraph}
            </p>
          ))}
        </div>

        {step.type === 'choose' && (
          <div role="group" aria-label="Answers" className="grid gap-2">
            {step.options.map((option) => (
              <button
                key={option.text}
                type="button"
                disabled={solved}
                onClick={() => {
                  setSolved(option.right === true)
                  setMessage({ text: option.reply, tone: option.right ? 'good' : 'bad' })
                }}
                className={`min-h-11 rounded-md border bg-surface px-4 py-2 text-left transition-colors duration-150 not-disabled:hover:bg-raised ${
                  solved && option.right ? 'border-good' : 'border-line'
                } ${solved && !option.right ? 'opacity-40' : ''}`}
              >
                {option.text}
              </button>
            ))}
          </div>
        )}

        <div aria-live="polite" className="empty:hidden">
          {message && <p className={message.tone === 'good' ? 'text-good' : 'text-bad'}>{message.text}</p>}
          {isPlay(step) && !solved && hints > 0 && (
            <p className={message ? 'mt-2' : ''}>
              {step.hint}
              {hints > 1 && expected && !busy && ` Play ${nameOf(chess, expected)}.`}
            </p>
          )}
        </div>

        {isPlay(step) && !solved && (
          <div className="rounded-lg border border-line bg-surface">
            {hints < 2 && (
              <div className="p-3 pb-0">
                <Button className="w-full" disabled={busy} onClick={() => setHints(hints + 1)}>
                  {hints === 0 ? 'Hint' : 'Show the move'}
                </Button>
              </div>
            )}
            <div className={hints < 2 ? '*:border-t-0' : ''}>
              <MoveInput key={index} disabled={false} onMove={play} />
            </div>
          </div>
        )}

        <div className="flex gap-2">
          <Button variant="quiet" disabled={index === 0} onClick={() => goTo(index - 1)}>
            Back
          </Button>
          <Button variant="primary" className="flex-1" disabled={!canContinue} onClick={goOn}>
            {index + 1 < steps.length ? 'Continue' : 'Finish lesson'}
          </Button>
        </div>
        {save.isError && (
          <p role="alert" className="text-sm text-bad">
            Your progress wasn’t saved. {save.error.message}
          </p>
        )}
      </section>
    </div>
  )
}

function Finished({ lesson, saved, visitor }: { lesson: Lesson; saved: boolean; visitor: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  return (
    <div className="mx-auto w-full max-w-3xl pt-4 lg:pt-8">
      <h2 ref={heading} tabIndex={-1} className="font-serif text-4xl outline-none">
        Lesson complete
      </h2>
      <p className="mt-3 text-muted">
        You finished “{lesson.title}”.
        {visitor && ' Create an account to keep your progress.'}
        {!visitor && !saved && ' Your progress couldn’t be saved, so it may show as unfinished.'}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        {lesson.nextSlug && (
          <Link to={`/lessons/${lesson.nextSlug}`} className={buttonClass('primary')}>
            Next lesson
          </Link>
        )}
        {visitor && (
          <Link to="/register" state={{ from: '/lessons' }} className={buttonClass('solid')}>
            Create a free account
          </Link>
        )}
        <Link to="/lessons" className={buttonClass(lesson.nextSlug ? 'quiet' : 'primary')}>
          All lessons
        </Link>
      </div>
    </div>
  )
}
