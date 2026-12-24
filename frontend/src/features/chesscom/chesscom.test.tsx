import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { renderApp } from '../../test/renderApp'
import { useAnalysisStore } from '../analysis/analysisStore'
import { useGameStore } from '../game/gameStore'
import { openingName, readGames, readLine, readPlayer, useVisitorPlayer, type ApiGame } from './chesscom'

vi.mock('../analysis/stockfish', () => ({ getEngine: vi.fn() }))

const player = 'https://api.chess.com/pub/player/ada-l'

function game(number: number, white: [string, string], black: [string, string], extra: Partial<ApiGame> = {}): ApiGame {
  return {
    url: `https://www.chess.com/game/live/${number}`,
    // Written the way Chess.com does, with clock times.
    pgn: `[Event "Live Chess"]\n[White "${white[0]}"]\n[Black "${black[0]}"]\n[Result "0-1"]\n\n1. f3 {[%clk 0:03:00]} 1... e5 {[%clk 0:02:59.9]} 2. g4 {[%clk 0:02:58.7]} 2... Qh4# {[%clk 0:02:57]} 0-1\n`,
    end_time: 1_796_000_000 + number,
    rules: 'chess',
    time_class: 'blitz',
    white: { username: white[0], rating: 1500, result: white[1] },
    black: { username: black[0], rating: 1510, result: black[1] },
    ...extra,
  }
}

let chessComUsername: string | null
let loggedIn: boolean
let saved: unknown[]
let chessCom: Record<string, unknown>

beforeEach(() => {
  // There is no engine here.
  useAnalysisStore.setState({ showBest: false })
  localStorage.clear()
  useVisitorPlayer.setState({ username: null })
  loggedIn = true
  chessComUsername = null
  saved = []
  chessCom = {
    [player]: { url: 'https://www.chess.com/member/Ada-L' },
    [`${player}/stats`]: { chess_blitz: { last: { rating: 1512 } }, chess960_daily: { last: { rating: 900 } }, chess_daily: {} },
    [`${player}/games/archives`]: { archives: [`${player}/games/2026/10`, `${player}/games/2026/11`, `${player}/games/2026/12`] },
    [`${player}/games/2026/10`]: { games: [game(1, ['Ada-L', 'agreed'], ['Oldest', 'agreed'])] },
    // Only a variant, so this month is skipped.
    [`${player}/games/2026/11`]: { games: [game(2, ['Ada-L', 'win'], ['Variant', 'resigned'], { rules: 'chess960' })] },
    [`${player}/games/2026/12`]: {
      games: [game(3, ['Ada-L', 'checkmated'], ['Grace', 'win']), game(4, ['Linus', 'checkmated'], ['Ada-L', 'win'])],
    },
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit = {}) => {
      if (path.startsWith('https://')) {
        return path in chessCom ? Response.json(chessCom[path]) : Response.json({ code: 0 }, { status: 404 })
      }
      if (path === '/api/account/chess-com') {
        const body = JSON.parse(init.body as string)
        saved.push(body)
        chessComUsername = body.username
        return new Response(null, { status: 204 })
      }
      if (path === '/api/auth/me') {
        if (!loggedIn) return Response.json({ user: null })
        return Response.json({ user: { id: 'u1', email: 'a@example.com', displayName: 'Ada', chessComUsername } })
      }
      return Response.json({ status: 'UP' })
    }),
  )
})

async function add(name: string) {
  renderApp('/games/chess-com')
  fireEvent.change(await screen.findByLabelText('Chess.com profile link'), { target: { value: name } })
  fireEvent.click(screen.getByRole('button', { name: 'Get my games' }))
}

test('adds a profile, lists its games and opens one from the player’s side', async () => {
  await add(' https://www.chess.com/member/ada-l ')
  const list = await screen.findByRole('list', { name: 'Chess.com games' })
  expect(saved).toEqual([{ username: 'Ada-L' }])
  const rows = within(list).getAllByRole('listitem').map((row) => row.textContent)
  expect(rows).toHaveLength(2)
  expect(rows[0]).toContain('Won against Linus (1500)')
  expect(rows[1]).toContain('Lost against Grace (1510)')
  expect(screen.getByLabelText('Ratings')).toHaveTextContent(/^Blitz1512$/)

  fireEvent.click(within(list).getByRole('button', { name: /against Linus/ }))
  await waitFor(() => expect(screen.getByRole('region', { name: 'Chessboard' })).toBeInTheDocument())
  const { line, orientation } = useGameStore.getState()
  expect(orientation).toBe('black')
  expect(line.moves.map(({ san }) => san)).toEqual(['f3', 'e5', 'g4', 'Qh4#'])
})

test('goes back to older months and skips those with only variants', async () => {
  chessComUsername = 'Ada-L'
  renderApp('/games/chess-com')
  fireEvent.click(await screen.findByRole('button', { name: 'Show older games' }))
  expect(await screen.findByText(/Drew against Oldest/)).toBeInTheDocument()
  expect(screen.queryByText(/Variant \(/)).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Show older games' })).not.toBeInTheDocument()
})

test('does not save a name that Chess.com does not know', async () => {
  await add('nobody')
  expect(await screen.findByText('Chess.com has no player with this name.')).toBeInTheDocument()
  expect(saved).toEqual([])
})

test('does not send text that can’t be a username', async () => {
  await add('../clubs')
  expect(await screen.findByText(/^Paste a profile link/)).toBeInTheDocument()
  expect(vi.mocked(fetch).mock.calls.filter(([path]) => String(path).startsWith('https://'))).toEqual([])
})

test('explains when Chess.com fails, and tries again', async () => {
  chessComUsername = 'Ada-L'
  const archives = chessCom[`${player}/games/archives`]
  delete chessCom[`${player}/games/archives`]
  renderApp('/games/chess-com')
  const again = await screen.findByRole('button', { name: 'Try again' })
  chessCom[`${player}/games/archives`] = archives
  fireEvent.click(again)
  expect(await screen.findByText(/Won against Linus/)).toBeInTheDocument()
})

test('removes the profile', async () => {
  chessComUsername = 'Ada-L'
  renderApp('/games/chess-com')
  fireEvent.click(await screen.findByRole('button', { name: 'Remove profile' }))
  expect(await screen.findByLabelText('Chess.com profile link')).toBeInTheDocument()
  expect(saved).toEqual([{ username: null }])
})

test('reads opening names and results', () => {
  expect(openingName('https://www.chess.com/openings/Four-Knights-Game-Glek-Variation-4...Bc5-5.Bg2')).toBe('Four Knights Game Glek Variation')
  expect(openingName('https://www.chess.com/openings/Bogo-Indian-Defense-Vitolins-Variation...6.g3-b6')).toBe('Bogo Indian Defense Vitolins Variation')
  expect(openingName('https://www.chess.com/openings/Modern-Defense-with-1-e4')).toBe('Modern Defense')
  expect(openingName('https://www.chess.com/openings/Undefined')).toBeUndefined()
  expect(openingName(undefined)).toBeUndefined()
  const [draw] = readGames([game(1, ['x', 'timevsinsufficient'], ['ADA', 'timeout'])], 'ada')
  expect(draw).toMatchObject({ side: 'black', outcome: 'Drew', opponent: 'x' })
  expect(() => readLine('nonsense [')).toThrow()
})

test('a visitor pastes a link without an account, from a button beside the board', async () => {
  loggedIn = false
  renderApp('/board')
  fireEvent.click(await screen.findByRole('link', { name: 'Get my games from Chess.com' }))
  fireEvent.change(await screen.findByLabelText('Chess.com profile link'), { target: { value: 'chess.com/member/ada-l' } })
  fireEvent.click(screen.getByRole('button', { name: 'Get my games' }))
  expect(await screen.findByText(/Won against Linus/)).toBeInTheDocument()
  expect(saved).toEqual([])
  expect(localStorage.getItem('chessmentor.chess-com')).toBe('Ada-L')

  fireEvent.click(screen.getByRole('button', { name: 'Remove profile' }))
  expect(await screen.findByLabelText('Chess.com profile link')).toBeInTheDocument()
  expect(localStorage.getItem('chessmentor.chess-com')).toBeNull()
})

test('after signing up, the profile from before is filled in', async () => {
  useVisitorPlayer.setState({ username: 'Ada-L' })
  renderApp('/games/chess-com')
  expect(await screen.findByLabelText('Chess.com profile link')).toHaveValue('Ada-L')
})

test('reads the player from the links people copy', () => {
  for (const text of [
    'https://www.chess.com/member/Ada-L',
    'http://chess.com/member/Ada-L/',
    'chess.com/member/Ada-L?ref=1',
    'https://www.chess.com/member/Ada-L/games',
    'https://www.chess.com/de/member/Ada-L',
    'https://www.chess.com/games/archive/Ada-L?gameType=live',
    'https://www.chess.com/stats/live/rapid/Ada-L',
    '@Ada-L',
    ' Ada-L ',
  ]) {
    expect(readPlayer(text), text).toBe('Ada-L')
  }
  expect(() => readPlayer('https://www.chess.com/game/live/123456')).toThrow('link to one game')
  for (const text of ['https://example.com/member/Ada-L', 'https://notchess.com/member/Ada-L', 'two words', '']) {
    expect(() => readPlayer(text), text).toThrow('Paste a profile link')
  }
})
