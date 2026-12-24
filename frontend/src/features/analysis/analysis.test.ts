// @vitest-environment node
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { chessAt, emptyLine, formatEngineLine, playMove, type GameLine } from '../game/game'
import { reviewedPosition, useAnalysisStore, verdictsFor } from './analysisStore'
import { classifyMove } from './classify'
import { Engine, parseInfo, type AnalysisRequest, type EngineWorker } from './engine'
import { formatScore, judgeMove, winPercent, type Score } from './score'

const analyse = vi.hoisted(() => vi.fn())
vi.mock('./stockfish', () => ({ getEngine: () => ({ analyse }) }))

const cp = (value: number): Score => ({ kind: 'cp', value })
const lineOf = (...sans: string[]) =>
  sans.reduce<GameLine>((line, san) => playMove(line, san)!, emptyLine)

describe('scores', () => {
  test('are flipped to White’s side when Black is to move', () => {
    const message = 'info depth 12 seldepth 18 multipv 2 score cp 35 nodes 900 nps 100 time 9 pv g8f6 d2d3'
    expect(parseInfo(message, 'w')).toEqual({
      rank: 2,
      line: { score: cp(35), depth: 12, moves: ['g8f6', 'd2d3'] },
    })
    expect(parseInfo(message, 'b')?.line.score).toEqual(cp(-35))
    // Black to move and being mated: White wins.
    expect(parseInfo('info depth 9 multipv 1 score mate -2 nodes 5 pv e8f8 a1a8', 'b')?.line.score).toEqual({
      kind: 'mate',
      winner: 'w',
      moves: 2,
    })
  })

  test('ignore bounds and messages without a line', () => {
    expect(parseInfo('info depth 9 multipv 1 score cp 20 lowerbound nodes 5 pv e2e4', 'w')).toBeNull()
    expect(parseInfo('info depth 0 score mate 0', 'w')).toBeNull()
    expect(parseInfo('info string NNUE evaluation enabled', 'w')).toBeNull()
  })

  test('are formatted for people', () => {
    expect([cp(124), cp(-50), cp(-3)].map(formatScore)).toEqual(['+1.2', '−0.5', '0.0'])
    expect(formatScore({ kind: 'mate', winner: 'b', moves: 3 })).toBe('−M3')
    expect(winPercent(cp(0))).toBe(50)
  })
})

describe('verdicts', () => {
  test('grow with the winning chance lost, for either side', () => {
    expect(judgeMove(cp(0), cp(-10), 'w', false)).toBe('excellent')
    expect(judgeMove(cp(0), cp(-40), 'w', false)).toBe('good')
    expect(judgeMove(cp(0), cp(-70), 'w', false)).toBe('inaccuracy')
    expect(judgeMove(cp(0), cp(-130), 'w', false)).toBe('mistake')
    expect(judgeMove(cp(0), cp(-300), 'w', false)).toBe('blunder')
    expect(judgeMove(cp(0), cp(300), 'b', false)).toBe('blunder')
    expect(judgeMove(cp(0), cp(300), 'w', false)).toBe('excellent')
  })

  test('forgive small slips when already winning, and never blame the best move', () => {
    expect(judgeMove(cp(1500), cp(1000), 'w', false)).toBe('excellent')
    expect(judgeMove(cp(0), cp(-300), 'w', true)).toBe('best')
  })
})

test('engine lines are numbered from either side', () => {
  expect(formatEngineLine(emptyLine, ['e2e4', 'e7e5', 'g1f3'])).toBe('1. e4 e5 2. Nf3')
  expect(formatEngineLine(lineOf('e4'), ['e7e5', 'g1f3'])).toBe('1... e5 2. Nf3')
})

describe('engine', () => {
  function start() {
    const sent: string[] = []
    const worker: EngineWorker = {
      postMessage: (message: string) => sent.push(message),
      terminate: vi.fn(),
      onmessage: null,
      onerror: null,
    }
    const engine = new Engine(worker, 50)
    const say = (data: string) => worker.onmessage?.call({} as Worker, { data } as MessageEvent)
    return { sent, worker, engine, say }
  }
  const request = (extra: Partial<AnalysisRequest> = {}): AnalysisRequest => ({
    moves: [],
    turn: 'w',
    lineCount: 1,
    limit: 'depth 5',
    signal: new AbortController().signal,
    ...extra,
  })
  const settle = () => new Promise((resolve) => setTimeout(resolve))

  test('a cancelled search stops fully before the next one starts', async () => {
    const { sent, engine, say } = start()
    say('uciok')
    const first = new AbortController()
    const onUpdate = vi.fn()
    const cancelled = engine.analyse(request({ signal: first.signal, onUpdate }))
    const next = engine.analyse(request({ moves: ['e2e4'], turn: 'b', fresh: true }))
    await settle()
    first.abort()
    expect(sent.at(-1)).toBe('stop')

    say('info depth 3 multipv 1 score cp 10 nodes 5 pv d2d4')
    say('bestmove d2d4')
    await expect(cancelled).rejects.toThrow()
    expect(onUpdate).not.toHaveBeenCalled()

    await settle()
    expect(sent.slice(-4)).toEqual([
      'ucinewgame',
      'setoption name MultiPV value 1',
      'position startpos moves e2e4',
      'go depth 5',
    ])
    say('info depth 5 multipv 1 score cp -20 nodes 5 pv e7e5')
    say('bestmove e7e5')
    await expect(next).resolves.toEqual([{ score: cp(20), depth: 5, moves: ['e7e5'] }])
  })

  test('drops a leftover line that repeats the new best move', async () => {
    const { engine, say } = start()
    say('uciok')
    const search = engine.analyse(request({ lineCount: 2 }))
    await settle()
    say('info depth 4 multipv 1 score cp 20 nodes 5 pv d2d4')
    say('info depth 4 multipv 2 score cp 15 nodes 5 pv e2e4 e7e5')
    // The search ends before depth 5 has a second line.
    say('info depth 5 multipv 1 score cp 30 nodes 9 pv e2e4 c7c5')
    say('bestmove e2e4')
    await expect(search).resolves.toEqual([{ score: cp(30), depth: 5, moves: ['e2e4', 'c7c5'] }])
  })

  test('reports a crash, and an engine that never starts', async () => {
    const crashed = start()
    crashed.say('uciok')
    const running = crashed.engine.analyse(request())
    await settle()
    crashed.worker.onerror?.call({} as Worker, {} as ErrorEvent)
    await expect(running).rejects.toThrow('stopped working')
    await expect(crashed.engine.analyse(request())).rejects.toThrow('stopped working')

    await expect(start().engine.analyse(request())).rejects.toThrow('did not start')
  })
})

describe('game review', () => {
  beforeEach(() => {
    useAnalysisStore.setState(useAnalysisStore.getInitialState(), true)
    analyse.mockReset()
  })
  const reply = (value: number, best: string) => [{ score: cp(value), depth: 10, moves: [best] }]

  test('labels moves, handles mate, and follows the line into new moves', async () => {
    const line = lineOf('f3', 'e5', 'g4', 'Qh4#')
    analyse
      .mockResolvedValueOnce(reply(30, 'e2e4'))
      .mockResolvedValueOnce(reply(-60, 'e7e5'))
      .mockResolvedValueOnce(reply(-60, 'e2e4'))
      .mockResolvedValueOnce([{ score: { kind: 'mate', winner: 'b', moves: 1 }, depth: 9, moves: ['d8h4'] }])
    await useAnalysisStore.getState().startReview(line.moves)

    const { review, reviewing } = useAnalysisStore.getState()
    expect(reviewing).toBe(false)
    expect(analyse).toHaveBeenCalledTimes(4)
    // Starts from a clean engine, so repeating a review gives the same labels.
    expect(analyse.mock.calls.map(([request]) => request.fresh)).toEqual([true, false, false, false])
    expect(verdictsFor(review, line)).toEqual(['inaccuracy', 'best', 'blunder', 'best'])
    expect(reviewedPosition(review, line)?.score).toEqual({ kind: 'mate', winner: 'b', moves: 0 })

    const changed = playMove({ ...line, ply: 2 }, 'd4')!
    expect(verdictsFor(review, changed)).toEqual(['inaccuracy', 'best', undefined])
    expect(reviewedPosition(review, changed)).toBeUndefined()
  })

  test('cancelling clears the review; a failure is reported', async () => {
    analyse.mockImplementation(
      ({ signal }: AnalysisRequest) =>
        new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))),
    )
    const run = useAnalysisStore.getState().startReview(lineOf('e4').moves)
    useAnalysisStore.getState().cancelReview()
    await run
    expect(useAnalysisStore.getState()).toMatchObject({ review: null, reviewing: false, failed: false })

    analyse.mockRejectedValue(new Error('broken'))
    await useAnalysisStore.getState().startReview(lineOf('e4').moves)
    expect(useAnalysisStore.getState()).toMatchObject({ review: null, reviewing: false, failed: true })
  })
})

describe('categories', () => {
  const mateBy = (winner: 'w' | 'b'): Score => ({ kind: 'mate', winner, moves: 1 })
  const judge = (sans: string, uci: string, before: Score, second: Score | undefined, after = before, earlier?: Score, best = uci) =>
    classifyMove(chessAt(lineOf(...sans.split(' '))), uci, {
      before: { score: before, best: [best], second },
      after: { score: after },
      earlier: earlier && { score: earlier },
    })
  const legal = 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6'

  test('brilliant is a sound sacrifice that the game was not already won without', () => {
    expect(judge(legal, 'f3e5', cp(250), cp(60))).toBe('brilliant')
    expect(judge(legal, 'f3e5', cp(1500), cp(1200))).toBe('best')
    // The same offer with a bad result.
    expect(judge(legal, 'f3e5', cp(60), cp(50), cp(-500), cp(60), 'h2h3')).toBe('blunder')
  })

  test('great is the only good move, unless it was obvious', () => {
    expect(judge('e4 e5 Qh5 Nc6 Bc4', 'g7g6', cp(0), mateBy('w'))).toBe('great')
    expect(judge('e4 e5 Qh5 Nc6 Bc4', 'g7g6', cp(0), cp(20))).toBe('best')
    // Taking back.
    expect(judge('e4 e5 Nf3 Nc6 Nxe5', 'c6e5', cp(-350), cp(100))).toBe('best')
  })

  test('miss gives back what the opponent’s mistake offered', () => {
    const missed = (after: number) => judge('e4 e5 Nf3 Qh4', 'b1c3', cp(910), cp(100), cp(after), cp(30), 'f3h4')
    expect(missed(40)).toBe('miss')
    // Still winning, or worse than before the opponent's mistake.
    expect(missed(300)).toBe('blunder')
    expect(missed(-300)).toBe('blunder')
  })

  test('book moves count in any order, and a single legal move is forced', () => {
    expect(judge('Nf3 Nc6 e4', 'e7e5', cp(30), cp(20))).toBe('book')
    expect(judge(`${legal} Nxe5 Bxd1 Bxf7+`, 'e8e7', mateBy('w'), undefined)).toBe('forced')
  })
})

test('the best move is judged at once, other moves when the engine has seen the result', () => {
  const line = lineOf('a3', 'h6')
  const known = { a2a3: { score: cp(0), best: ['h7h6'], second: cp(5), depth: 16 } }
  expect(verdictsFor(null, line, known)).toEqual([undefined, 'best'])
  expect(verdictsFor(null, lineOf('a3', 'f6'), known)).toEqual([undefined, undefined])
})
