import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { Button, buttonClass } from '../../ui/Button'
import { useMe } from '../account/account'
import { useDeleteGame, useOpenGame, useSavedGames, type GameSummary } from './library'
import { GamesTabs } from './GamesTabs'
import { PageTitle } from '../../ui/PageTitle'

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

export function GamesPage() {
  const { user, isPending: checkingUser } = useMe()
  const { data: games, isPending, error, refetch } = useSavedGames()

  if (checkingUser) return null
  if (!user) return <Navigate to="/login" state={{ from: '/games' }} replace />

  return (
    <div className="mx-auto w-full max-w-3xl pt-4 lg:pt-8">
      <PageTitle>My games</PageTitle>
      <GamesTabs />
      <div className="mt-6">
        {error ? (
          <div role="alert">
            <p className="text-bad">{error.message}</p>
            <Button className="mt-3" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        ) : isPending ? (
          <p className="text-muted">Loading your games…</p>
        ) : games.length === 0 ? (
          <div>
            <p className="max-w-prose text-muted">
              You haven’t saved any games yet. Play or import a game on the board, then choose Save.
            </p>
            <Link to="/board" className={`mt-4 ${buttonClass('solid')}`}>
              Go to the board
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {games.map((game) => (
              <GameRow key={game.id} game={game} />
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function GameRow({ game }: { game: GameSummary }) {
  const [confirming, setConfirming] = useState(false)
  const navigate = useNavigate()
  const open = useOpenGame()
  const remove = useDeleteGame()
  const title = game.white || game.black ? `${game.white ?? 'White'} vs ${game.black ?? 'Black'}` : 'Your game'
  const error = open.error ?? remove.error

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
      <div className="min-w-0 flex-1 basis-64">
        <p className="truncate">
          {title}
          {game.result && <span className="text-muted">, {game.result}</span>}
        </p>
        <p className="mt-0.5 truncate text-sm text-muted">{game.openingMoves}</p>
        <p className="mt-0.5 text-sm text-muted">
          {Math.ceil(game.moveCount / 2)} {game.moveCount <= 2 ? 'move' : 'moves'}, saved{' '}
          {dateFormat.format(new Date(game.updatedAt))}
        </p>
      </div>
      {confirming ? (
        <div role="group" aria-label={`Delete ${title}?`} className="flex items-center gap-1">
          <span className="mr-2">Delete for good?</span>
          <Button variant="quiet" autoFocus onClick={() => setConfirming(false)}>
            Keep
          </Button>
          <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(game.id)}>
            Delete
          </Button>
        </div>
      ) : (
        <div className="flex gap-1">
          <Button variant="quiet" aria-label={`Delete ${title}`} onClick={() => setConfirming(true)}>
            Delete
          </Button>
          <Button
            aria-label={`Open ${title}`}
            disabled={open.isPending}
            onClick={() => open.mutate(game.id, { onSuccess: () => void navigate('/board') })}
          >
            Open
          </Button>
        </div>
      )}
      <p role="alert" className="basis-full text-sm text-bad empty:hidden">
        {error?.message}
      </p>
    </li>
  )
}
