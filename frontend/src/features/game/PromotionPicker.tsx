import type { Color } from 'chess.js'
import { defaultPieces } from 'react-chessboard'

const choices = [
  { type: 'q', name: 'Queen' },
  { type: 'r', name: 'Rook' },
  { type: 'b', name: 'Bishop' },
  { type: 'n', name: 'Knight' },
] as const

interface PromotionPickerProps {
  color: Color
  onPick: (piece: string) => void
  onCancel: () => void
}

export function PromotionPicker({ color, onPick, onCancel }: PromotionPickerProps) {
  return (
    <div
      role="dialog"
      aria-labelledby="promotion-title"
      className="absolute inset-0 z-10 grid place-items-center rounded-md bg-canvas/70 p-4"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel()
      }}
    >
      <div className="w-full max-w-sm rounded-lg border border-line bg-surface p-4 text-center">
        <h2 id="promotion-title" className="font-serif text-xl">
          Promote the pawn
        </h2>
        <div className="mt-3 grid grid-cols-4 gap-2">
          {choices.map(({ type, name }) => {
            const Piece = defaultPieces[`${color}${type.toUpperCase()}`]
            return (
              <button
                key={type}
                type="button"
                aria-label={name}
                autoFocus={type === 'q'}
                onClick={() => onPick(type)}
                className="aspect-square rounded-md bg-square-dark p-1 transition-colors duration-150 hover:bg-square-light"
              >
                {Piece && <Piece />}
              </button>
            )
          })}
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="mt-2 h-11 rounded-md px-4 text-muted transition-colors duration-150 hover:text-ivory"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
