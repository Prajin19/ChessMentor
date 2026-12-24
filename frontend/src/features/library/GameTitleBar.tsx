import { Link } from 'react-router'
import { Button, buttonClass } from '../../ui/Button'
import { useMe } from '../account/account'
import { useGameStore, type BoardLine } from '../game/gameStore'
import { useSaveGame } from './library'

/** Names the game on the board and saves it. */
export function GameTitleBar({ line }: { line: BoardLine }) {
  const { user } = useMe()
  const { mutate, isPending, error } = useSaveGame()
  const copy = useGameStore((state) => state.saved[line.game])
  const existing = user && copy?.userId === user.id ? copy : undefined
  const isSaved = existing?.moves === line.moves

  return (
    <div className="border-b border-line py-1 pr-1.5 pl-4">
      <div className="flex items-center justify-between gap-3">
        <p className="truncate text-sm">
          {line.info ? (
            <>
              {line.info.white} vs {line.info.black}
              {line.info.result && <span className="text-muted">, {line.info.result}</span>}
            </>
          ) : (
            <span className="text-muted">Your game</span>
          )}
        </p>
        {user || line.moves.length === 0 ? (
          <Button
            variant="quiet"
            disabled={line.moves.length === 0 || isSaved || isPending}
            onClick={() => mutate()}
          >
            {isPending ? 'Saving…' : isSaved ? 'Saved' : existing ? 'Save changes' : 'Save'}
          </Button>
        ) : (
          <Link to="/login" state={{ from: '/board' }} className={buttonClass('quiet')}>
            Log in to save
          </Link>
        )}
      </div>
      <p role="alert" className="pr-2 pb-2 text-sm text-bad empty:hidden">
        {error && !isSaved ? error.message : ''}
      </p>
    </div>
  )
}
