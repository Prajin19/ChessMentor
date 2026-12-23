import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '../../api/client'

export interface Hint {
  /** 1 gives the idea, 2 adds the piece's square, 3 adds the move. */
  stage: number
  idea: string
  square: string | null
  move: string | null
}

export interface Puzzle {
  id: string
  fen: string
  moves: string[]
  mistake: boolean
  hint: Hint | null
  userRating: number
  finished: number
}

export interface Outcome {
  result: 'SOLVED' | 'HELPED' | 'MISSED'
  userRating: number
  ratingChange: number
  puzzleRating: number
  themes: string[]
  solution: string[]
}

interface MoveResponse {
  correct: boolean
  reply: string | null
  outcome: Outcome | null
}

export interface Theme {
  key: string
  name: string
}

export const useThemes = () =>
  useQuery({
    queryKey: ['puzzle-themes'],
    queryFn: () => api<Theme[]>('/api/puzzles/themes'),
    staleTime: Infinity,
  })

/** Asking again returns the same puzzle until it is finished, so this is safe to repeat. */
export const usePuzzle = (userId: string, theme: string | null) =>
  useQuery({
    queryKey: ['puzzle', userId, theme],
    queryFn: () => api<Puzzle>('/api/puzzles/next', 'POST', { theme }),
    placeholderData: keepPreviousData,
    // Coming back to the tab must not reset the board halfway through a move.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    gcTime: 0,
  })

export const sendMove = (id: string, ply: number, move: string) =>
  api<MoveResponse>(`/api/puzzles/${id}/moves`, 'POST', { ply, move })

export const requestHint = (id: string) => api<Hint>(`/api/puzzles/${id}/hint`, 'POST')

export const giveUp = (id: string) => api<Outcome>(`/api/puzzles/${id}/solution`, 'POST')
