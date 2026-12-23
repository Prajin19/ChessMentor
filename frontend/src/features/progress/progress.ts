import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/client'
import type { Course } from '../lessons/lessons'
import type { OpeningLine } from '../openings/openings'

export interface RecentPuzzle {
  at: string
  result: 'SOLVED' | 'HELPED' | 'MISSED'
  /** The user's rating after this puzzle. */
  rating: number
}

export interface ThemeProgress {
  key: string
  name: string
  finished: number
  /** Without mistakes or hints. */
  solved: number
}

export interface PuzzleProgress {
  rating: number
  /** Every puzzle ever finished. The rest covers the latest 100. */
  finished: number
  /** Oldest first. */
  recent: RecentPuzzle[]
  themes: ThemeProgress[]
}

export const usePuzzleProgress = (userId: string | undefined) =>
  useQuery({
    queryKey: ['puzzle-progress', userId],
    queryFn: () => api<PuzzleProgress>('/api/puzzles/progress'),
    enabled: userId !== undefined,
  })

/** Fewer puzzles than this say little about a theme. */
export const ENOUGH = 5

const share = ({ solved, finished }: ThemeProgress) => solved / finished

/** Weakest first. Of two equally weak themes, the one with more puzzles is more certain. */
export const rankThemes = (themes: ThemeProgress[]) =>
  themes
    .filter(({ finished }) => finished >= ENOUGH)
    .sort((a, b) => share(a) - share(b) || b.finished - a.finished)

export interface Suggestion {
  title: string
  reason: string
  to: string
}

/** What to do next, most useful first. */
export function suggest(puzzles: PuzzleProgress, courses: Course[], openings: OpeningLine[]): Suggestion[] {
  const suggestions: Suggestion[] = []
  const lessons = courses.flatMap((course) => course.lessons)

  const due = openings.filter((line) => line.due).length
  if (due > 0) {
    suggestions.push({
      title: 'Practise your openings',
      reason: `${due} ${due === 1 ? 'line is' : 'lines are'} ready. Repeating them now helps you remember them.`,
      to: '/openings',
    })
  }

  const started = lessons.find(({ completed, stepsDone }) => !completed && stepsDone > 0)
  if (started) {
    suggestions.push({
      title: `Continue “${started.title}”`,
      reason: `You have done ${started.stepsDone} of ${started.stepCount} steps.`,
      to: `/lessons/${started.slug}`,
    })
  }

  const [weakest] = rankThemes(puzzles.themes)
  if (weakest && share(weakest) < 0.5) {
    suggestions.push({
      title: `Work on ${weakest.name.toLowerCase()}`,
      reason: `Your weakest theme lately: you solved ${weakest.solved} of ${weakest.finished} on your own.`,
      to: `/puzzles?theme=${weakest.key}`,
    })
  }

  const nextLesson = lessons.find(({ completed, stepsDone }) => !completed && stepsDone === 0)
  if (nextLesson) {
    const first = lessons.every(({ completed, stepsDone }) => !completed && stepsDone === 0)
    suggestions.push({
      title: `${first ? 'Start with' : 'Next lesson:'} “${nextLesson.title}”`,
      reason: nextLesson.summary,
      to: `/lessons/${nextLesson.slug}`,
    })
  }

  suggestions.push({
    title: puzzles.finished === 0 ? 'Try your first puzzle' : 'Solve a few puzzles',
    reason: 'They adapt to your strength, so they are never far too easy or too hard.',
    to: '/puzzles',
  })
  return suggestions
}
