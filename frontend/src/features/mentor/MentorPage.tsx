import type { Color } from 'chess.js'
import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../../ui/Button'
import { Field } from '../../ui/Field'
import { PageTitle } from '../../ui/PageTitle'
import { useMe } from '../account/account'
import { useRatings, useVisitorPlayer } from '../chesscom/chesscom'
import { Board } from '../game/Board'
import { chessAt, describePosition } from '../game/game'
import { useGameStore } from '../game/gameStore'
import { MoveInput } from '../game/MoveInput'
import { MoveList } from '../game/MoveList'
import { HIGHEST, LOWEST } from './mentor'
import { useMentorStore, type MentorGame } from './mentorStore'
import { useMentorMoves } from './useMentorMoves'

/** Leaving after a move or two is not a lost game. */
const LOSES_FROM = 6

/** A game against an opponent of the player's own strength. */
export function MentorPage() {
  const game = useMentorStore((state) => state.game)
  return (
    <>
      <PageTitle>Play the mentor</PageTitle>
      {game ? <Game game={game} /> : <Setup />}
    </>
  )
}

function Setup() {
  const { user, isPending } = useMe()
  const visitor = useVisitorPlayer((state) => state.username)
  const username = user ? user.chessComUsername : visitor
  if (isPending) return null
  return (
    <div className="mx-auto w-full max-w-md pt-4 lg:pt-10">
      <h2 className="font-serif text-4xl">Play the mentor</h2>
      <p className="mt-3 text-muted">
        The mentor plays at your level. It makes mistakes like yours, tries harder when it is behind and eases off when it is
        far ahead. After each game it adjusts to how you did.
      </p>
      {username ? <SetupFromChessCom username={username} /> : <SetupForm />}
    </div>
  )
}

function SetupFromChessCom({ username }: { username: string }) {
  const { data: ratings, isPending } = useRatings(username)
  if (isPending) return <p className="mt-6 text-muted">Looking up your rating on Chess.com…</p>
  // Rapid comes first if they play it, which is closest to a game here.
  return <SetupForm chessCom={ratings?.[0]} />
}

const levels = [
  { label: 'New to chess', rating: 500 },
  { label: 'Casual', rating: 900 },
  { label: 'Regular', rating: 1400 },
  { label: 'Strong', rating: 1900 },
]

const sides = [
  { value: 'w', label: 'White' },
  { value: 'b', label: 'Black' },
  { value: 'random', label: 'Either' },
] as const

function SetupForm({ chessCom }: { chessCom?: { name: string; rating: number } }) {
  const { rating: known, start } = useMentorStore()
  const [rating, setRating] = useState(String(known ?? chessCom?.rating ?? 900))
  const [side, setSide] = useState<(typeof sides)[number]['value']>('w')
  const [error, setError] = useState<string>()

  function submit(event: FormEvent) {
    event.preventDefault()
    const value = Number(rating)
    if (!/^\d+$/.test(rating.trim()) || value < 100 || value > 3500) return setError('Enter a rating such as 900.')
    const color: Color = side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : side
    start(value, color)
  }

  const hint =
    known !== null
      ? 'What the mentor learned from your games. You can change it.'
      : chessCom
        ? `Your ${chessCom.name} rating on Chess.com.`
        : 'Not sure? Pick the closest one below. The mentor soon finds your level.'

  return (
    <form onSubmit={submit} noValidate className="mt-6 grid gap-6">
      <div>
        <Field
          id="mentor-rating"
          label="Your rating"
          hint={hint}
          error={error}
          inputMode="numeric"
          autoComplete="off"
          value={rating}
          onChange={(event) => {
            setRating(event.target.value)
            setError(undefined)
          }}
        />
        <div role="group" aria-label="Pick a level" className="mt-3 grid grid-cols-2 gap-2">
          {levels.map((level) => (
            <Button
              key={level.label}
              aria-pressed={rating === String(level.rating)}
              onClick={() => {
                setRating(String(level.rating))
                setError(undefined)
              }}
              className="gap-2 aria-pressed:bg-line"
            >
              {level.label} <span className="text-muted tabular-nums">{level.rating}</span>
            </Button>
          ))}
        </div>
        <p className="mt-3 text-sm text-muted">
          The mentor can play from about {LOWEST} to {HIGHEST}.
        </p>
      </div>
      <fieldset>
        <legend>Your pieces</legend>
        <div className="mt-1.5 grid grid-cols-3 gap-2">
          {sides.map(({ value, label }) => (
            <label
              key={value}
              className="flex h-11 cursor-pointer items-center justify-center rounded-md bg-raised transition-colors duration-150 hover:bg-line has-checked:bg-ivory has-checked:font-semibold has-checked:text-canvas has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold"
            >
              <input
                type="radio"
                name="mentor-side"
                value={value}
                checked={side === value}
                onChange={() => setSide(value)}
                className="sr-only"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <Button type="submit" variant="primary">
        Start the game
      </Button>
    </form>
  )
}

function Game({ game }: { game: MentorGame }) {
  const { rating, move, takeBack, resign, start, leave } = useMentorStore()
  const { failed, retry } = useMentorMoves()
  const navigate = useNavigate()
  const load = useGameStore((state) => state.load)
  // Looking back at an earlier move, until the next one is played.
  const [look, setLook] = useState<{ ply: number; of: number } | null>(null)
  const [resigning, setResigning] = useState(false)
  const begun = game.moves.length >= LOSES_FROM

  const { moves, side, level, result } = game
  const ply = look?.of === moves.length ? look.ply : moves.length
  const line = useMemo(() => ({ moves, ply }), [moves, ply])
  const chess = useMemo(() => chessAt(line), [line])
  const latest = ply === moves.length
  const ownTurn = (moves.length % 2 === 0) === (side === 'w')
  const orientation = side === 'w' ? 'white' : 'black'
  const mentorsMove = ownTurn ? moves.at(-1)?.san : undefined

  function review() {
    const names = side === 'w' ? { white: 'You', black: `Mentor (${level})` } : { white: `Mentor (${level})`, black: 'You' }
    const score = result === 'drew' ? '1/2-1/2' : (result === 'won') === (side === 'w') ? '1-0' : '0-1'
    load({ moves, ply: moves.length, info: { ...names, result: score } })
    // The coach talks to the player at the bottom of the board.
    useGameStore.setState({ orientation })
    void navigate('/board')
  }

  const title = result
    ? { won: 'You win', lost: 'The mentor wins', drew: 'Draw' }[result]
    : ownTurn
      ? 'Your move'
      : 'The mentor is thinking'
  const detail = result
    ? game.resigned
      ? 'You resigned.'
      : describePosition(chessAt({ moves, ply: moves.length })).detail
    : [mentorsMove && `The mentor played ${mentorsMove}.`, latest && ownTurn && chess.isCheck() && 'You are in check.']
        .filter(Boolean)
        .join(' ') || `The mentor plays at about ${level}.`

  return (
    <div className="game-layout">
      <section aria-label="Chessboard" className="self-start">
        <Board
          chess={chess}
          lastMove={moves[ply - 1]}
          orientation={orientation}
          onMove={move}
          locked={!latest || !ownTurn || result !== undefined}
        />
      </section>

      <section aria-label="Game" className="flex min-h-0 flex-col gap-4">
        <div aria-live="polite">
          <h2 className="font-serif text-3xl lg:text-4xl">{title}</h2>
          <p className="mt-1 text-muted">{detail}</p>
        </div>

        {result && (
          <div className="rounded-lg border border-line bg-surface p-4">
            <p>{outcome(game, rating ?? level)}</p>
            <div className="mt-4 flex flex-wrap gap-2 *:grow">
              <Button variant="primary" onClick={() => start(rating ?? level, side === 'w' ? 'b' : 'w')}>
                Play again as {side === 'w' ? 'Black' : 'White'}
              </Button>
              <Button onClick={review}>Go through it with the coach</Button>
              <Button onClick={leave}>Change level</Button>
            </div>
          </div>
        )}

        {failed && !result && !ownTurn && (
          <div role="alert" className="rounded-lg border border-line bg-surface p-4">
            <p className="text-bad">The chess engine could not run, so the mentor can’t move.</p>
            <Button className="mt-3" onClick={retry}>
              Try again
            </Button>
          </div>
        )}

        <div className="flex min-h-0 flex-col rounded-lg border border-line bg-surface lg:flex-1">
          <p className="border-b border-line px-4 py-3 text-sm">
            You against the mentor <span className="text-muted">(about {level})</span>
          </p>
          {moves.length === 0 ? (
            <p className="px-4 py-5 text-muted">
              {side === 'w' ? 'You have White, so you start.' : 'You have Black, so the mentor starts.'}
            </p>
          ) : (
            <MoveList line={line} verdicts={[]} onSelect={(to) => setLook({ ply: to, of: moves.length })} />
          )}
          {!latest && (
            <div className="border-t border-line p-3">
              <Button className="w-full" onClick={() => setLook(null)}>
                Back to the latest move
              </Button>
            </div>
          )}
          <div className="mt-auto">
            <MoveInput disabled={!latest || !ownTurn || result !== undefined} onMove={move} />
          </div>
        </div>

        {!result && (
          <div className="flex flex-wrap gap-2 *:grow">
            {resigning ? (
              <div role="group" aria-label="Resign?" className="flex flex-wrap items-center gap-2">
                <span className="mr-auto">Give up this game?</span>
                <Button variant="quiet" autoFocus onClick={() => setResigning(false)}>
                  Keep playing
                </Button>
                <Button
                  variant="danger"
                  onClick={() => {
                    setResigning(false)
                    resign()
                  }}
                >
                  Resign
                </Button>
              </div>
            ) : (
              <>
                <Button onClick={takeBack} disabled={moves.length < (side === 'w' ? 1 : 2)}>
                  Take back
                </Button>
                <Button onClick={() => (begun ? setResigning(true) : leave())}>
                  {begun ? 'Resign' : 'Leave the game'}
                </Button>
              </>
            )}
          </div>
        )}
        {!result && game.tookBack && (
          <p className="text-sm text-muted">You took a move back, so this game won’t change your level.</p>
        )}
      </section>
    </div>
  )
}

function outcome(game: MentorGame, rating: number): string {
  if (game.tookBack) return `You took a move back, so your level stays at ${rating}.`
  if (rating === game.level) return `Your level stays at ${rating}.`
  return rating > game.level
    ? `Your level goes up from ${game.level} to ${rating}. The mentor will play a little better next time.`
    : `Your level goes down from ${game.level} to ${rating}. The mentor will play a little easier next time.`
}
