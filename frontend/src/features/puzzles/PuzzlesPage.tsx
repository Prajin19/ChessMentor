import { useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { ApiError } from '../../api/client'
import { Button, buttonClass } from '../../ui/Button'
import { useMe } from '../account/account'
import { usePuzzle, useThemes } from './puzzles'
import { PuzzleSolver } from './PuzzleSolver'
import { PageTitle } from '../../ui/PageTitle'

export function PuzzlesPage() {
  const { user, isPending } = useMe()
  if (isPending) return null
  if (user) {
    return (
      <>
        <PageTitle>Puzzles</PageTitle>
        <Puzzles userId={user.id} />
      </>
    )
  }
  return (
    <div className="mx-auto w-full max-w-3xl pt-4 lg:pt-8">
      <PageTitle>Puzzles</PageTitle>
      <h2 className="font-serif text-4xl">Puzzles</h2>
      <p className="mt-4 max-w-prose text-muted">
        Find the winning move in positions from real games. The puzzles adapt to your strength, so they need an
        account to remember it.
      </p>
      <div className="mt-5 flex gap-2">
        <Link to="/register" state={{ from: '/puzzles' }} className={buttonClass('primary')}>
          Create a free account
        </Link>
        <Link to="/login" state={{ from: '/puzzles' }} className={buttonClass('quiet')}>
          Log in
        </Link>
      </div>
    </div>
  )
}

function Puzzles({ userId }: { userId: string }) {
  const [search, setSearch] = useSearchParams()
  const theme = search.get('theme')
  const queryClient = useQueryClient()
  const themes = useThemes()
  const { data, error, isFetching, dataUpdatedAt, refetch } = usePuzzle(userId, theme)

  /** Shows the server's version of the puzzle again after a disagreement. */
  function recover(problem: unknown) {
    if (!(problem instanceof ApiError)) return
    if (problem.status === 401) void queryClient.invalidateQueries({ queryKey: ['me'] })
    if (problem.status === 409) void refetch()
  }

  const themePicker = (
    <label className="flex items-center justify-between gap-3 text-sm text-muted">
      Practise
      <select
        value={theme ?? ''}
        onChange={(event) => setSearch(event.target.value ? { theme: event.target.value } : {}, { replace: true })}
        className="h-11 min-w-0 flex-1 rounded-md border border-line bg-canvas px-2 text-base text-ivory"
      >
        <option value="">A mix of everything</option>
        {themes.data?.map(({ key, name }) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )

  if (error) {
    return (
      <div className="mx-auto w-full max-w-sm pt-6">
        <h2 className="font-serif text-4xl">Puzzles</h2>
        <p role="alert" className="mt-4 mb-4 text-bad">
          {error.message}
        </p>
        {themePicker}
        <Button className="mt-4" onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    )
  }
  if (!data) return <p className="pt-6 text-muted">Loading a puzzle…</p>

  return (
    <PuzzleSolver
      // Every answer from the server starts afresh from what it says.
      key={`${data.id} ${dataUpdatedAt}`}
      puzzle={data}
      loading={isFetching}
      onNext={() => void refetch()}
      onProblem={recover}
      themePicker={themePicker}
    />
  )
}
