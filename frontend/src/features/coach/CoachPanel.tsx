import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api } from '../../api/client'
import { Button, buttonClass } from '../../ui/Button'
import { useMe } from '../account/account'
import { useAnalysisStore } from '../analysis/analysisStore'
import { chessAt, type GameLine } from '../game/game'
import { levels, threadKey, useCoachStore, type Ask, type Exchange, type Level } from './coachStore'
import { lastMoveText } from './facts'

interface CoachStatus {
  available: boolean
  dailyLimit: number
  remaining: number
}

const levelNames: Record<Level, string> = {
  BEGINNER: 'Beginner',
  INTERMEDIATE: 'Club player',
  ADVANCED: 'Advanced',
}

export function CoachPanel({ line }: { line: GameLine }) {
  const { user, isPending } = useMe()
  if (isPending) return null
  if (user) return <Conversation key={user.id} userId={user.id} line={line} />
  return (
    <div className="p-4">
      <p className="text-muted">
        The coach explains moves in plain language and answers your questions about a position. It needs a free
        account.
      </p>
      <Link to="/login" state={{ from: '/' }} className={`mt-4 ${buttonClass('solid')}`}>
        Log in to ask the coach
      </Link>
    </div>
  )
}

function Conversation({ userId, line }: { userId: string; line: GameLine }) {
  const queryClient = useQueryClient()
  const status = useQuery({ queryKey: ['coach', userId], queryFn: () => api<CoachStatus>('/api/coach') })
  const { level, running, setLevel, ask, stop } = useCoachStore()
  const key = threadKey(userId, line)
  const exchanges = useCoachStore((state) => state.threads[key]?.exchanges) ?? []
  const reviewing = useAnalysisStore((state) => state.reviewing)
  const isOver = useMemo(() => chessAt(line).isGameOver(), [line])
  const [question, setQuestion] = useState('')

  const remaining = status.data?.remaining ?? 0
  const blocked = running !== null || reviewing || remaining === 0

  function send(next: Ask) {
    ask(userId, line, next)
      .catch(() => queryClient.invalidateQueries({ queryKey: ['me'] }))
      .finally(() => void queryClient.invalidateQueries({ queryKey: ['coach', userId] }))
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const text = question.trim()
    if (!text || blocked) return
    send({ kind: 'QUESTION', text })
    setQuestion('')
  }

  if (status.isPending) return <p className="p-4 text-muted">Loading the coach…</p>
  if (status.isError) {
    return (
      <div role="alert" className="p-4">
        <p className="text-bad">{status.error.message}</p>
        <Button className="mt-3" onClick={() => void status.refetch()}>
          Try again
        </Button>
      </div>
    )
  }
  if (!status.data.available) {
    return <p className="p-4 text-muted">The coach isn’t set up on this server yet. Everything else still works.</p>
  }

  return (
    <div className="flex min-h-0 flex-col lg:flex-1">
      <Answers exchanges={exchanges} line={line} />

      <div className="grid grid-cols-1 gap-2 border-t border-line p-3">
        {running !== null ? (
          <div className="flex min-h-11 items-center justify-between gap-3">
            <span className="text-sm text-muted">
              {running === key ? '' : 'The coach is answering about another position.'}
            </span>
            <Button onClick={stop}>Stop</Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2 *:grow">
            {line.ply > 0 && (
              <Button disabled={blocked} onClick={() => send({ kind: 'EXPLAIN_MOVE' })}>
                Explain {lastMoveText(line)}
              </Button>
            )}
            {!isOver && (
              <Button disabled={blocked} onClick={() => send({ kind: 'SUGGEST_PLAN' })}>
                Suggest a plan
              </Button>
            )}
          </div>
        )}
        <form onSubmit={submit} className="flex gap-2">
          <label htmlFor="coach-question" className="sr-only">
            Ask about this position
          </label>
          <input
            id="coach-question"
            value={question}
            maxLength={300}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="Ask about this position"
            autoComplete="off"
            className="h-11 min-w-0 flex-1 rounded-md border border-line bg-canvas px-3 placeholder:text-muted"
          />
          <Button type="submit" disabled={blocked || question.trim() === ''}>
            Ask
          </Button>
        </form>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm text-muted">
          <label className="flex items-center gap-2">
            Level
            <select
              value={level}
              onChange={(event) => setLevel(event.target.value as Level)}
              className="h-9 rounded-md border border-line bg-canvas px-2 text-ivory"
            >
              {levels.map((name) => (
                <option key={name} value={name}>
                  {levelNames[name]}
                </option>
              ))}
            </select>
          </label>
          <span className="text-right tabular-nums">
            {reviewing
              ? 'Ready when the review ends'
              : remaining === 0
                ? 'No answers left today'
                : `${remaining} of ${status.data.dailyLimit} left today`}
          </span>
        </div>
      </div>
    </div>
  )
}

const progress: Partial<Record<Exchange['state'], string>> = {
  analysing: 'Checking the position with the engine…',
  thinking: 'Thinking…',
}

function Answers({ exchanges, line }: { exchanges: Exchange[]; line: GameLine }) {
  const scroller = useRef<HTMLDivElement>(null)
  const count = exchanges.length
  const latest = exchanges.at(-1)

  // Show each new question at the top, so its answer is read from the start.
  useEffect(() => {
    const list = scroller.current
    const newest = list?.lastElementChild
    if (!list || !newest) return
    list.scrollTop += newest.getBoundingClientRect().top - list.getBoundingClientRect().top
  }, [count, line])

  const titles = { EXPLAIN_MOVE: `Explain ${lastMoveText(line)}`, SUGGEST_PLAN: 'Suggest a plan' }

  return (
    <>
      <p role="status" className="sr-only">
        {latest && (latest.state === 'done' ? 'The coach has answered.' : progress[latest.state])}
      </p>
      <div
        ref={scroller}
        role="region"
        aria-label="Coach’s answers"
        tabIndex={0}
        className="max-h-96 overflow-y-auto lg:h-0 lg:max-h-none lg:min-h-48 lg:grow"
      >
        {count === 0 && (
          <p className="p-4 text-muted">
            Ask about the position on the board. The coach checks it with the chess engine first, but it can still
            make mistakes.
          </p>
        )}
        {exchanges.map(({ ask, answer, state, note }, index) => (
          <article key={index} className="px-4 pt-4 pb-5 not-first:border-t not-first:border-line">
            <h3 className="font-semibold wrap-break-word">
              {ask.kind === 'QUESTION' ? ask.text : titles[ask.kind]}
            </h3>
            {answer
              .split(/\n{2,}/)
              .filter((paragraph) => paragraph.trim() !== '')
              .map((paragraph, position) => (
                <p key={position} className="mt-2 leading-relaxed wrap-break-word">
                  {paragraph}
                </p>
              ))}
            {progress[state] && <p className="mt-2 text-muted">{progress[state]}</p>}
            {note && (
              <p role={state === 'failed' ? 'alert' : undefined} className={`mt-2 text-sm ${state === 'failed' ? 'text-bad' : 'text-muted'}`}>
                {note}
              </p>
            )}
          </article>
        ))}
      </div>
    </>
  )
}
