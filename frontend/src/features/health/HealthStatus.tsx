import { useQuery } from '@tanstack/react-query'
import { fetchHealth } from './health'

type State = 'checking' | 'up' | 'down' | 'unknown'

const labels: Record<State, string> = {
  checking: 'Checking',
  up: 'Running',
  down: 'Not responding',
  unknown: 'Unknown',
}

const colours: Record<State, string> = {
  checking: 'text-muted',
  up: 'text-good',
  down: 'text-bad',
  unknown: 'text-muted',
}

function Row({ name, state }: { name: string; state: State }) {
  return (
    <div className="flex gap-1.5">
      <dt className="text-muted">{name}</dt>
      <dd className={colours[state]}>{labels[state]}</dd>
    </div>
  )
}

export function HealthStatus() {
  const { data } = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => fetchHealth(signal),
    refetchInterval: 10_000,
  })

  const api: State = !data ? 'checking' : data.api ? 'up' : 'down'
  // Without the API there is no way to tell whether the database is up.
  const database: State = !data ? 'checking' : !data.api ? 'unknown' : data.database ? 'up' : 'down'

  return (
    <dl aria-label="System status" className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
      <Row name="API" state={api} />
      <Row name="Database" state={database} />
    </dl>
  )
}
