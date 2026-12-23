import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { renderApp } from '../../test/renderApp'
import type { Lesson } from './lessons'

vi.mock('../analysis/stockfish', () => ({ getEngine: vi.fn() }))

const user = { id: 'u1', email: 'ada@example.com', displayName: 'Ada' }
const steps: Lesson['steps'] = [
  { type: 'read', title: 'Meet the rook', text: 'First part.\n\nSecond part.', fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1', marks: ['a1'] },
  {
    type: 'follow',
    title: 'Climb',
    text: 'Two rooks.',
    fen: '3k4/8/R7/1R6/8/8/8/6K1 w - - 0 1',
    moves: ['b5b7', 'd8c8', 'b7h7', 'c8d8', 'a6a8'],
    hint: 'Use the b-file.',
    success: 'Checkmate it is.',
    wrong: { a6a8: 'Too early.' },
  },
  {
    type: 'choose',
    title: 'What is this?',
    text: 'Look closely.',
    fen: '7k/8/6Q1/8/8/8/8/5K2 b - - 0 1',
    options: [
      { text: 'Checkmate', reply: 'There is no check.' },
      { text: 'Stalemate', reply: 'It is a draw.', right: true },
    ],
  },
]

function startServer() {
  const server = { loggedIn: true, stepsDone: 0, completed: false, saves: [] as number[], failSaves: false }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit = {}) => {
      if (path === '/api/auth/me') return Response.json({ user: server.loggedIn ? user : null })
      if (path === '/api/lessons') {
        const { stepsDone, completed } = server
        const lesson = { slug: 'rook', title: 'The rook', summary: 'Straight lines.', stepCount: 3, stepsDone, completed }
        return Response.json([
          { slug: 'first', title: 'First steps', level: 'Beginner', description: 'Begin here.', lessons: [lesson] },
        ])
      }
      if (path === '/api/lessons/rook') {
        const { stepsDone, completed } = server
        return Response.json({ slug: 'rook', title: 'The rook', version: 4, steps, stepsDone, completed, nextSlug: null })
      }
      if (path === '/api/lessons/rook/progress') {
        if (server.failSaves) return Response.json({ detail: 'This lesson has changed.', errors: {} }, { status: 409 })
        const body = JSON.parse(init.body as string)
        expect(body.version).toBe(4)
        server.saves.push(body.stepsDone)
        server.stepsDone = body.stepsDone
        server.completed = body.stepsDone === 3
        return new Response(null, { status: 204 })
      }
      if (path.startsWith('/api/lessons/')) {
        return Response.json({ detail: 'There is no such lesson.', errors: {} }, { status: 404 })
      }
      return Response.json({ status: 'UP' })
    }),
  )
  return server
}

const button = (name: string) => screen.findByRole('button', { name })
const click = async (name: string) => fireEvent.click(await button(name))
const pieceOn = (square: string) =>
  document.querySelector(`[data-square="${square}"] [data-piece]`)?.getAttribute('data-piece')

async function play(move: string) {
  const input = await screen.findByLabelText<HTMLInputElement>('Type a move')
  await waitFor(() => expect(screen.getByRole('button', { name: /Hint|Show the move/ })).toBeEnabled())
  fireEvent.change(input, { target: { value: move } })
  act(() => fireEvent.submit(input.form!))
}

let server: ReturnType<typeof startServer>
beforeEach(() => {
  document.cookie = 'XSRF-TOKEN=token-1'
  server = startServer()
})

test('takes a whole lesson and saves each step', async () => {
  renderApp('/lessons')
  fireEvent.click(await screen.findByRole('link', { name: /The rook/ }))
  expect(await screen.findByRole('heading', { name: 'Meet the rook' })).toBeInTheDocument()
  expect(screen.getByText('Second part.')).toBeInTheDocument()
  await click('Continue')

  expect(await screen.findByRole('heading', { name: 'Climb' })).toHaveFocus()
  expect(await button('Continue')).toBeDisabled()
  await play('Rb7')
  expect(await screen.findByText('Right. Keep going.')).toBeInTheDocument()
  await waitFor(() => expect(pieceOn('c8')).toBe('bK'))
  await play('Rh7')
  await waitFor(() => expect(pieceOn('d8')).toBe('bK'))
  await play('Ra8')
  expect(await screen.findByText('Checkmate it is.')).toBeInTheDocument()
  await click('Continue')

  await click('Checkmate')
  expect(screen.getByText('There is no check.')).toBeInTheDocument()
  expect(await button('Finish lesson')).toBeDisabled()
  await click('Stalemate')
  expect(screen.getByText('It is a draw.')).toBeInTheDocument()
  await click('Finish lesson')

  expect(await screen.findByRole('heading', { name: 'Lesson complete' })).toBeInTheDocument()
  await waitFor(() => expect(server.saves).toEqual([1, 2, 3]))
  fireEvent.click(screen.getByRole('link', { name: 'All lessons' }))
  expect(await screen.findByText('Completed')).toBeInTheDocument()
})

test('goes on where it stopped, explains mistakes and gives hints', async () => {
  server.stepsDone = 1
  renderApp('/lessons/rook')
  expect(await screen.findByRole('heading', { name: 'Climb' })).toBeInTheDocument()
  await play('Ra8')
  expect(await screen.findByText('Too early.')).toBeInTheDocument()
  await waitFor(() => expect(pieceOn('a6')).toBe('wR'))
  await play('Kf1')
  expect(await screen.findByText(/isn’t the one to practise/)).toBeInTheDocument()
  await waitFor(() => expect(pieceOn('g1')).toBe('wK'))

  await click('Hint')
  expect(screen.getByText('Use the b-file.')).toBeInTheDocument()
  await click('Show the move')
  expect(screen.getByText(/Play Rb7\./)).toBeInTheDocument()

  // Steps that are already done can be looked at again without redoing or resaving them.
  await click('Back')
  await click('Continue')
  expect(await screen.findByRole('heading', { name: 'Climb' })).toBeInTheDocument()
  expect(server.saves).toEqual([])
})

test('says when progress could not be saved, but lets the reader go on', async () => {
  server.failSaves = true
  renderApp('/lessons/rook')
  await click('Continue')
  expect(await screen.findByText(/wasn’t saved. This lesson has changed\./)).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Climb' })).toBeInTheDocument()
})

test('visitors can take lessons without saving', async () => {
  server.loggedIn = false
  const { unmount } = renderApp('/lessons')
  expect(await screen.findByText(/to keep your progress/)).toBeInTheDocument()
  unmount()
  renderApp('/lessons/rook')
  await click('Continue')
  expect(await screen.findByRole('heading', { name: 'Climb' })).toBeInTheDocument()
  expect(server.saves).toEqual([])
})

test('handles a lesson that does not exist', async () => {
  renderApp('/lessons/nonsense')
  expect(await screen.findByText('There is no such lesson.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'All lessons' })).toBeInTheDocument()
})
