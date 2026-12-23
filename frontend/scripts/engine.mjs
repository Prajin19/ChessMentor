import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'

/** Runs Stockfish as a separate program. The checks in this folder share it. */
export function startEngine(nodes) {
  const engine = spawn(process.execPath, ['node_modules/stockfish/bin/stockfish-19-lite-single.js'], {
    cwd: new URL('..', import.meta.url),
    stdio: ['pipe', 'pipe', 'inherit'],
  })
  const output = createInterface({ input: engine.stdout })[Symbol.asyncIterator]()

  /**
   * Moves with their scores for the side to move, in hundredths of a pawn, best first.
   * Fewer lines, only one move to look at, or more effort make the engine search deeper.
   */
  async function rank(fen, { lines = 250, only = '', effort = 1 } = {}) {
    engine.stdin.write(`ucinewgame\nsetoption name MultiPV value ${lines}\nposition fen ${fen}\ngo nodes ${nodes * effort}${only && ` searchmoves ${only}`}\n`)
    const scores = new Map()
    for (;;) {
      const { value: line, done } = await output.next()
      if (done) throw new Error('Stockfish stopped.')
      if (line.startsWith('bestmove')) break
      const info = /^info depth \d+ .*score (cp|mate) (-?\d+) .*?\bpv (\S+)/.exec(line)
      if (!info) continue
      const value = Number(info[2])
      scores.set(info[3], info[1] === 'cp' ? value : Math.sign(value) * (100_000 - Math.abs(value)))
    }
    return [...scores].sort(([, a], [, b]) => b - a)
  }

  return { rank, stop: () => engine.kill() }
}

export const show = (score) =>
  Math.abs(score) > 90_000 ? `mate in ${100_000 - Math.abs(score)}` : (score / 100).toFixed(1)
