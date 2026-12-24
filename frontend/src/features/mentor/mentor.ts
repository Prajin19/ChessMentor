import type { Color } from 'chess.js'
import type { EngineLine } from '../analysis/engine'
import { winPercent } from '../analysis/score'

export const LOWEST = 400
export const HIGHEST = 2400

export const clampRating = (rating: number) => Math.round(Math.max(LOWEST, Math.min(HIGHEST, rating)))

/** Reads a value off a table of [rating, value] pairs, in a straight line between them. */
function read(table: [number, number][], rating: number): number {
  const next = table.findIndex(([at]) => at >= rating)
  if (next <= 0) return (next === 0 ? table[0]! : table.at(-1)!)[1]
  const [from, low] = table[next - 1]!
  const [to, high] = table[next]!
  return low + ((rating - from) / (to - from)) * (high - low)
}

/** How many half moves ahead it looks. Weaker players miss what comes later. */
const depths: [number, number][] = [[400, 1], [800, 4], [1200, 6], [1600, 7], [2000, 9], [2400, 11]]

/** How much winning chance, in percent, it easily gives away by picking a lesser move. */
const slack: [number, number][] = [[400, 14], [800, 9.5], [1200, 7], [1600, 5.8], [2000, 4.4], [2400, 3]]

/** The search that suits a rating. Seeing every move matters most when it plays badly on purpose. */
export function searchFor(level: number, legalMoves: number): { lineCount: number; limit: string } {
  const lineCount = Math.min(legalMoves, level < 700 ? 40 : level < 2000 ? 20 : 12)
  return { lineCount, limit: `depth ${Math.round(read(depths, level))} movetime 1200` }
}

/**
 * Plays up to 400 points better while it is losing, and up to 200 worse once it is clearly winning,
 * so the game stays close. Easing off as much as it tightens up would make it lose too often.
 */
export function strengthNow(level: number, winChance: number): number {
  const change = winChance < 50 ? Math.min(400, (50 - winChance) * 10) : -Math.min(200, Math.max(0, winChance - 60) * 5)
  return clampRating(level + change)
}

/**
 * Picks a move as a player of this rating might: usually a decent one, now and then a poor one,
 * and hardly ever one that throws everything away.
 */
export function chooseMove(lines: EngineLine[], turn: Color, level: number, random = Math.random, balanced = true): string {
  const chance = ({ score }: EngineLine) => (turn === 'w' ? winPercent(score) : 100 - winPercent(score))
  const best = Math.max(...lines.map(chance))
  const spread = read(slack, balanced ? strengthNow(level, best) : clampRating(level))
  const options = lines
    .map((line) => ({ move: line.moves[0]!, loss: best - chance(line) }))
    .filter(({ loss }) => loss <= spread * 5)
    .map(({ move, loss }) => ({ move, weight: Math.exp(-loss / spread) }))
  let point = random() * options.reduce((sum, { weight }) => sum + weight, 0)
  for (const { move, weight } of options) {
    point -= weight
    if (point <= 0) return move
  }
  return options[0]!.move
}

/** The first games move the rating quickly, until the mentor knows the player. */
const swing = (played: number) => (played < 3 ? 80 : played < 8 ? 50 : 25)

/** The player's new rating. Both sides start a game level, so a draw changes nothing. */
export const ratingAfter = (rating: number, played: number, result: 'won' | 'lost' | 'drew') =>
  clampRating(rating + (result === 'won' ? 1 : result === 'lost' ? -1 : 0) * swing(played))
