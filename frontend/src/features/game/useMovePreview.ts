import { useEffect, useRef, type RefObject } from 'react'
import { useReducedMotion } from '../../ui/useReducedMotion'

/** Lets the last move finish sliding, and the engine settle on its answer. */
const DELAY = 400
const DURATION = 1700

interface MovePreview {
  move?: { from: string; to: string }
  fen: string
  /** The player is making a move, so nothing else should. */
  busy: boolean
}

/** Slides a piece to its square and back, once for each position. Only the drawing moves, never the game. */
export function useMovePreview(board: RefObject<HTMLElement | null>, { move, fen, busy }: MovePreview) {
  const reducedMotion = useReducedMotion()
  const shown = useRef('')
  const from = move?.from
  const to = move?.to

  useEffect(() => {
    if (!from || !to || busy || reducedMotion) return
    const key = `${fen} ${from}${to}`
    if (shown.current === key) return

    let animation: Animation | undefined
    const timer = setTimeout(() => {
      const start = board.current?.querySelector(`[data-square="${from}"]`)
      const target = board.current?.querySelector(`[data-square="${to}"]`)
      const piece = start?.querySelector('[role="img"]')
      if (!start || !target || !piece) return
      const a = start.getBoundingClientRect()
      const b = target.getBoundingClientRect()
      const moved = `translate(${b.left - a.left}px, ${b.top - a.top}px)`
      // Above the other pieces, and never in the way of a click.
      const always = { zIndex: 15, pointerEvents: 'none', easing: 'ease-in-out' }
      animation = piece.animate(
        [
          { ...always, transform: 'none', opacity: 1 },
          { ...always, transform: moved, opacity: 0.8, offset: 0.35 },
          { ...always, transform: moved, opacity: 0.8, offset: 0.65 },
          { ...always, transform: 'none', opacity: 1 },
        ],
        DURATION,
      )
      // One that was cut off starts over when its move comes back.
      animation.onfinish = () => {
        shown.current = key
      }
    }, DELAY)
    return () => {
      clearTimeout(timer)
      animation?.cancel()
    }
  }, [board, from, to, fen, busy, reducedMotion])
}
