import type { Color } from 'chess.js'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { chessAt, playMove, type MoveInput, type PlayedMove } from '../game/game'
import { clampRating, ratingAfter } from './mentor'

export type Result = 'won' | 'lost' | 'drew'

export interface MentorGame {
  moves: PlayedMove[]
  /** The player's side. */
  side: Color
  /** The rating it started at, for both. */
  level: number
  /** Taking moves back is fine, but the game then says little about the player's strength. */
  tookBack: boolean
  /** Set when the game is over, from the player's point of view. */
  result?: Result
  resigned?: boolean
}

interface MentorStore {
  /** The mentor's estimate of the player, or null before the first game. */
  rating: number | null
  /** Games that counted. The first few move the rating faster. */
  played: number
  game: MentorGame | null
  start: (rating: number, side: Color) => void
  /** Plays for whoever's turn it is. */
  move: (input: MoveInput) => boolean
  takeBack: () => void
  resign: () => void
  leave: () => void
}

function finish(state: MentorStore, game: MentorGame, result: Result): Partial<MentorStore> {
  const over = { ...game, result }
  if (game.tookBack) return { game: over }
  return { game: over, rating: ratingAfter(game.level, state.played, result), played: state.played + 1 }
}

export const useMentorStore = create<MentorStore>()(
  persist(
    (set, get) => ({
      rating: null,
      played: 0,
      game: null,

      start: (rating, side) => {
        const level = clampRating(rating)
        // A level the player sets by hand is a new guess, which the next games should correct quickly.
        const played = level === get().rating ? get().played : 0
        set({ rating: level, played, game: { moves: [], side, level, tookBack: false } })
      },

      move: (input) => {
        const { game } = get()
        if (!game || game.result) return false
        const next = playMove({ moves: game.moves, ply: game.moves.length }, input)
        if (!next) return false
        const chess = chessAt(next)
        const after = { ...game, moves: next.moves }
        if (!chess.isGameOver()) set({ game: after })
        else set(finish(get(), after, !chess.isCheckmate() ? 'drew' : chess.turn() === game.side ? 'lost' : 'won'))
        return true
      },

      takeBack: () =>
        set(({ game }) => {
          if (!game || game.result) return {}
          // Back to the player's own turn, whether or not the mentor has answered.
          const ownTurn = (game.moves.length % 2 === 0) === (game.side === 'w')
          const count = game.moves.length - (ownTurn ? 2 : 1)
          return count < 0 ? {} : { game: { ...game, moves: game.moves.slice(0, count), tookBack: true } }
        }),

      resign: () =>
        set((state) => (state.game && !state.game.result ? finish(state, { ...state.game, resigned: true }, 'lost') : {})),

      leave: () => set({ game: null }),
    }),
    { name: 'chessmentor.mentor', partialize: ({ rating, played, game }) => ({ rating, played, game }) },
  ),
)
