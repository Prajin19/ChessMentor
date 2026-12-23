// Asks Stockfish whether any move in openings.json is a mistake:
//   node scripts/check-openings.mjs
// Openings are choices, so a move only has to be close to the best one, for both sides.
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { show, startEngine } from './engine.mjs'

/** Enough for a first look. Whatever looks bad then gets ten times as much. */
const NODES = 80_000
/** In hundredths of a pawn. */
const CLEARLY_WORSE = 70

const file = new URL('../../backend/src/main/resources/openings/openings.json', import.meta.url)

// Lines share their first moves, so each position is checked once.
const positions = new Map()
for (const line of JSON.parse(readFileSync(file, 'utf8'))) {
  const chess = new Chess()
  for (const san of line.moves.split(' ')) {
    const fen = chess.fen()
    const move = chess.move(san).lan
    const number = `${Math.ceil(chess.history().length / 2)}${chess.turn() === 'w' ? '...' : '.'}`
    positions.set(`${fen} ${move}`, { fen, move, name: `${line.slug} ${number}${san}` })
  }
}

const all = [...positions.values()]
let problems = 0
async function work() {
  const engine = startEngine(NODES)
  for (let position = all.shift(); position; position = all.shift()) {
    for (const effort of [1, 10]) {
      const [[best, bestScore]] = await engine.rank(position.fen, { lines: 1, effort })
      if (best === position.move) break
      const [[, score]] = await engine.rank(position.fen, { lines: 1, only: position.move, effort })
      if (bestScore - score <= CLEARLY_WORSE) break
      if (effort === 1) continue
      problems++
      console.log(`${position.name}: ${show(score)}, but ${best} is ${show(bestScore)}`)
    }
  }
  engine.stop()
}
await Promise.all([work(), work()])
console.log(`Checked ${positions.size} moves, ${problems} to look at.`)
process.exitCode = problems ? 1 : 0
