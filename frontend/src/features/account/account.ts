import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { api, ApiError } from '../../api/client'

export interface User {
  id: string
  email: string
  displayName: string
  /** The public Chess.com profile the user added. */
  chessComUsername?: string | null
}

interface MeResponse {
  user: User | null
}

const meKey = ['me']

function forgetUser(queryClient: QueryClient) {
  queryClient.removeQueries({ queryKey: ['games'] })
  queryClient.setQueryData<MeResponse>(meKey, { user: null })
}

export function useMe() {
  const { data, isPending } = useQuery({
    queryKey: meKey,
    queryFn: () => api<MeResponse>('/api/auth/me'),
    staleTime: Infinity,
  })
  return { user: data?.user ?? null, isPending }
}

export function useStartSession(kind: 'login' | 'register') {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (details: Record<string, string>) => api<MeResponse>(`/api/auth/${kind}`, 'POST', details),
    onSuccess: (me) => {
      // Nothing cached for an earlier user may appear for this one.
      queryClient.removeQueries({ queryKey: ['games'] })
      queryClient.setQueryData(meKey, me)
    },
  })
}

export function useLogOut() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api<void>('/api/auth/logout', 'POST'),
    onSuccess: () => forgetUser(queryClient),
  })
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (email: string) => api<void>('/api/auth/forgot-password', 'POST', { email }),
  })
}

export function useResetPassword() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (details: { token: string; password: string }) =>
      api<void>('/api/auth/reset-password', 'POST', details),
    // The server has ended every login. If this browser belongs to someone else, asking again shows them.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: meKey }),
  })
}

export function useDeleteAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (password: string) => api<void>('/api/account/delete', 'POST', { password }),
    onSuccess: () => forgetUser(queryClient),
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) void queryClient.invalidateQueries({ queryKey: meKey })
    },
  })
}
