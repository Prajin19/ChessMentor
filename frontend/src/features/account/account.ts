import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/client'

export interface User {
  id: string
  email: string
  displayName: string
}

interface MeResponse {
  user: User | null
}

const meKey = ['me']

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
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['games'] })
      queryClient.setQueryData<MeResponse>(meKey, { user: null })
    },
  })
}
