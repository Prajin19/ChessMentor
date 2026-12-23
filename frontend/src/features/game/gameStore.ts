import { create } from 'zustand'
import { emptyLine, playMove, type GameLine, type MoveInput, type PlayedMove } from './game'

/** A line that knows which game it belongs to, so saving updates the right copy. */
export interface BoardLine extends GameLine {
  game: number
}

interface SavedCopy {
  id: string
  userId: string
  /** The moves as last saved. Compared with the board to spot unsaved changes. */
  moves: PlayedMove[]
}

let lastGame = 0

interface GameStore {
  line: BoardLine
  /** Earlier lines, so undo can also restore moves that were replaced or cleared. */
  past: BoardLine[]
  /** Saved copies on the server, by game. */
  saved: Record<number, SavedCopy>
  orientation: 'white' | 'black'
  play: (move: MoveInput) => boolean
  undo: () => void
  goTo: (ply: number) => void
  newGame: () => void
  load: (line: GameLine) => void
  flip: () => void
  markSaved: (game: number, copy: SavedCopy) => void
  forgetSaved: (id: string) => void
}

export const useGameStore = create<GameStore>()((set, get) => ({
  line: { ...emptyLine, game: 0 },
  past: [],
  saved: {},
  orientation: 'white',

  play: (move) => {
    const { line, past } = get()
    const next = playMove(line, move)
    if (!next) return false
    // Repeating the move that is already next only steps forward.
    const changed = next.moves !== line.moves
    // Changing an imported or finished game starts a new one, so saving keeps the original.
    const game = changed && line.info ? ++lastGame : line.game
    set({ line: { ...next, game }, past: changed ? [...past, line] : past })
    return true
  },

  undo: () =>
    set(({ line, past }) => {
      const previous = past.at(-1)
      return previous ? { line: previous, past: past.slice(0, -1) } : { line }
    }),

  goTo: (ply) =>
    set(({ line }) => ({ line: { ...line, ply: Math.max(0, Math.min(ply, line.moves.length)) } })),

  newGame: () =>
    set(({ line, past }) =>
      line.moves.length > 0 
        ? { line: { ...emptyLine, game: ++lastGame }, past: [...past, line] }
        : { line },
    ),

  load: (next) =>
    set(({ line, past }) => ({
      line: { ...next, game: ++lastGame },
      past: line.moves.length > 0 ? [...past, line] : past,
    })),

  flip: () => set(({ orientation }) => ({ orientation: orientation === 'white' ? 'black' : 'white' })),

  markSaved: (game, copy) => set(({ saved }) => ({ saved: { ...saved, [game]: copy } })),

  forgetSaved: (id) =>
    set(({ saved }) => ({
      saved: Object.fromEntries(Object.entries(saved).filter(([, copy]) => copy.id !== id)),
    })),
}))
