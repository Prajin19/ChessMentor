// Plays through every lesson with Stockfish and reports moves that teach something wrong:
//   node scripts/check-lessons.mjs
// In a "find" step the expected move must be clearly the best one, or every equally good move
// must be accepted. A "follow" step names its move, so it only has to be a sensible one.
import { readdirSync, readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { show, startEngine } from './engine.mjs'

/** A fixed amount of work per move, so results repeat and the whole check takes under a minute. */
const NODES = 300_000
/** In hundredths of a pawn. */
const CLEARLY_WORSE = 120

const folder = new URL('../../backend/src/main/resources/lessons/', import.meta.url)
const engine = startEngine(NODES)

const isMate = (chess, move) => new Chess(chess.move(move) && chess.fen()).isCheckmate()

let problems = 0
let checked = 0
for (const file of readdirSync(folder)) {
  for (const lesson of JSON.parse(readFileSync(new URL(file, folder), 'utf8')).lessons) {
    for (const step of lesson.steps.filter(({ moves }) => moves)) {
      const chess = new Chess(step.fen)
      for (const [ply, move] of step.moves.entries()) {
        const last = ply === step.moves.length - 1
        const ranked = await engine.rank(chess.fen())
        const best = ranked[0][1]
        const report = (text) => {
          problems++
          console.log(`${lesson.slug} / ${step.title}, move ${ply + 1} (${move}): ${text}`)
        }
        const score = new Map(ranked).get(move)
        checked++
        if (best - score > CLEARLY_WORSE) report(`${show(score)}, but ${ranked[0][0]} is ${show(best)}`)
        if (step.type === 'find' && ply % 2 === 0) {
          const mates = isMate(new Chess(chess.fen()), move)
          for (const [other, value] of ranked) {
            if (other === move || (last && step.accept?.includes(other))) continue
            // The page accepts any checkmate, and a slower one is no answer to "checkmate in one".
            if (last && mates) continue
            if (score - value < CLEARLY_WORSE) report(`${other} is about as good: ${show(value)} and ${show(score)}`)
          }
        }
        chess.move(move)
      }
    }
  }
}
engine.stop()
console.log(`Checked ${checked} moves, ${problems} to look at.`)
process.exitCode = problems ? 1 : 0
