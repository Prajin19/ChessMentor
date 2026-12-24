// Compares what the coach recognises with the labels Lichess gave the same positions:
//   node scripts/check-coach.mjs
// It looks at every 12th puzzle. Another number checks more, and any second word prints examples.
// Every puzzle starts with a real mistake and its punishment, so it is a ready-made exam.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Chess } from 'chess.js'
import { findTactic } from '../src/features/coach/tactics.ts'

const file = new URL('../../backend/src/main/resources/puzzles/puzzles.csv.gz', import.meta.url)
const EVERY = Number(process.argv[2] ?? 12)
const rows = gunzipSync(readFileSync(file)).toString().trim().split('\n').slice(1).filter((_, index) => index % EVERY === 0)

const tally = {}
const samples = {}
let mates = 0
let matesFound = 0
for (const row of rows) {
  const [id, fen, moves, , , themes] = row.split(',')
  const [mistake, ...answer] = moves.split(' ')
  const labels = themes.split(' ')
  const chess = new Chess(fen)
  const { captured } = chess.move({ from: mistake.slice(0, 2), to: mistake.slice(2, 4), promotion: mistake[4] })
  const tactic = findTactic(chess.fen(), answer, { taken: captured ? [captured] : [] })
  const kind = tactic?.kind ?? 'none'
  if (labels.includes('mate')) {
    mates++
    if (kind === 'mate' || kind === 'backRankMate') matesFound++
  }
  const entry = (tally[kind] ??= { count: 0, labels: {} })
  entry.count++
  for (const label of labels) entry.labels[label] = (entry.labels[label] ?? 0) + 1
  if (!labels.includes(kind)) (samples[kind] ??= []).push(`${id} ${labels.join(' ')}`)
}

console.log(`${rows.length} positions. Checkmates recognised: ${matesFound} of ${mates}.`)
for (const [kind, { count, labels }] of Object.entries(tally).sort(([, a], [, b]) => b.count - a.count)) {
  const agree = labels[kind] === undefined ? '' : `, Lichess agrees on ${Math.round((100 * labels[kind]) / count)}%`
  console.log(`${kind}: ${count}${agree}`)
  if (process.argv[3]) for (const text of samples[kind]?.slice(0, 5) ?? []) console.log(`    ${text}`)
}
