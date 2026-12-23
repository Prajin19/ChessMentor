import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from '../../api/client'

export interface LessonSummary {
  slug: string
  title: string
  summary: string
  stepCount: number
  stepsDone: number
  completed: boolean
}

export interface Course {
  slug: string
  title: string
  level: string
  description: string
  lessons: LessonSummary[]
}

interface StepBase {
  title: string
  /** Paragraphs are separated by an empty line. */
  text: string
  fen: string
}

export interface ReadStep extends StepBase {
  type: 'read'
  /** Squares the text talks about. */
  marks?: string[]
}

/** "Follow" names the move to play, "find" leaves it to the reader. */
export interface PlayStep extends StepBase {
  type: 'follow' | 'find'
  /** In engine notation, starting and ending with the reader's. The opponent's are played for them. */
  moves: string[]
  /** Other right answers for the last move. Any checkmate is right where the last move is one. */
  accept?: string[]
  hint: string
  success: string
  /** What to say about particular wrong moves. */
  wrong?: Record<string, string>
}

export interface ChooseStep extends StepBase {
  type: 'choose'
  options: { text: string; reply: string; right?: boolean }[]
}

export type Step = ReadStep | PlayStep | ChooseStep

export interface Lesson {
  slug: string
  title: string
  version: number
  steps: Step[]
  stepsDone: number
  completed: boolean
  nextSlug: string | null
}

/** The user is part of every key, so nobody sees another user's progress after logging in. */
const listKey = (userId: string | undefined) => ['lessons', userId]

export const useCourses = (userId: string | undefined, enabled: boolean) =>
  useQuery({ queryKey: listKey(userId), queryFn: () => api<Course[]>('/api/lessons'), enabled })

export const useLesson = (slug: string, userId: string | undefined, enabled: boolean) =>
  useQuery({
    queryKey: ['lesson', slug, userId],
    queryFn: () => api<Lesson>(`/api/lessons/${encodeURIComponent(slug)}`),
    enabled,
    // The page keeps its own place in the lesson from here on.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    gcTime: 0,
  })

export function useSaveProgress(lesson: Lesson, userId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    // One at a time and in order, so completing a lesson is always saved last.
    scope: { id: `lesson-${lesson.slug}` },
    mutationFn: (stepsDone: number) =>
      api<void>(`/api/lessons/${lesson.slug}/progress`, 'PUT', { version: lesson.version, stepsDone }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: listKey(userId) }),
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) void queryClient.invalidateQueries({ queryKey: ['me'] })
    },
  })
}
