import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Button, buttonClass } from '../../ui/Button'
import { knownPosition, useAnalysisStore, verdictsFor } from '../analysis/analysisStore'
import { EnginePanel } from '../analysis/EnginePanel'
import { EvaluationBar } from '../analysis/EvaluationBar'
import { useBestMove } from '../analysis/useBestMove'
import { useLiveAnalysis } from '../analysis/useLiveAnalysis'
import { isError, verdictText, type Verdict } from '../analysis/score'
import { BestMovePanel } from '../coach/BestMovePanel'
import { CoachPanel } from '../coach/CoachPanel'
import { GameTitleBar } from '../library/GameTitleBar'
import { Board } from './Board'
import { chessAt, describePosition, formatEngineLine, type GameLine } from './game'
import { useGameStore } from './gameStore'
import { ImportDialog } from './ImportDialog'
import { MoveInput } from './MoveInput'
import { MoveList } from './MoveList'
import { useGameShortcuts } from './useGameShortcuts'
import { PageTitle } from '../../ui/PageTitle'

const steps = [
  { label: 'First move', path: 'M6 5v14M18 5l-8 7 8 7z' },
  { label: 'Previous move', path: 'M16 5l-8 7 8 7z' },
  { label: 'Next move', path: 'M8 5l8 7-8 7z' },
  { label: 'Last move', path: 'M18 5v14M6 5l8 7-8 7z' },
]

/** "2... Qh4 is a mistake. 2... Nf6 was best." */
function explainMove(line: GameLine, verdict: Verdict, bestMove?: string): string {
  const move = line.moves[line.ply - 1]
  if (!move) return ''
  const before = { ...line, ply: line.ply - 1 }
  const played = formatEngineLine(before, [move.from + move.to + (move.promotion ?? '')])
  const text = `${played} ${verdictText[verdict]}.`
  if (!isError(verdict) || !bestMove) return text
  return `${text} ${formatEngineLine(before, [bestMove])} was best.`
}

export function GamePage() {
  const { line, past, orientation, play, undo, goTo, newGame, load, flip } = useGameStore()
  const review = useAnalysisStore((state) => state.review)
  const known = useAnalysisStore((state) => state.known)
  const showBest = useAnalysisStore((state) => state.showBest)
  const [importing, setImporting] = useState(false)
  const [view, setView] = useState<'moves' | 'coach'>('moves')
  useGameShortcuts()
  // The coach lets the player look for the better move first.
  const pointsOut = showBest && view !== 'coach'
  useLiveAnalysis(line, pointsOut)
  const best = useBestMove(line)
  const nextMove = pointsOut ? best : undefined

  const chess = useMemo(() => chessAt(line), [line])
  const status = describePosition(chess)
  const verdicts = useMemo(() => verdictsFor(review, line, known), [review, line, known])
  const verdict = verdicts[line.ply - 1]
  const bestMove = view === 'coach' ? undefined : knownPosition(review, known, { ...line, ply: line.ply - 1 })?.best?.[0]
  // Check and results matter more than the verdict on the move that led there.
  const detail = verdict && !chess.isGameOver() ? explainMove(line, verdict, bestMove) : status.detail
  const previous = past.at(-1)
  const replacedMoves =
    previous !== undefined &&
    previous.ply > 0 &&
    previous.moves.length > previous.ply &&
    line.moves.length === previous.ply + 1
  const atStart = line.ply === 0
  const atEnd = line.ply === line.moves.length
  const targets = [0, line.ply - 1, line.ply + 1, line.moves.length]

  return (
    <div className="game-layout">
      <PageTitle>Board</PageTitle>
      <section aria-label="Chessboard" className="flex gap-2 self-start">
        <EvaluationBar line={line} orientation={orientation} />
        <div className="min-w-0 flex-1">
          <Board
            chess={chess}
            lastMove={line.moves[line.ply - 1]}
            orientation={orientation}
            onMove={play}
            verdict={verdict}
            preview={nextMove ? { from: nextMove.slice(0, 2), to: nextMove.slice(2, 4) } : undefined}
          />
        </div>
      </section>

      <section aria-label="Game" className="flex min-h-0 flex-col gap-4">
        <div aria-live="polite">
          <h2 className="font-serif text-3xl lg:text-4xl">{status.title}</h2>
          <p className="mt-1 text-muted">{detail}</p>
        </div>

        <BestMovePanel line={line} hidden={view === 'coach'} />
        <EnginePanel line={line} compact={view === 'coach'} />

        <div className="flex min-h-0 flex-col rounded-lg border border-line bg-surface lg:flex-1">
          <GameTitleBar key={line.game} line={line} />
          <div className="flex flex-wrap gap-1 border-b border-line p-2">
            <div className="grid grow grid-cols-4">
              {steps.map(({ label, path }, index) => (
                <Button
                  key={label}
                  variant="quiet"
                  aria-label={label}
                  title={label}
                  disabled={index < 2 ? atStart : atEnd}
                  onClick={() => goTo(targets[index] ?? 0)}
                >
                  <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
                    <path d={path} />
                  </svg>
                </Button>
              ))}
            </div>
            <div role="group" aria-label="Show" className="grid grow grid-cols-2 gap-1">
              {(['moves', 'coach'] as const).map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={view === name}
                  onClick={() => setView(name)}
                  className="h-11 rounded-md px-3 text-muted transition-colors duration-150 hover:text-ivory aria-pressed:bg-raised aria-pressed:font-semibold aria-pressed:text-ivory"
                >
                  {name === 'moves' ? 'Moves' : 'Coach'}
                </button>
              ))}
            </div>
          </div>
          {view === 'coach' && <CoachPanel line={line} side={orientation} onGoTo={goTo} />}
          {view === 'moves' && (
            <>
              <MoveList line={line} verdicts={verdicts} onSelect={goTo} />
              {replacedMoves && (
                <p className="border-t border-line px-4 py-3 text-sm text-muted">
                  Your move replaced the later moves. Undo brings them back.
                </p>
              )}
              <div className="mt-auto">
                <MoveInput disabled={chess.isGameOver()} onMove={play} />
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap gap-2 *:grow">
          <Button onClick={undo} disabled={past.length === 0}>
            Undo
          </Button>
          <Button aria-label="Flip board" onClick={flip}>
            Flip
          </Button>
          <Button onClick={newGame} disabled={line.moves.length === 0}>
            New game
          </Button>
          <Button aria-label="Import PGN" onClick={() => setImporting(true)}>
            Import
          </Button>
          <Link to="/games/chess-com" className={`basis-full ${buttonClass('solid')}`}>
            Get my games from Chess.com
          </Link>
        </div>
      </section>

      {importing && <ImportDialog onImport={load} onClose={() => setImporting(false)} />}
    </div>
  )
}
