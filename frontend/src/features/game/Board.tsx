import type { Chess } from 'chess.js'
import { useId, useState, type CSSProperties } from 'react'
import { Chessboard, defaultPieces, type PieceRenderObject } from 'react-chessboard'
import { useReducedMotion } from '../../ui/useReducedMotion'
import { legalMovesFrom, type MoveInput, type PlayedMove } from './game'
import { PromotionPicker } from './PromotionPicker'

interface BoardProps {
  chess: Chess
  lastMove?: PlayedMove
  orientation: 'white' | 'black'
  onMove: (move: MoveInput) => boolean
  /** Shows the position without letting anyone move. */
  locked?: boolean
  /** Squares to point out, for example in a hint. */
  marked?: string[]
}

const lastMoveTint = 'inset 0 0 0 100vmax rgb(208 171 104 / 0.42)'
const selectedTint = 'inset 0 0 0 100vmax rgb(208 171 104 / 0.65)'
const checkTint = 'inset 0 0 0 100vmax rgb(196 78 58 / 0.6)'
const markedRing = 'inset 0 0 0 0.3rem rgb(62 118 84)'
const moveDot = 'radial-gradient(circle, rgb(14 16 15 / 0.38) 17%, transparent 18%)'
const captureRing = 'radial-gradient(circle, transparent 60%, rgb(14 16 15 / 0.38) 61%)'

const colors: Record<string, string> = { w: 'White', b: 'Black' }
const kinds: Record<string, string> = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' }

/** The usual pieces, with names for screen readers. */
const pieces: PieceRenderObject = Object.fromEntries(
  Object.entries(defaultPieces).map(([type, Drawing]) => [
    type,
    (props?: { square?: string }) => (
      <span role="img" aria-label={`${colors[type[0]!]} ${kinds[type[1]!]} on ${props?.square}`} className="block size-full">
        <Drawing />
      </span>
    ),
  ]),
)

export function Board({ chess, lastMove, orientation, onMove, locked = false, marked = [] }: BoardProps) {
  const reducedMotion = useReducedMotion()
  const end = useId()
  const fen = chess.fen()
  const [selection, setSelection] = useState<{ square: string; fen: string } | null>(null)
  const [promotion, setPromotion] = useState<{ from: string; to: string; fen: string } | null>(null)

  // Both belong to one position, so navigating or undoing drops them.
  const selected = !locked && selection?.fen === fen ? selection.square : null
  const promoting = promotion?.fen === fen ? promotion : null
  const targets = selected ? legalMovesFrom(chess, selected) : []

  function tryMove(from: string, to: string): boolean {
    const candidates = legalMovesFrom(chess, from).filter((move) => move.to === to)
    if (candidates.length === 0) return false
    setSelection(null)
    if (candidates.some((move) => move.promotion)) {
      setPromotion({ from, to, fen })
      return false
    }
    return onMove({ from, to })
  }

  function handleSquareClick(square: string) {
    if (promoting || locked) return
    if (selected && selected !== square && tryMove(selected, square)) return
    const canSelect = square !== selected && legalMovesFrom(chess, square).length > 0
    setSelection(canSelect ? { square, fen } : null)
  }

  const squareStyles: Record<string, CSSProperties> = {}
  if (lastMove) {
    squareStyles[lastMove.from] = { boxShadow: lastMoveTint }
    squareStyles[lastMove.to] = { boxShadow: lastMoveTint }
  }
  if (chess.isCheck()) {
    for (const king of chess.findPiece({ type: 'k', color: chess.turn() })) {
      squareStyles[king] = { boxShadow: checkTint }
    }
  }
  for (const square of marked) squareStyles[square] = { ...squareStyles[square], boxShadow: markedRing }
  if (selected) squareStyles[selected] = { boxShadow: selectedTint }
  for (const move of targets) {
    squareStyles[move.to] = {
      ...squareStyles[move.to],
      backgroundImage: move.captured ? captureRing : moveDot,
    }
  }

  return (
    <div className="relative">
      {/* Every piece is a tab stop, and moves can also be typed. */}
      <a
        href={`#${end}`}
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-20 focus:rounded-md focus:bg-ivory focus:px-4 focus:py-2 focus:text-canvas"
      >
        Skip the board
      </a>
      <Chessboard
        options={{
          id: 'main',
          position: fen,
          pieces,
          boardOrientation: orientation,
          boardStyle: { borderRadius: '6px', overflow: 'hidden' },
          lightSquareStyle: { backgroundColor: 'var(--color-square-light)' },
          darkSquareStyle: { backgroundColor: 'var(--color-square-dark)' },
          lightSquareNotationStyle: { color: '#4d5c4e' },
          darkSquareNotationStyle: { color: '#f4eedf' },
          dropSquareStyle: { boxShadow: selectedTint },
          squareStyles,
          showAnimations: !reducedMotion,
          animationDurationInMs: 180,
          allowDragOffBoard: false,
          allowDragging: !promoting && !locked,
          canDragPiece: ({ square }) => square !== null && legalMovesFrom(chess, square).length > 0,
          onPieceDrag: ({ square }) => square && setSelection({ square, fen }),
          onPieceDragCancel: () => setSelection(null),
          onPieceDrop: ({ sourceSquare, targetSquare }) => {
            const moved = targetSquare !== null && tryMove(sourceSquare, targetSquare)
            if (!moved) setSelection(null)
            return moved
          },
          onSquareClick: ({ square }) => handleSquareClick(square),
        }}
      />
      {promoting && (
        <PromotionPicker
          color={chess.turn()}
          onCancel={() => setPromotion(null)}
          onPick={(piece) => {
            setPromotion(null)
            onMove({ from: promoting.from, to: promoting.to, promotion: piece })
          }}
        />
      )}
      <span id={end} tabIndex={-1} />
    </div>
  )
}
