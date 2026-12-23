import scriptUrl from 'stockfish/bin/stockfish-19-lite-single.js?url'
import wasmUrl from 'stockfish/bin/stockfish-19-lite-single.wasm?url'
import { Engine } from './engine'

let current: Engine | null = null

/**
 * Starts Stockfish on first use, so visitors who never analyse don't download it.
 * It runs unmodified in its own worker, which also keeps the page responsive.
 */
export function getEngine(): Engine {
  if (!current) {
    // Stockfish reads the location of its .wasm file from the URL hash.
    const engine = new Engine(new Worker(`${scriptUrl}#${encodeURIComponent(wasmUrl)}`))
    engine.onBroken(() => {
      if (current === engine) current = null
    })
    current = engine
  }
  return current
}
