import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { renderApp } from '../../test/renderApp'

vi.mock('../analysis/stockfish', () => ({ getEngine: vi.fn() }))

const user = { id: 'u1', email: 'ada@example.com', displayName: 'Ada' }
const solution = ['f2g3', 'e6e7', 'b2b1', 'b3c1', 'b1c1', 'h6c1']
const fen = 'r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24'
const outcome = { result: 'SOLVED', userRating: 1050, ratingChange: 50, puzzleRating: 1010, themes: ['Hanging piece'], solution: [] }

/** Plays one fixed puzzle by the server's rules. */
function startServer() {
  const server = { ply: 1, hints: 0, nexts: [] as unknown[], refuse: null as Response | null, loggedIn: true }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit = {}) => {
      const body = init.body ? JSON.parse(init.body as string) : undefined
      if (path === '/api/auth/me') return Response.json({ user: server.loggedIn ? user : null })
      if (path === '/api/puzzles/themes') return Response.json([{ key: 'fork', name: 'Fork' }])
      if (path === '/api/puzzles/next') {
        server.nexts.push(body.theme)
        return Response.json({
          id: '00008', fen, moves: solution.slice(0, server.ply), mistake: false, hint: null, userRating: 1000, finished: 0,
        })
      }
      if (path === '/api/puzzles/00008/hint') {
        server.hints++
        return Response.json({
          stage: server.hints,
          idea: 'One piece isn’t properly protected.',
          square: server.hints > 1 ? 'e6' : null,
          move: server.hints > 2 ? 'e6e7' : null,
        })
      }
      if (path === '/api/puzzles/00008/solution') {
        return Response.json({ ...outcome, result: 'MISSED', userRating: 950, ratingChange: -50, solution: solution.slice(server.ply) })
      }
      if (path === '/api/puzzles/00008/moves') {
        if (server.refuse) return server.refuse
        const correct = body.ply === server.ply && body.move === solution[server.ply]
        if (!correct) return Response.json({ correct, reply: null, outcome: null })
        server.ply += 2
        const reply = solution[server.ply - 1] ?? null
        return Response.json({ correct, reply, outcome: reply ? null : outcome })
      }
      return Response.json({ status: 'UP' })
    }),
  )
  return server
}

const pieceOn = (square: string) =>
  document.querySelector(`[data-square="${square}"] [data-piece]`)?.getAttribute('data-piece')
const click = async (name: string) => {
  const button = await screen.findByRole('button', { name })
  await waitFor(() => expect(button).toBeEnabled())
  fireEvent.click(button)
}

async function play(move: string) {
  const input = await screen.findByLabelText<HTMLInputElement>('Type a move')
  // The opponent's move has to be on the board first.
  await waitFor(() => expect(screen.getByRole('button', { name: 'Show solution' })).toBeEnabled())
  fireEvent.change(input, { target: { value: move } })
  act(() => fireEvent.submit(input.form!))
}

let server: ReturnType<typeof startServer>
beforeEach(() => {
  document.cookie = 'XSRF-TOKEN=token-1'
  server = startServer()
})

test('plays a puzzle through, with the opponent answering', async () => {
  renderApp('/puzzles')
  expect(await screen.findByRole('heading', { name: 'White to move' })).toBeInTheDocument()
  await play('Rxe7')
  expect(await screen.findByText('Right. Keep going.')).toBeInTheDocument()
  expect(screen.getByText('24... Bxg3 25. Rxe7 Qb1+')).toBeInTheDocument()
  await play('Nc1')
  await screen.findByText(/26\. Nc1 Qxc1\+/)
  await play('Qxc1')
  expect(await screen.findByRole('heading', { name: 'Solved' })).toBeInTheDocument()
  expect(screen.getByText('+50')).toBeInTheDocument()
  expect(screen.getByText('1050')).toBeInTheDocument()
  expect(screen.getByText('Hanging piece')).toBeInTheDocument()

  server.ply = 1
  await click('Next puzzle')
  expect(await screen.findByRole('heading', { name: 'White to move' })).toBeInTheDocument()
  expect(server.nexts).toHaveLength(2)
})

test('takes a wrong move back', async () => {
  renderApp('/puzzles')
  await play('Qxh7')
  // Legal, but it loses the queen.
  expect(await screen.findByText('That’s not it. Look again.')).toBeInTheDocument()
  await waitFor(() => expect(pieceOn('h6')).toBe('wQ'))
  await play('Ra1')
  expect(screen.getByText(/“Ra1” is not a legal move here/)).toBeInTheDocument()
})

test('gives hints in three stages', async () => {
  renderApp('/puzzles')
  await click('Hint')
  expect(await screen.findByText('One piece isn’t properly protected.')).toBeInTheDocument()
  await click('Show the piece')
  expect(await screen.findByText(/Move the piece on e6/)).toBeInTheDocument()
  await click('Show the move')
  expect(await screen.findByText(/Play Rxe7/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^(Hint|Show the)/ })).not.toBeInTheDocument()
})

test('shows the solution on the board', async () => {
  renderApp('/puzzles')
  await click('Show solution')
  expect(await screen.findByRole('heading', { name: 'The solution' })).toBeInTheDocument()
  expect(await screen.findByText(/27\. Qxc1$/)).toBeInTheDocument()
  expect(screen.getByText('−50')).toBeInTheDocument()
})

test('reloads the puzzle when it went on in another tab', async () => {
  renderApp('/puzzles')
  server.refuse = Response.json({ detail: 'This puzzle has moved on.', errors: {} }, { status: 409 })
  await play('Rxe7')
  server.ply = 3
  await waitFor(() => expect(server.nexts).toHaveLength(2))
  expect(await screen.findByText('24... Bxg3 25. Rxe7 Qb1+')).toBeInTheDocument()
})

test('practises one theme, and asks visitors to log in', async () => {
  const { unmount } = renderApp('/puzzles')
  await screen.findByRole('option', { name: 'Fork' })
  fireEvent.change(screen.getByLabelText('Practise'), { target: { value: 'fork' } })
  await waitFor(() => expect(server.nexts).toEqual([null, 'fork']))
  unmount()

  server.loggedIn = false
  renderApp('/puzzles')
  expect(await screen.findByRole('link', { name: 'Create a free account' })).toBeInTheDocument()
})
