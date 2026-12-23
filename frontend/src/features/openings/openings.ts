import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Chess } from 'chess.js'
import { api, ApiError } from '../../api/client'

export interface OpeningLine {
  slug: string
  /** The code opening books use, such as C54. */
  eco: string
  name: string
  /** The side the user plays. */
  side: 'white' | 'black'
  idea: string
  /** In standard notation, separated by spaces, from the start of the game. */
  moves: string
  /** One explanation for each of the user's moves. */
  reasons: string[]
  reviews: number
  /** Null while the line is new to the user. */
  dueAt: string | null
  due: boolean
}

export const startFen = new Chess().fen()

/** Turns "e4 e5 Nf3" into e2e4, e7e5, g1f3. */
export function engineMoves(line: OpeningLine): string[] {
  const chess = new Chess()
  return line.moves.split(' ').map((san) => chess.move(san).lan)
}

/** The line to train after this one: whatever is due first, then something new. */
export function nextLine(lines: OpeningLine[], current?: string): OpeningLine | undefined {
  const others = lines.filter(({ slug }) => slug !== current)
  const due = others.filter((line) => line.due).sort((a, b) => a.dueAt!.localeCompare(b.dueAt!))
  return due[0] ?? others.find(({ dueAt }) => dueAt === null)
}

/** "in 10 minutes", "in 3 days" */
export function describeWait(dueAt: string, now = Date.now()): string {
  const minutes = Math.max(1, Math.round((Date.parse(dueAt) - now) / 60_000))
  const format = (count: number, unit: string) => `in ${count} ${unit}${count === 1 ? '' : 's'}`
  if (minutes < 60) return format(minutes, 'minute')
  // The first gap is a little under a day.
  if (minutes < 18 * 60) return format(Math.round(minutes / 60), 'hour')
  return format(Math.max(1, Math.round(minutes / (24 * 60))), 'day')
}

const listKey = (userId: string | undefined) => ['openings', userId]

export const useOpenings = (userId: string | undefined, enabled: boolean) =>
  useQuery({ queryKey: listKey(userId), queryFn: () => api<OpeningLine[]>('/api/openings'), enabled })

export function useSaveReview(line: OpeningLine, userId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (clean: boolean) =>
      api<{ dueAt: string }>(`/api/openings/${line.slug}/reviews`, 'POST', { reviews: line.reviews, clean }),
    // Also after a conflict, which means that this page was out of date.
    onSettled: () => queryClient.invalidateQueries({ queryKey: listKey(userId) }),
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) void queryClient.invalidateQueries({ queryKey: ['me'] })
    },
  })
}
