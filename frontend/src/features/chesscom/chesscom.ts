import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { create } from 'zustand'
import { api, ApiError } from '../../api/client'
import { useMe } from '../account/account'
import type { GameLine } from '../game/game'
import { importPgn } from '../game/pgn'

/**
 * Chess.com's public data, read straight from the visitor's browser. It needs no key or login.
 * https://www.chess.com/news/view/published-data-api
 */
const base = 'https://api.chess.com/pub/player'

type Side = 'white' | 'black'

interface ApiPlayer {
  username: string
  rating: number
  result: string
}

export interface ApiGame {
  url: string
  /** Missing for some unusual games. */
  pgn?: string
  end_time: number
  rules: string
  time_class: string
  white: ApiPlayer
  black: ApiPlayer
  eco?: string
}

export interface ChessComGame {
  url: string
  pgn: string
  side: Side
  opponent: string
  opponentRating: number
  rating: number
  outcome: 'Won' | 'Lost' | 'Drew'
  timeClass: string
  opening?: string
  endedAt: Date
}

export class PlayerNotFound extends Error {}

// Chess.com only promises not to refuse requests that are made one after another.
let last: Promise<unknown> = Promise.resolve()

function get<T>(url: string): Promise<T> {
  const next = last.then(async () => {
    let response: Response
    try {
      response = await fetch(url)
    } catch {
      throw new Error('ChessMentor can’t reach Chess.com. Check your connection or ad blocker, then try again.')
    }
    if (response.status === 404 || response.status === 410) throw new PlayerNotFound('Chess.com has no player with this name.')
    if (response.status === 429) throw new Error('Chess.com is getting too many requests. Wait a minute, then try again.')
    if (!response.ok) throw new Error('Chess.com isn’t answering properly. Try again in a few minutes.')
    return (await response.json()) as T
  })
  last = next.catch(() => undefined)
  return next
}

/** Other spellings are redirected, which costs an extra request. */
const playerUrl = (username: string) => `${base}/${encodeURIComponent(username.toLowerCase())}`

/** ".../openings/Four-Knights-Game-Glek-Variation-4...Bc5" becomes "Four Knights Game Glek Variation". */
export function openingName(url: string | undefined): string | undefined {
  const name = url?.split('/').at(-1)?.replace(/(-with)?(-|\.\.\.)\d.*$/, '').replaceAll('-', ' ')
  return name && name !== 'Undefined' ? name : undefined
}

/** A month's games from the player's point of view, newest first. Leaves out variants such as Chess960. */
export function readGames(games: ApiGame[], username: string): ChessComGame[] {
  return games
    .flatMap((game) => {
      if (game.rules !== 'chess' || !game.pgn) return []
      const side: Side = game.white.username.toLowerCase() === username.toLowerCase() ? 'white' : 'black'
      const own = game[side]
      const other = game[side === 'white' ? 'black' : 'white']
      return {
        url: game.url,
        pgn: game.pgn,
        side,
        opponent: other.username,
        opponentRating: other.rating,
        rating: own.rating,
        outcome: own.result === 'win' ? ('Won' as const) : other.result === 'win' ? ('Lost' as const) : ('Drew' as const),
        timeClass: game.time_class,
        opening: openingName(game.eco),
        endedAt: new Date(game.end_time * 1000),
      }
    })
    .reverse()
}

export function readLine(pgn: string): GameLine {
  const result = importPgn(pgn)
  if ('error' in result) throw new Error(result.error)
  return result.line
}

const ratingNames = { chess_rapid: 'Rapid', chess_blitz: 'Blitz', chess_bullet: 'Bullet', chess_daily: 'Daily' }

type Stats = Partial<Record<keyof typeof ratingNames, { last?: { rating: number } }>>

export function useRatings(username: string) {
  return useQuery({
    queryKey: ['chess-com', 'ratings', username.toLowerCase()],
    queryFn: () => get<Stats>(`${playerUrl(username)}/stats`),
    staleTime: 10 * 60_000,
    retry: false,
    select: (stats) =>
      (Object.keys(ratingNames) as (keyof typeof ratingNames)[]).flatMap((key) => {
        const rating = stats[key]?.last?.rating
        return rating === undefined ? [] : [{ name: ratingNames[key], rating }]
      }),
  })
}

/** Games by month, newest first. Each page is one month. */
export function useChessComGames(username: string) {
  const player = username.toLowerCase()
  const months = useQuery({
    queryKey: ['chess-com', 'months', player],
    queryFn: async () => (await get<{ archives: string[] }>(`${playerUrl(username)}/games/archives`)).archives.toReversed(),
    staleTime: 10 * 60_000,
    retry: false,
  })
  const list = months.data ?? []
  const games = useInfiniteQuery({
    queryKey: ['chess-com', 'games', player],
    queryFn: async ({ pageParam }) => {
      // Skip months with only variants, but not endlessly.
      for (let index = pageParam; ; index++) {
        const month = list[index]
        if (!month) return { games: [], next: undefined }
        const found = readGames((await get<{ games: ApiGame[] }>(month)).games, username)
        const next = index + 1 < list.length ? index + 1 : undefined
        if (found.length > 0 || next === undefined || index - pageParam >= 5) return { games: found, next }
      }
    },
    initialPageParam: 0,
    getNextPageParam: ({ next }) => next,
    enabled: months.isSuccess,
    staleTime: 10 * 60_000,
    retry: false,
  })
  return {
    games: games.data?.pages.flatMap((page) => page.games) ?? [],
    isLoading: months.isPending || games.isPending,
    error: months.error ?? games.error,
    retry: () => {
      if (months.error) void months.refetch()
      else if (games.data) void games.fetchNextPage()
      else void games.refetch()
    },
    hasMore: games.hasNextPage,
    isLoadingMore: games.isFetchingNextPage,
    loadMore: () => games.fetchNextPage(),
  }
}

const STORED = 'chessmentor.chess-com'

/** Without an account the profile stays in this browser. Some browsers refuse storage, and then it is just not remembered. */
function readStored(): string | null {
  try {
    return localStorage.getItem(STORED)
  } catch {
    return null
  }
}

export const useVisitorPlayer = create<{ username: string | null; setUsername: (username: string | null) => void }>()((set) => ({
  username: readStored(),
  setUsername: (username) => {
    try {
      if (username === null) localStorage.removeItem(STORED)
      else localStorage.setItem(STORED, username)
    } catch {
      // Nothing to do.
    }
    set({ username })
  },
}))

const profileLink =
  /^(?:https?:\/\/)?(?:[\w-]+\.)?chess\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:member|games\/archive|stats(?:\/[a-z]+)*)\/([\w-]+)\/?(?:[/?#].*)?$/i

/** Reads the player from a profile link such as "https://www.chess.com/member/Ada", or a username. */
export function readPlayer(text: string): string {
  const typed = text.trim()
  const name = profileLink.exec(typed)?.[1] ?? typed.replace(/^@/, '')
  if (/^[\w-]{1,50}$/.test(name)) return name
  if (/chess\.com\/(?:[a-z-]+\/)?(?:game|live|daily|analysis)/i.test(typed)) {
    throw new Error('This is a link to one game. Paste the link to your profile, such as chess.com/member/yourname.')
  }
  throw new Error('Paste a profile link such as chess.com/member/yourname, or type a username.')
}

/** Adds a profile after checking that it exists, or removes it with null. */
export function useSetChessComPlayer() {
  const queryClient = useQueryClient()
  const { user } = useMe()
  const setVisitor = useVisitorPlayer((state) => state.setUsername)
  return useMutation({
    mutationFn: async (profile: string | null) => {
      let name = profile === null ? null : readPlayer(profile)
      if (name !== null) {
        const found = await get<{ url: string }>(playerUrl(name))
        // The profile's address has the capitals the player chose.
        const spelled = found.url.split('/').at(-1)
        if (spelled?.toLowerCase() === name.toLowerCase()) name = spelled
      }
      if (user) await api<void>('/api/account/chess-com', 'PUT', { username: name })
      // With an account, this only clears what the browser kept from before.
      setVisitor(user ? null : name)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['me'] }),
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) void queryClient.invalidateQueries({ queryKey: ['me'] })
    },
  })
}
