import type { Color } from 'chess.js'
import type { Score } from './score'

export interface EngineLine {
  score: Score
  depth: number
  /** Moves in engine notation, such as e2e4 or e7e8q. */
  moves: string[]
}

export interface AnalysisRequest {
  /** Every move from the starting position, so the engine can see repetitions. */
  moves: string[]
  turn: Color
  lineCount: number
  /** UCI search limit, for example "depth 20" or "nodes 100000". */
  limit: string
  /** Forget earlier searches first, so the same request always gives the same answer. */
  fresh?: boolean
  signal: AbortSignal
  onUpdate?: (lines: EngineLine[]) => void
}

export type EngineWorker = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror'>

export function parseInfo(message: string, turn: Color): { rank: number; line: EngineLine } | null {
  const match = /^info depth (\d+) .*?(?:multipv (\d+) )?score (cp|mate) (-?\d+) (.*?)pv (.+)$/.exec(message)
  // Bounds are half-finished guesses; the exact score follows shortly.
  if (!match || /\b(lower|upper)bound\b/.test(message)) return null
  const [, depth, rank, kind, raw, , pv = ''] = match
  const value = Number(raw)
  // The engine scores from the side to move. Flip it to White's side.
  const forWhite = turn === 'w' ? value : -value
  const score: Score =
    kind === 'cp'
      ? { kind: 'cp', value: forWhite }
      : { kind: 'mate', winner: forWhite > 0 ? 'w' : 'b', moves: Math.abs(value) }
  return { rank: Number(rank ?? 1), line: { score, depth: Number(depth), moves: pv.trim().split(/\s+/) } }
}

/**
 * A line can be left over from the previous depth when a better one takes its place.
 * It may then start with the same move as a line above it, so only the first is kept.
 */
function currentLines(lines: EngineLine[]): EngineLine[] {
  const seen = new Set<string | undefined>()
  return lines.filter(({ moves: [first] }) => !seen.has(first) && seen.add(first))
}

/**
 * Talks to Stockfish over UCI. The engine can only search one position at a time,
 * so requests wait their turn, and a cancelled search must confirm it has stopped
 * before the next begins. Otherwise late results would land on the wrong position.
 */
export class Engine {
  private queue: Promise<unknown>
  private onLine: (line: string) => void = () => {}
  private fail!: (error: Error) => void
  /** Never resolves; rejects once if the engine breaks. */
  private readonly broken: Promise<never>

  constructor(
    private readonly worker: EngineWorker,
    startTimeoutMs = 30_000,
  ) {
    this.broken = new Promise((_, reject) => {
      this.fail = (error) => {
        reject(error)
        worker.terminate()
      }
    })
    this.broken.catch(() => {})
    worker.onerror = () => this.fail(new Error('The chess engine stopped working.'))
    worker.onmessage = (event: MessageEvent) => {
      for (const line of String(event.data).split('\n')) this.onLine(line.trim())
    }

    const timer = setTimeout(() => this.fail(new Error('The chess engine did not start.')), startTimeoutMs)
    this.queue = this.command('uci', 'uciok').finally(() => clearTimeout(timer))
    this.queue.catch(() => {})
  }

  analyse(request: AnalysisRequest): Promise<EngineLine[]> {
    const result = this.queue.then(() => this.search(request))
    // A cancelled search must not block later ones. A broken engine still rejects them.
    this.queue = Promise.race([result.catch(() => {}), this.broken])
    this.queue.catch(() => {})
    return result
  }

  onBroken(callback: () => void) {
    this.broken.catch(callback)
  }

  private command(text: string, until: string): Promise<void> {
    const done = new Promise<void>((resolve) => {
      this.onLine = (line) => {
        if (line.startsWith(until)) resolve()
      }
    })
    this.worker.postMessage(text)
    return Promise.race([done, this.broken])
  }

  private async search({ moves, turn, lineCount, limit, fresh, signal, onUpdate }: AnalysisRequest) {
    signal.throwIfAborted()
    const lines: EngineLine[] = []
    const stop = () => this.worker.postMessage('stop')

    const finished = new Promise<void>((resolve) => {
      this.onLine = (message) => {
        if (message.startsWith('bestmove')) return resolve()
        const info = parseInfo(message, turn)
        if (!info || signal.aborted) return
        lines[info.rank - 1] = info.line
        onUpdate?.(currentLines(lines))
      }
    })

    signal.addEventListener('abort', stop)
    try {
      if (fresh) this.worker.postMessage('ucinewgame')
      this.worker.postMessage(`setoption name MultiPV value ${lineCount}`)
      this.worker.postMessage(`position startpos${moves.length > 0 ? ` moves ${moves.join(' ')}` : ''}`)
      this.worker.postMessage(`go ${limit}`)
      await Promise.race([finished, this.broken])
    } finally {
      signal.removeEventListener('abort', stop)
    }
    signal.throwIfAborted()
    return currentLines(lines)
  }
}
