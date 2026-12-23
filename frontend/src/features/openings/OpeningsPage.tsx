import { Link } from 'react-router'
import { Button, buttonClass } from '../../ui/Button'
import { useMe } from '../account/account'
import { describeWait, nextLine, useOpenings, type OpeningLine } from './openings'
import { PageTitle } from '../../ui/PageTitle'

export function OpeningsPage() {
  const { user, isPending: checkingUser } = useMe()
  const { data: lines, error, refetch } = useOpenings(user?.id, !checkingUser)

  return (
    <div className="mx-auto w-full max-w-3xl pt-4 lg:pt-8">
      <PageTitle>Openings</PageTitle>
      <h2 className="font-serif text-4xl">Openings</h2>
      <p className="mt-3 max-w-prose text-muted">
        Learn a line move by move, then play it from memory. Lines you know come back after longer and longer breaks.
        Lines you miss come back soon.
      </p>
      {error ? (
        <div role="alert" className="mt-4">
          <p className="text-bad">{error.message}</p>
          <Button className="mt-3" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : !lines ? (
        <p className="mt-4 text-muted">Loading openings…</p>
      ) : (
        <>
          {user ? (
            <Today lines={lines} />
          ) : (
            <p className="mt-3 text-muted">
              <Link
                to="/login"
                state={{ from: '/openings' }}
                className="text-ivory underline decoration-line underline-offset-4"
              >
                Log in
              </Link>{' '}
              to have ChessMentor remember what you know.
            </p>
          )}
          <Side title="Playing White" lines={lines.filter(({ side }) => side === 'white')} />
          <Side title="Playing Black" lines={lines.filter(({ side }) => side === 'black')} />
        </>
      )}
    </div>
  )
}

function Today({ lines }: { lines: OpeningLine[] }) {
  const due = lines.filter((line) => line.due).length
  const next = nextLine(lines)
  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
      {next && (
        <Link to={`/openings/${next.slug}`} className={buttonClass('primary')}>
          {due > 0 ? 'Practise now' : 'Learn a new line'}
        </Link>
      )}
      <p className={due > 0 ? '' : 'text-muted'}>
        {due > 0 ? `${due} ${due === 1 ? 'line is' : 'lines are'} ready to practise.` : 'Nothing to repeat right now.'}
      </p>
    </div>
  )
}

function Side({ title, lines }: { title: string; lines: OpeningLine[] }) {
  return (
    <section aria-label={title} className="mt-8">
      <h3 className="font-serif text-2xl">{title}</h3>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {lines.map((line) => (
          <li key={line.slug}>
            <Link
              to={`/openings/${line.slug}`}
              className="flex items-baseline gap-4 py-4 transition-colors duration-150 hover:bg-surface sm:px-3"
            >
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{line.name}</span>
                <span className="block text-muted">{line.idea}</span>
              </span>
              <Status line={line} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Status({ line: { due, dueAt } }: { line: OpeningLine }) {
  if (due) return <span className="shrink-0 text-sm font-semibold">Ready</span>
  if (dueAt) return <span className="shrink-0 text-sm text-muted">{describeWait(dueAt)}</span>
  return <span className="shrink-0 text-sm text-muted">New</span>
}
