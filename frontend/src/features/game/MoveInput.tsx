import { useState, type FormEvent } from 'react'
import { Button } from '../../ui/Button'

interface MoveInputProps {
  disabled: boolean
  onMove: (move: string) => boolean
}

/** Lets people play without a mouse or touch, including with a screen reader. */
export function MoveInput({ disabled, onMove }: MoveInputProps) {
  const [value, setValue] = useState('')
  const [error, setError] = useState('')

  function submit(event: FormEvent) {
    event.preventDefault()
    const move = value.trim().replace(/^0-0(-0)?/, (castle) => castle.replaceAll('0', 'O'))
    if (!move) return
    if (onMove(move)) {
      setValue('')
      setError('')
    } else {
      setError(`“${move}” is not a legal move here. Try a move like e4, Nf3 or O-O.`)
    }
  }

  return (
    <form onSubmit={submit} className="border-t border-line p-3">
      <label htmlFor="move-input" className="sr-only">
        Type a move
      </label>
      <div className="flex gap-2">
        <input
          id="move-input"
          value={value}
          disabled={disabled}
          onChange={(event) => {
            setValue(event.target.value)
            setError('')
          }}
          aria-invalid={error !== ''}
          aria-describedby="move-input-error"
          placeholder="Type a move, like Nf3"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className="h-11 min-w-0 flex-1 rounded-md border border-line bg-canvas px-3 placeholder:text-muted disabled:opacity-40"
        />
        <Button type="submit" disabled={disabled}>
          Play
        </Button>
      </div>
      <p id="move-input-error" role="alert" className="mt-2 text-sm text-bad empty:hidden">
        {error}
      </p>
    </form>
  )
}
