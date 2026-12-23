import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from '../../api/client'
import { useMe } from '../account/account'
import { formatEngineLine, toUci } from '../game/game'
import { useGameStore } from '../game/gameStore'
import { exportPgn, importPgn } from '../game/pgn'

export interface GameSummary {
  id: string
  white: string | null
  black: string | null
  result: string | null
  openingMoves: string
  moveCount: number
  updatedAt: string
}

interface SavedGame {
  id: string
  pgn: string
}

const listKey = (userId: string | undefined) => ['games', userId]

/** A session can end on the server at any time. Ask again who is logged in. */
function useSessionCheck() {
  const queryClient = useQueryClient()
  return (error: Error) => {
    if (error instanceof ApiError && error.status === 401) void queryClient.invalidateQueries({ queryKey: ['me'] })
  }
}

export function useSavedGames() {
  const { user } = useMe()
  return useQuery({
    queryKey: listKey(user?.id),
    queryFn: () => api<GameSummary[]>('/api/games'),
    enabled: user !== null,
  })
}

export function useSaveGame() {
  const { user } = useMe()
  const queryClient = useQueryClient()
  const checkSession = useSessionCheck()

  return useMutation({
    mutationFn: async () => {
      if (!user) throw new ApiError(401, 'Log in to save this game.')
      const { line, saved, markSaved, forgetSaved } = useGameStore.getState()
      const whole = { ...line, ply: line.moves.length }
      const { pgn, result } = exportPgn(line)
      const body = {
        pgn,
        white: line.info?.white.slice(0, 100),
        black: line.info?.black.slice(0, 100),
        result,
        openingMoves: formatEngineLine({ moves: [], ply: 0 }, toUci(whole), 6),
        moveCount: line.moves.length,
      }
      const existing = saved[line.game]
      try {
        const game =
          existing?.userId === user.id
            ? await api<SavedGame>(`/api/games/${existing.id}`, 'PUT', body)
            : await api<SavedGame>('/api/games', 'POST', body)
        markSaved(line.game, { id: game.id, userId: user.id, moves: line.moves })
      } catch (error) {
        if (error instanceof ApiError && error.status === 404 && existing) {
          forgetSaved(existing.id)
          throw new ApiError(404, 'The saved copy was deleted. Save again to keep this game as a new one.')
        }
        throw error
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: listKey(user?.id) }),
    onError: checkSession,
  })
}

export function useOpenGame() {
  const { user } = useMe()
  const checkSession = useSessionCheck()
  return useMutation({
    mutationFn: async (id: string) => {
      const { pgn } = await api<SavedGame>(`/api/games/${id}`)
      const result = importPgn(pgn)
      if ('error' in result) throw new Error('This saved game could not be read.')
      const { load, markSaved } = useGameStore.getState()
      load({ ...result.line, ply: result.line.moves.length })
      const { line } = useGameStore.getState()
      if (user) markSaved(line.game, { id, userId: user.id, moves: line.moves })
    },
    onError: checkSession,
  })
}

export function useDeleteGame() {
  const { user } = useMe()
  const queryClient = useQueryClient()
  const checkSession = useSessionCheck()
  return useMutation({
    mutationFn: async (id: string) => {
      try {
        await api<void>(`/api/games/${id}`, 'DELETE')
      } catch (error) {
        // Already deleted, perhaps in another tab, is the outcome that was asked for.
        if (!(error instanceof ApiError && error.status === 404)) throw error
      }
      useGameStore.getState().forgetSaved(id)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: listKey(user?.id) }),
    onError: checkSession,
  })
}
