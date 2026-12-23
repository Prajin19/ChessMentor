import { fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { renderApp } from '../../test/renderApp'
import type { Course } from '../lessons/lessons'
import type { OpeningLine } from '../openings/openings'
import { rankThemes, suggest, type PuzzleProgress, type RecentPuzzle } from './progress'
import { ratingTicks } from './RatingChart'

vi.mock('../analysis/stockfish', () => ({ getEngine: vi.fn() }))

const user = { id: 'u1', email: 'ada@example.com', displayName: 'Ada' }
const nothing: PuzzleProgress = { rating: 1000, finished: 0, recent: [], themes: [] }
const recent: RecentPuzzle[] = [
  { at: '2026-12-01T10:00:00Z', result: 'SOLVED', rating: 1050 },
  { at: '2026-12-02T10:00:00Z', result: 'MISSED', rating: 1002 },
  { at: '2026-12-03T10:00:00Z', result: 'HELPED', rating: 1010 },
  { at: '2026-12-04T10:00:00Z', result: 'SOLVED', rating: 1062 },
]
const fork = { key: 'fork', name: 'Fork', finished: 8, solved: 2 }
const pin = { key: 'pin', name: 'Pin', finished: 5, solved: 4 }
const rare = { key: 'promotion', name: 'Promotion', finished: 2, solved: 0 }
const some: PuzzleProgress = { rating: 1062, finished: 1204, recent, themes: [pin, rare, fork] }

const lesson = (slug: string, stepsDone: number, completed = false) => ({
  slug, title: slug, summary: `About ${slug}.`, stepCount: 5, stepsDone, completed,
})
const course = (...lessons: Course['lessons']): Course[] => [
  { slug: 'c', title: 'Course', level: 'Beginner', description: '', lessons },
]
const line = (slug: string, dueAt: string | null, due = false) =>
  ({ slug, dueAt, due, side: 'white', moves: 'e4', reasons: ['Centre.'] }) as OpeningLine

let responses: Record<string, unknown>
beforeEach(() => {
  document.cookie = 'XSRF-TOKEN=token-1'
  responses = {
    '/api/auth/me': { user },
    '/api/puzzles/progress': some,
    '/api/lessons': course(lesson('Rooks', 5, true), lesson('Knights', 2)),
    '/api/openings': [line('a', '2026-01-01T00:00:00Z', true), line('b', null)],
    '/api/games': [{ id: 'g1' }, { id: 'g2' }],
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) =>
      responses[path] === 'broken' ? new Response(null, { status: 500 }) : Response.json(responses[path] ?? { status: 'UP' }),
    ),
  )
})

test('shows the rating, accuracy, weak themes and everything else', async () => {
  renderApp('/progress')
  const puzzles = within(await screen.findByRole('region', { name: 'Puzzles' }))
  expect(puzzles.getByText('1062', { selector: 'dd span' })).toBeInTheDocument()
  expect(puzzles.getByText('Up 12 on the chart')).toBeInTheDocument()
  expect(puzzles.getByText('50%')).toBeInTheDocument()
  expect(puzzles.getByText('2 of your last 4')).toBeInTheDocument()

  const themes = puzzles.getAllByRole('link')
  expect(themes.map((link) => link.textContent)).toEqual(['Fork2 of 8', 'Pin4 of 5'])
  expect(themes[0]).toHaveAttribute('href', '/puzzles?theme=fork')

  expect(screen.getByRole('link', { name: /Lessons 1 of 2 completed/ })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Openings 1 of 2 practised, 1 ready now/ })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /My games 2 saved/ })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Go: Practise your openings' })).toHaveAttribute('href', '/openings')
})

test('the chart can be read with the keyboard and as a table', async () => {
  renderApp('/progress')
  const chart = await screen.findByRole('slider')
  expect(chart).toHaveAttribute('aria-valuetext', expect.stringMatching(/^1062, solved alone/))
  fireEvent.keyDown(chart, { key: 'ArrowLeft' })
  expect(chart).toHaveAttribute('aria-valuetext', expect.stringMatching(/^1010, with hints/))
  fireEvent.keyDown(chart, { key: 'Home' })
  fireEvent.keyDown(chart, { key: 'ArrowLeft' })
  expect(chart).toHaveAttribute('aria-valuenow', '1')
  // The newest puzzle comes first.
  const rows = screen.getAllByRole('row', { hidden: true })
  expect(rows).toHaveLength(5)
  expect(rows[1]).toHaveTextContent('1062')
})

test('welcomes a new user with a first step', async () => {
  Object.assign(responses, {
    '/api/puzzles/progress': nothing,
    '/api/lessons': course(lesson('Rooks', 0)),
    '/api/openings': [line('b', null)],
    '/api/games': [],
  })
  renderApp('/progress')
  expect(await screen.findByRole('heading', { name: 'Start with “Rooks”' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Try your first puzzle' })).toBeInTheDocument()
  expect(screen.getByText(/Solve a few puzzles, and your rating/)).toBeInTheDocument()
  expect(screen.getByText('None saved yet')).toBeInTheDocument()
})

test('one finished puzzle is not enough for a chart', async () => {
  responses['/api/puzzles/progress'] = { ...some, finished: 1, recent: recent.slice(0, 1), themes: [rare] }
  renderApp('/progress')
  expect(await screen.findByText(/chart starts with your second puzzle/)).toBeInTheDocument()
  expect(screen.getByText(/once you have finished 5 puzzles/)).toBeInTheDocument()
})

test('can try again after a failure', async () => {
  responses['/api/openings'] = 'broken'
  renderApp('/progress')
  const retry = await screen.findByRole('button', { name: 'Try again' })
  responses['/api/openings'] = []
  fireEvent.click(retry)
  expect(await screen.findByRole('region', { name: 'Next step' })).toBeInTheDocument()
})

test('needs a login', async () => {
  responses['/api/auth/me'] = { user: null }
  renderApp('/progress')
  expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
})

test('suggests the most useful step first', () => {
  const titles = (...input: Parameters<typeof suggest>) => suggest(...input).map(({ title }) => title)
  const lessons = course(lesson('Rooks', 5, true), lesson('Knights', 2), lesson('Check', 0))
  expect(titles(some, lessons, [line('a', '2026-01-01T00:00:00Z', true)])).toEqual([
    'Practise your openings', 'Continue “Knights”', 'Work on fork', 'Next lesson: “Check”', 'Solve a few puzzles',
  ])
  // A theme that goes well needs no extra work.
  expect(titles({ ...some, themes: [pin] }, course(lesson('Rooks', 5, true)), [])).toEqual(['Solve a few puzzles'])
})

test('ranks themes by how often they were solved, if there are enough puzzles', () => {
  const surer = { ...fork, key: 'skewer', finished: 12, solved: 3 }
  expect(rankThemes([pin, rare, fork, surer]).map(({ key }) => key)).toEqual(['skewer', 'fork', 'pin'])
})

test('chart lines are round numbers around the ratings', () => {
  expect(ratingTicks([1002, 1062])).toEqual([1000, 1020, 1040, 1060, 1080])
  expect(ratingTicks([1000, 1000])).toEqual([1000, 1020])
  expect(ratingTicks([400, 3000])).toEqual([0, 1000, 2000, 3000])
})
