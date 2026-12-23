import { Link, useParams } from 'react-router'
import { Button, buttonClass } from '../../ui/Button'
import { useMe } from '../account/account'
import { nextLine, useOpenings } from './openings'
import { OpeningTrainer } from './OpeningTrainer'

export function OpeningPage() {
  const { slug } = useParams()
  const { user, isPending: checkingUser } = useMe()
  const { data: lines, error, refetch } = useOpenings(user?.id, !checkingUser)
  const line = lines?.find((each) => each.slug === slug)

  if (line) {
    return (
      <OpeningTrainer
        key={`${line.slug} ${user?.id}`}
        line={line}
        next={nextLine(lines!, line.slug)}
        userId={user?.id}
      />
    )
  }
  if (!lines && !error) return <p className="pt-6 text-muted">Loading the line…</p>
  return (
    <div className="mx-auto w-full max-w-3xl pt-4 lg:pt-8">
      <p role="alert" className="mb-4 text-bad">
        {error?.message ?? 'There is no such opening line.'}
      </p>
      <div className="flex gap-2">
        {error && <Button onClick={() => void refetch()}>Try again</Button>}
        <Link to="/openings" className={buttonClass('quiet')}>
          All openings
        </Link>
      </div>
    </div>
  )
}
