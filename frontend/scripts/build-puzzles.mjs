/*
 * Picks the puzzles ChessMentor ships with from the Lichess puzzle database (CC0):
 * https://database.lichess.org/#puzzles
 *
 *   node scripts/build-puzzles.mjs lichess_db_puzzle.csv.zst
 *
 * The start of the file is enough: its order is random, and a cut-off end is ignored.
 * Writes backend/src/main/resources/puzzles/puzzles.csv.gz.
 */
import { Chess } from 'chess.js'
import { createReadStream, writeFileSync } from 'node:fs'
import { createZstdDecompress, gzipSync } from 'node:zlib'

const PER_BAND = 1000
const BAND = 100
const LOWEST = 600
const HIGHEST = 2600
const output = new URL('../../backend/src/main/resources/puzzles/puzzles.csv.gz', import.meta.url)

const [, , input] = process.argv
if (!input) throw new Error('Usage: node scripts/build-puzzles.mjs lichess_db_puzzle.csv.zst')

const toMove = (uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })

/** Every checkmate wins the puzzle, so all mating moves in the last position are accepted. */
function otherMates(fen, moves) {
  const chess = new Chess(fen)
  for (const uci of moves.slice(0, -1)) chess.move(toMove(uci))
  const before = chess.fen()
  const solution = chess.move(toMove(moves.at(-1)))
  if (!chess.isCheckmate()) return []
  const last = new Chess(before)
  return last
    .moves()
    .filter((san) => san.endsWith('#') && san !== solution.san)
    .map((san) => new Chess(before).move(san).lan)
}

/** Yields complete lines, and simply stops where a partly downloaded file ends. */
async function* readLines(path) {
  let rest = ''
  try {
    for await (const chunk of createReadStream(path).pipe(createZstdDecompress()).setEncoding('utf8')) {
      const lines = (rest + chunk).split('\n')
      rest = lines.pop()
      yield* lines
    }
  } catch (error) {
    if (error.code !== 'Z_BUF_ERROR') throw error
    console.log('The file is incomplete. Using the part that is there.')
  }
}

const bands = new Map()
let read = 0
let columns

const all = []
for await (const line of readLines(input)) {
  if (!columns) {
    columns = line.split(',')
    continue
  }
  const values = line.split(',')
  if (values.length !== columns.length) continue
  const row = Object.fromEntries(columns.map((name, index) => [name, values[index]]))
  read++
  const rating = Number(row.Rating)
  const moves = row.Moves.split(' ')
  const good =
    Number(row.Popularity) >= 85 && Number(row.NbPlays) >= 300 && Number(row.RatingDeviation) <= 90 && moves.length <= 12
  if (!good || rating < LOWEST || rating >= HIGHEST) continue
  const band = Math.floor(rating / BAND)
  const chosen = bands.get(band) ?? []
  if (chosen.length >= PER_BAND) continue
  chosen.push(row)
  bands.set(band, chosen)
  try {
    all.push([row.PuzzleId, row.FEN, row.Moves, otherMates(row.FEN, moves).join(' '), rating, row.Themes])
  } catch (error) {
    console.warn(`Left out ${row.PuzzleId}: ${error.message}`)
  }
}

all.sort((a, b) => (a[0] < b[0] ? -1 : 1))
const text = ['id,fen,moves,other_mates,rating,themes', ...all.map((row) => row.join(','))].join('\n') + '\n'
const packed = gzipSync(text, { level: 9 })
writeFileSync(output, packed)
console.log(`Read ${read} puzzles, kept ${all.length}, ${packed.length} bytes`)
console.log([...bands].sort(([a], [b]) => a - b).map(([band, { length }]) => `${band * BAND}: ${length}`).join(', '))
