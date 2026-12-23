import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(cleanup)

// Drawing the full board can take over a second on a busy computer.
configure({ asyncUtilTimeout: 4000 })

// jsdom lacks some browser features. Report reduced motion so tests never wait for animations.
if (typeof window !== 'undefined') {
  window.matchMedia = (query) =>
    ({
      matches: query.includes('reduce'),
      addEventListener: () => {},
      removeEventListener: () => {},
    }) as unknown as MediaQueryList

  // jsdom has <dialog> but not its showModal method.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true
  }
}
