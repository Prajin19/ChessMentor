import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { ApiError, request } from '../../api/client'
import { toUci, type GameLine } from '../game/game'
import { gatherFacts, type PositionFacts } from './facts'

export const levels = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'] as const
export type Level = (typeof levels)[number]

export interface Ask {
  kind: 'EXPLAIN_MOVE' | 'SUGGEST_PLAN' | 'QUESTION'
  text?: string
}

export interface Exchange {
  ask: Ask
  answer: string
  state: 'analysing' | 'thinking' | 'writing' | 'done' | 'stopped' | 'failed'
  /** Something to tell the player below the answer. */
  note?: string
}

interface Thread {
  facts?: PositionFacts
  exchanges: Exchange[]
}

interface CoachStore {
  level: Level
  /** Conversations by user and position, so stepping through a game keeps each answer. */
  threads: Record<string, Thread>
  /** The conversation being answered, or null. */
  running: string | null
  setLevel: (level: Level) => void
  /** Throws an ApiError only if the session has ended. */
  ask: (userId: string, line: GameLine, ask: Ask) => Promise<void>
  stop: () => void
}

const MAX_EARLIER = 5
const interrupted = 'The answer was interrupted. Ask again to get a full one.'
let run: AbortController | null = null

export const threadKey = (userId: string, line: GameLine) => `${userId} ${toUci(line).join(' ')}`

interface StreamMessage {
  text?: string
  done?: boolean
  cutShort?: boolean
  error?: string
}

/** Reads one JSON object per line, however the network splits them up. */
async function* readMessages(response: Response): AsyncGenerator<StreamMessage> {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let rest = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return
    const lines = (rest + value).split('\n')
    rest = lines.pop() ?? ''
    for (const line of lines) yield JSON.parse(line) as StreamMessage
  }
}

export const useCoachStore = create<CoachStore>()(
  persist(
    (set, get) => ({
      level: 'BEGINNER',
      threads: {},
      running: null,

      setLevel: (level) => set({ level }),
      stop: () => run?.abort(),

      ask: async (userId, line, ask) => {
        if (get().running !== null) return
        const key = threadKey(userId, line)
        const { signal } = (run = new AbortController())
        const thread = get().threads[key]
        // Questions that never got an answer are replaced by the new one.
        const earlier = (thread?.exchanges ?? []).filter(({ answer }) => answer !== '')
        let current: Exchange = { ask, answer: '', state: 'analysing' }
        let facts = thread?.facts

        const show = (change: Partial<Exchange>) => {
          current = { ...current, ...change }
          set(({ threads }) => ({
            threads: { ...threads, [key]: { facts, exchanges: [...earlier, current] } },
          }))
        }

        set({ running: key })
        show({})
        try {
          facts ??= await gatherFacts(line, signal)
          show({ state: 'thinking' })
          const response = await request(
            '/api/coach/answers',
            'POST',
            {
              ...facts,
              level: get().level,
              ask,
              earlier: earlier.slice(-MAX_EARLIER).map(({ ask, answer }) => ({ ask, answer })),
            },
            signal,
          )
          for await (const message of readMessages(response)) {
            if (message.text) show({ state: 'writing', answer: current.answer + message.text })
            if (message.error) show({ state: 'failed', note: message.error })
            if (message.done) {
              show({ state: 'done', note: message.cutShort ? 'This answer reached its length limit.' : undefined })
            }
          }
          if (current.state === 'writing' || current.state === 'thinking') {
            show({ state: 'failed', note: interrupted })
          }
        } catch (error) {
          if (signal.aborted) show({ state: 'stopped', note: 'You stopped this answer.' })
          else if (error instanceof ApiError) show({ state: 'failed', note: error.message })
          else if (current.state === 'analysing') {
            show({ state: 'failed', note: 'The chess engine could not check this position. Try again.' })
          } else show({ state: 'failed', note: interrupted })
          if (error instanceof ApiError && error.status === 401) throw error
        } finally {
          set({ running: null })
        }
      },
    }),
    { name: 'chessmentor-coach', partialize: ({ level }) => ({ level }) },
  ),
)
