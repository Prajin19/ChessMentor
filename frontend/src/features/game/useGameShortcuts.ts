import { useEffect } from 'react'
import { useGameStore } from './gameStore'

/** Left/Right step, Home/End jump, F flips, Ctrl/Cmd+Z undoes. */
export function useGameShortcuts() {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const typing = event.target instanceof HTMLElement && event.target.closest('input, textarea, dialog, [role="dialog"]')
      // The board library handles its own keys while a piece is being dragged.
      if (typing || event.defaultPrevented || event.altKey) return

      const { line, goTo, flip, undo } = useGameStore.getState()
      if (event.ctrlKey || event.metaKey) {
        if (event.key.toLowerCase() !== 'z' || event.shiftKey) return
        undo()
      } else if (event.key === 'ArrowLeft') goTo(line.ply - 1)
      else if (event.key === 'ArrowRight') goTo(line.ply + 1)
      else if (event.key === 'Home') goTo(0)
      else if (event.key === 'End') goTo(line.moves.length)
      else if (event.key.toLowerCase() === 'f') flip()
      else return
      event.preventDefault()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
