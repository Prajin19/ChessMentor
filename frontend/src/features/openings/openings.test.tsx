import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { renderApp } from '../../test/renderApp'
import { describeWait, engineMoves, nextLine, type OpeningLine } from './openings'

vi.mock('../analysis/stockfish', () => ({ getEngine: vi.fn() }))

const user = { id: 'u1', email: 'ada@example.com', displayName: 'Ada' }
const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString()
const base = { eco: 'C20', idea: 'An idea.', reviews: 0, dueAt: null, due: false }
const white: OpeningLine = {
  ...base, slug: 'italian', name: 'Italian', side: 'white', moves: 'e4 e5 Nf3 Nc6 Bc4', reasons: ['Centre.', 'Attack.', 'Aim.'],
}
const black: OpeningLine = {
  ...base, slug: 'french', name: 'French', side: 'black', moves: 'e4 e6 d4 d5', reasons: ['Prepare.', 'Strike.'],
}

function startServer() {
  const server = {
    loggedIn: true,
    lines: [structuredClone(white), structuredClone(black)],
    saves: [] as unknown[],
    refuse: false,
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit = {}) => {
      if (path === '/api/auth/me') return Response.json({ user: server.loggedIn ? user : null })
      if (path === '/api/openings') return Response.json(server.lines)
      if (path.startsWith('/api/openings/')) {
        if (server.refuse) return Response.json({ detail: 'Already practised.', errors: {} }, { status: 409 })
        const body = JSON.parse(init.body as string)
        const line = server.lines.find(({ slug }) => path.includes(slug))!
        server.saves.push([line.slug, body.reviews, body.clean])
        Object.assign(line, { reviews: line.reviews + 1, due: false, dueAt: inMinutes(body.clean ? 20 * 60 : 10) })
        return Response.json({ dueAt: line.dueAt })
      }
      return Response.json({ status: 'UP' })
    }),
  )
  return server
}

const click = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }))
const pieceOn = (square: string) =>
  document.querySelector(`[data-square="${square}"] [data-piece]`)?.getAttribute('data-piece')

/** Plays the moves, waiting for the opponent's answer before each one. */
async function play(...moves: string[]) {
  for (const move of moves) {
    await screen.findByText(/^Play \S+$|What (is your first move|do you play now)|^Play /, { selector: 'p, strong' })
    const input = screen.getByLabelText<HTMLInputElement>('Type a move')
    fireEvent.change(input, { target: { value: move } })
    act(() => fireEvent.submit(input.form!))
  }
}

let server: ReturnType<typeof startServer>
beforeEach(() => {
  document.cookie = 'XSRF-TOKEN=token-1'
  server = startServer()
})

test('teaches a new line, then asks for it from memory', async () => {
  renderApp('/openings/italian')
  expect(await screen.findByText('Play e4.')).toBeInTheDocument()
  expect(screen.getByText(/Centre\./)).toBeInTheDocument()
  await play('e4')
  expect(await screen.findByText('Play Nf3.')).toBeInTheDocument()
  await play('Nf3')
  expect(await screen.findByText('Play Bc4.')).toBeInTheDocument()
  await play('Bc4')
  await click('Now play it from memory')
  // Learning alone doesn't count as a review.
  expect(server.saves).toEqual([])

  expect(await screen.findByText(/What is your first move/)).toBeInTheDocument()
  expect(screen.queryByText('Play e4.')).not.toBeInTheDocument()
  await play('e4')
  await waitFor(() => expect(pieceOn('e5')).toBe('bP'))
  await play('Nf3')
  await waitFor(() => expect(pieceOn('c6')).toBe('bN'))
  await play('Bc4')
  expect(await screen.findByText('Every move was right.')).toBeInTheDocument()
  expect(await screen.findByText('This line comes back in 1 day.')).toBeInTheDocument()
  expect(server.saves).toEqual([['italian', 0, true]])
  expect(screen.getByRole('link', { name: 'Learn a new line' })).toHaveAttribute('href', '/openings/french')
})

test('a mistake as Black is taken back, explained and brings the line back soon', async () => {
  Object.assign(server.lines[1]!, { dueAt: inMinutes(-5), due: true, reviews: 3 })
  renderApp('/openings/french')
  // White moves first by itself.
  await waitFor(() => expect(pieceOn('e4')).toBe('wP'))
  await play('c5')
  expect(await screen.findByText('Play e6.')).toBeInTheDocument()
  await waitFor(() => expect(pieceOn('c7')).toBe('bP'))
  await play('e6')
  await waitFor(() => expect(pieceOn('d4')).toBe('wP'))
  await click('Show the move')
  expect(screen.getByText('Play d5.')).toBeInTheDocument()
  await play('d5')
  expect(await screen.findByText(/You missed 2 moves/)).toBeInTheDocument()
  expect(await screen.findByText('This line comes back in 10 minutes.')).toBeInTheDocument()
  expect(server.saves).toEqual([['french', 3, false]])

  // Practising again uses the new number of reviews.
  await waitFor(() => expect(screen.getByRole('button', { name: 'Practise again' })).toBeEnabled())
  await click('Practise again')
  await waitFor(() => expect(pieceOn('e4')).toBe('wP'))
  await play('e6')
  await waitFor(() => expect(pieceOn('d4')).toBe('wP'))
  await play('d5')
  await waitFor(() => expect(server.saves).toHaveLength(2))
  expect(server.saves[1]).toEqual(['french', 4, true])
})

test('the list shows what is ready and starts with it', async () => {
  Object.assign(server.lines[1]!, { dueAt: inMinutes(-5), due: true, reviews: 1 })
  renderApp('/openings')
  expect(await screen.findByText('1 line is ready to practise.')).toBeInTheDocument()
  expect(screen.getByText('Ready')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Practise now' })).toHaveAttribute('href', '/openings/french')
})

test('says when a review could not be saved', async () => {
  server.refuse = true
  Object.assign(server.lines[1]!, { dueAt: inMinutes(60), reviews: 1 })
  renderApp('/openings/french')
  await waitFor(() => expect(pieceOn('e4')).toBe('wP'))
  await play('e6')
  await waitFor(() => expect(pieceOn('d4')).toBe('wP'))
  await play('d5')
  expect(await screen.findByText('This wasn’t saved. Already practised.')).toBeInTheDocument()
})

test('visitors can train without saving', async () => {
  server.loggedIn = false
  renderApp('/openings/french')
  await click('I know it already, test me')
  await waitFor(() => expect(pieceOn('e4')).toBe('wP'))
  await play('e6')
  await waitFor(() => expect(pieceOn('d4')).toBe('wP'))
  await play('d5')
  expect(await screen.findByRole('link', { name: 'Create a free account' })).toBeInTheDocument()
  expect(server.saves).toEqual([])
})

test('handles a line that does not exist', async () => {
  renderApp('/openings/nonsense')
  expect(await screen.findByText('There is no such opening line.')).toBeInTheDocument()
})

test('picks the longest overdue line first, then a new one', () => {
  const first = { ...white, slug: 'a', due: true, dueAt: '2026-01-02T00:00:00Z' }
  const second = { ...white, slug: 'b', due: true, dueAt: '2026-01-01T00:00:00Z' }
  expect(nextLine([black, first, second])?.slug).toBe('b')
  expect(nextLine([black, first, second], 'b')?.slug).toBe('a')
  expect(nextLine([{ ...white, dueAt: inMinutes(60) }, black])?.slug).toBe('french')
  expect(nextLine([{ ...white, dueAt: inMinutes(60) }])).toBeUndefined()
})

test('describes waits in words', () => {
  const wait = (minutes: number) => describeWait(new Date(minutes * 60_000).toISOString(), 0)
  expect([10, 90, 20 * 60, 68 * 60, 116 * 24 * 60].map(wait)).toEqual([
    'in 10 minutes', 'in 2 hours', 'in 1 day', 'in 3 days', 'in 116 days',
  ])
})

// The backend owns this file, but it has no chess rules to check it with.
const files = import.meta.glob<OpeningLine[]>('../../../../backend/src/main/resources/openings/openings.json', {
  eager: true,
  import: 'default',
})
describe('openings.json', () => {
  const lines = Object.values(files).flat()
  test('has lines with their own names', () => {
    expect(lines.length).toBeGreaterThan(10)
    expect(new Set(lines.map(({ slug }) => slug)).size).toBe(lines.length)
  })
  test.each(lines)('$slug', (line) => {
    const count = engineMoves(line).length
    // The line ends with the user's move, and every one of them is explained.
    expect(count % 2).toBe(line.side === 'white' ? 1 : 0)
    expect(line.reasons).toHaveLength(Math.ceil(count / 2))
    expect(line.eco).toMatch(/^[A-E]\d\d$/)
  })
})
