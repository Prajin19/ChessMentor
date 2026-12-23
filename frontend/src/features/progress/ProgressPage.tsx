import type { ReactNode } from 'react'
import { Link, Navigate } from 'react-router'
import { Button, buttonClass } from '../../ui/Button'
import { useMe } from '../account/account'
import { useCourses, type Course } from '../lessons/lessons'
import { useSavedGames, type GameSummary } from '../library/library'
import { useOpenings, type OpeningLine } from '../openings/openings'
import { ENOUGH, rankThemes, suggest, usePuzzleProgress, type PuzzleProgress, type Suggestion } from './progress'
import { RatingChart } from './RatingChart'
import { PageTitle } from '../../ui/PageTitle'

const card = 'rounded-lg border border-line bg-surface p-4 sm:p-6'

export function ProgressPage() {
  const { user, isPending: checkingUser } = useMe()
  const puzzles = usePuzzleProgress(user?.id)
  const courses = useCourses(user?.id, user !== null)
  const openings = useOpenings(user?.id, user !== null)
  const games = useSavedGames()

  if (checkingUser) return null
  if (!user) return <Navigate to="/login" state={{ from: '/progress' }} replace />

  const queries = [puzzles, courses, openings, games]
  const failed = queries.find(({ data, error }) => !data && error)
  const ready = puzzles.data && courses.data && openings.data && games.data

  return (
    <div className="mx-auto w-full max-w-5xl pt-4 lg:pt-8">
      <PageTitle>Your progress</PageTitle>
      <h2 className="font-serif text-4xl">Your progress</h2>
      {ready ? (
        <div className="mt-6 grid gap-6">
          <NextStep suggestions={suggest(puzzles.data, courses.data, openings.data)} />
          <Puzzles progress={puzzles.data} />
          <Others courses={courses.data} openings={openings.data} games={games.data} />
        </div>
      ) : failed ? (
        <div role="alert" className="mt-4">
          <p className="text-bad">{failed.error!.message}</p>
          <Button
            className="mt-3"
            onClick={() => queries.filter(({ data }) => !data).forEach(({ refetch }) => void refetch())}
          >
            Try again
          </Button>
        </div>
      ) : (
        <p className="mt-4 text-muted">Loading your progress…</p>
      )}
    </div>
  )
}

function NextStep({ suggestions }: { suggestions: Suggestion[] }) {
  const [first, ...others] = suggestions
  return (
    <section aria-label="Next step" className={card}>
      <h3 className="font-serif text-2xl">{first!.title}</h3>
      <p className="mt-1 text-muted">{first!.reason}</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link to={first!.to} className={buttonClass('primary')}>
          Go
          <span className="sr-only">: {first!.title}</span>
        </Link>
        {others.length > 0 && (
          <p className="text-muted">
            Or:{' '}
            {others.slice(0, 2).map(({ title, to }, index) => (
              <span key={to}>
                {index > 0 && ', '}
                <Link to={to} className="text-ivory underline decoration-line underline-offset-4">
                  {title}
                </Link>
              </span>
            ))}
          </p>
        )}
      </div>
    </section>
  )
}

function Puzzles({ progress }: { progress: PuzzleProgress }) {
  const { rating, finished, recent } = progress
  if (finished === 0) {
    return (
      <section aria-label="Puzzles" className={card}>
        <h3 className="font-serif text-2xl">Puzzles</h3>
        <p className="mt-1 text-muted">Solve a few puzzles, and your rating, accuracy and weak themes will appear here.</p>
      </section>
    )
  }

  const solved = recent.filter(({ result }) => result === 'SOLVED').length
  const change = recent.at(-1)!.rating - recent[0]!.rating
  return (
    <section aria-label="Puzzles" className={card}>
      <h3 className="font-serif text-2xl">Puzzles</h3>
      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
        <Figure label="Rating" value={String(rating)}>
          {recent.length > 1 && change !== 0 && `${change > 0 ? 'Up' : 'Down'} ${Math.abs(change)} on the chart`}
        </Figure>
        <Figure label="Solved alone" value={`${Math.round((solved / recent.length) * 100)}%`}>
          {solved} of your last {recent.length}
        </Figure>
        <Figure label="Puzzles finished" value={finished.toLocaleString()} />
      </dl>
      <div className="mt-8 grid gap-x-12 gap-y-8 lg:grid-cols-[3fr_2fr]">
        {recent.length > 1 ? (
          <RatingChart puzzles={recent} />
        ) : (
          <p className="text-muted">Your rating chart starts with your second puzzle.</p>
        )}
        <Themes progress={progress} />
      </div>
    </section>
  )
}

function Figure({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd>
        <span className="block text-3xl font-semibold">{value}</span>
        <span className="block text-sm text-muted">{children}</span>
      </dd>
    </div>
  )
}

function Themes({ progress: { themes, recent } }: { progress: PuzzleProgress }) {
  const ranked = rankThemes(themes).slice(0, 6)
  return (
    <div>
      <h4 className="text-sm text-muted">Weakest themes in your last {recent.length} puzzles, solved alone</h4>
      {ranked.length === 0 ? (
        <p className="mt-3">
          Themes appear here once you have finished {ENOUGH} puzzles on them.
        </p>
      ) : (
        <ul className="mt-2">
          {ranked.map(({ key, name, solved, finished }) => (
            <li key={key}>
              <Link
                to={`/puzzles?theme=${key}`}
                className="group -mx-2 block rounded-md px-2 py-2 transition-colors duration-150 hover:bg-raised"
              >
                <span className="flex justify-between gap-3">
                  <span>{name}</span>
                  <span className="text-muted tabular-nums">
                    {solved} of {finished}
                  </span>
                </span>
                <Meter part={solved} whole={finished} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** The numbers always stand next to it, so it is hidden from screen readers. */
function Meter({ part, whole }: { part: number; whole: number }) {
  return (
    <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-line">
      <span className="block h-full rounded-r-full bg-good" style={{ width: `${(part / whole) * 100}%` }} />
    </span>
  )
}

interface OthersProps {
  courses: Course[]
  openings: OpeningLine[]
  games: GameSummary[]
}

function Others({ courses, openings, games }: OthersProps) {
  const lessons = courses.flatMap((course) => course.lessons)
  const completed = lessons.filter((lesson) => lesson.completed).length
  const practised = openings.filter(({ dueAt }) => dueAt !== null).length
  const due = openings.filter((line) => line.due).length
  return (
    <div className="grid gap-6 md:grid-cols-3">
      <Other title="Lessons" to="/lessons" part={completed} whole={lessons.length}>
        {completed} of {lessons.length} completed
      </Other>
      <Other title="Openings" to="/openings" part={practised} whole={openings.length}>
        {practised} of {openings.length} practised{due > 0 && `, ${due} ready now`}
      </Other>
      <Other title="My games" to="/games">
        {games.length === 0 ? 'None saved yet' : `${games.length} saved`}
      </Other>
    </div>
  )
}

interface OtherProps {
  title: string
  to: string
  part?: number
  whole?: number
  children: ReactNode
}

function Other({ title, to, part, whole, children }: OtherProps) {
  return (
    <Link to={to} className={`${card} block transition-colors duration-150 hover:bg-raised`}>
      <h3 className="font-serif text-2xl">{title}</h3>
      <p className="mt-1 text-muted">{children}</p>
      {part !== undefined && !!whole && <Meter part={part} whole={whole} />}
    </Link>
  )
}
