import licenceUrl from 'stockfish/Copying.txt?url'

const link = 'underline decoration-line underline-offset-4 hover:text-ivory'

/** Stockfish is GPL-3.0: people who receive it must get its licence and source. */
export function EngineCredit() {
  return (
    <p className="text-sm text-muted">
      Analysis by Stockfish 19 (
      <a className={link} href={licenceUrl}>
        GPL-3.0 licence
      </a>
      ,{' '}
      <a className={link} href="https://github.com/nmrugg/stockfish.js/tree/v19.0.2">
        source code
      </a>
      )
    </p>
  )
}
