import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { Button } from '../../ui/Button'
import { Field } from '../../ui/Field'
import { PageTitle } from '../../ui/PageTitle'
import { useMe } from '../account/account'
import { useGameStore } from '../game/gameStore'
import { GamesTabs } from '../library/GamesTabs'
import { readLine, useChessComGames, useRatings, useSetChessComPlayer, type ChessComGame } from './chesscom'

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
const step = 20

export function ChessComPage() {
  const { user, isPending } = useMe()
  if (isPending) return null
  if (!user) return <Navigate to="/login" state={{ from: '/games/chess-com' }} replace />
  const username = user.chessComUsername
  return (
    <div className="mx-auto w-full max-w-3xl pt-4 lg:pt-8">
      <PageTitle>Chess.com games</PageTitle>
      <GamesTabs />
      {username ? <Player key={username} username={username} /> : <AddPlayer />}
    </div>
  )
}

function AddPlayer() {
  const { mutate, isPending, error } = useSetChessComPlayer()
  const [username, setUsername] = useState('')

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    mutate(username)
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-6 grid max-w-sm gap-5">
      <p className="text-muted">
        Add your Chess.com profile to go through your games here with the engine and the coach. It needs no password,
        because ChessMentor only reads what is public.
      </p>
      <Field
        id="chess-com-username"
        label="Chess.com username"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={username}
        error={error?.message}
        onChange={(event) => setUsername(event.target.value)}
      />
      <Button type="submit" variant="primary" disabled={isPending || username.trim() === ''}>
        {isPending ? 'Looking it up…' : 'Add profile'}
      </Button>
    </form>
  )
}

function Player({ username }: { username: string }) {
  const { data: ratings } = useRatings(username)
  const { games, isLoading, error, retry, hasMore, isLoadingMore, loadMore } = useChessComGames(username)
  const remove = useSetChessComPlayer()
  const [shown, setShown] = useState(step)

  function showMore() {
    if (shown + step > games.length && hasMore) void loadMore()
    setShown(shown + step)
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
        <a
          href={`https://www.chess.com/member/${encodeURIComponent(username)}`}
          target="_blank"
          rel="noreferrer"
          className="font-serif text-2xl break-all underline underline-offset-4"
        >
          {username}
          <span className="sr-only"> on Chess.com, opens a new tab</span>
        </a>
        {ratings && ratings.length > 0 && (
          <dl aria-label="Ratings" className="flex flex-wrap gap-x-5 gap-y-1">
            {ratings.map(({ name, rating }) => (
              <div key={name} className="flex gap-1.5">
                <dt className="text-muted">{name}</dt>
                <dd className="tabular-nums">{rating}</dd>
              </div>
            ))}
          </dl>
        )}
        <Button variant="quiet" className="ml-auto" disabled={remove.isPending} onClick={() => remove.mutate(null)}>
          Remove profile
        </Button>
      </div>
      <p role="alert" className="text-bad empty:hidden">
        {remove.error?.message}
      </p>

      <div className="mt-4">
        {isLoading && !error && <p className="text-muted">Loading games from Chess.com…</p>}
        {!isLoading && !error && games.length === 0 && !hasMore && (
          <p className="text-muted">No standard chess games found. Variants such as Chess960 are left out.</p>
        )}
        {games.length > 0 && (
          <ul aria-label="Chess.com games" className="divide-y divide-line border-y border-line">
            {games.slice(0, shown).map((game) => (
              <GameRow key={game.url} game={game} />
            ))}
          </ul>
        )}
        {error ? (
          <div role="alert" className="mt-4">
            <p className="text-bad">{error.message}</p>
            <Button className="mt-3" onClick={retry}>
              Try again
            </Button>
          </div>
        ) : (
          (hasMore || shown < games.length) && (
            <Button className="mt-4" disabled={isLoadingMore} onClick={showMore}>
              {isLoadingMore ? 'Loading…' : 'Show older games'}
            </Button>
          )
        )}
        {!isLoading && !error && (
          <p className="mt-4 text-sm text-muted">New games can take up to a day to appear here. Variants are left out.</p>
        )}
      </div>
    </>
  )
}

function GameRow({ game }: { game: ChessComGame }) {
  const navigate = useNavigate()
  const load = useGameStore((state) => state.load)
  const [error, setError] = useState('')

  function open() {
    try {
      load(readLine(game.pgn))
      // The coach talks to the player at the bottom of the board.
      useGameStore.setState({ orientation: game.side })
      void navigate('/')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'This game could not be read.')
    }
  }

  const date = dateFormat.format(game.endedAt)
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
      <div className="min-w-0 flex-1 basis-56">
        <p className="truncate">
          {game.outcome} against {game.opponent} <span className="text-muted">({game.opponentRating})</span>
        </p>
        {game.opening && <p className="mt-0.5 truncate text-sm text-muted">{game.opening}</p>}
        <p className="mt-0.5 text-sm text-muted">
          <span className="capitalize">{game.timeClass}</span>, you had {game.side === 'white' ? 'White' : 'Black'}, {date}
        </p>
      </div>
      <Button aria-label={`Open game against ${game.opponent}, ${date}`} onClick={open}>
        Open
      </Button>
      <p role="alert" className="basis-full text-sm text-bad empty:hidden">
        {error}
      </p>
    </li>
  )
}
