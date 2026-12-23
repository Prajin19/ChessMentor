import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Button } from '../../ui/Button'
import type { GameLine } from './game'
import { importPgn } from './pgn'

interface ImportDialogProps {
  onImport: (line: GameLine) => void
  onClose: () => void
}

export function ImportDialog({ onImport, onClose }: ImportDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      setText(await file.text())
      setError('')
    } catch {
      setError('That file could not be read. Try copying the game text instead.')
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const result = importPgn(text)
    if ('error' in result) return setError(result.error)
    onImport(result.line)
    onClose()
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="import-title"
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-lg border border-line bg-surface p-5 text-ivory backdrop:bg-canvas/80"
    >
      <form onSubmit={submit}>
        <h2 id="import-title" className="font-serif text-2xl">
          Import a game
        </h2>
        <label htmlFor="pgn-text" className="mt-3 block text-muted">
          Paste the PGN, the text format that chess sites use to export games.
        </label>
        <textarea
          id="pgn-text"
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setError('')
          }}
          rows={8}
          spellCheck={false}
          aria-invalid={error !== ''}
          aria-describedby="pgn-error"
          placeholder="1. e4 e5 2. Nf3 Nc6"
          className="mt-2 block w-full resize-y rounded-md border border-line bg-canvas p-3 text-sm placeholder:text-muted"
        />
        <label htmlFor="pgn-file" className="mt-3 block text-sm text-muted">
          Or choose a file
        </label>
        <input
          id="pgn-file"
          type="file"
          accept=".pgn,.txt"
          onChange={(event) => void readFile(event)}
          className="mt-1.5 block w-full text-sm file:mr-3 file:h-11 file:rounded-md file:border-0 file:bg-raised file:px-3 file:text-ivory"
        />
        <p id="pgn-error" role="alert" className="mt-3 text-sm text-bad empty:hidden">
          {error}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Import game</Button>
        </div>
      </form>
    </dialog>
  )
}
