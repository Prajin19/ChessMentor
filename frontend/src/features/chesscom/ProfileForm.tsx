import { useState, type FormEvent } from 'react'
import { Button } from '../../ui/Button'
import { Field } from '../../ui/Field'
import { useSetChessComPlayer, useVisitorPlayer } from './chesscom'

/** Takes the link to a Chess.com profile. */
export function ProfileForm({ onAdded }: { onAdded?: () => void }) {
  const { mutateAsync, isPending, error } = useSetChessComPlayer()
  // Someone who just signed up doesn't have to paste it again.
  const [profile, setProfile] = useState(useVisitorPlayer.getState().username ?? '')

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    // The form shows the error itself. Awaiting works even when the form is gone by then.
    mutateAsync(profile).then(onAdded, () => undefined)
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-5">
      <Field
        id="chess-com-profile"
        label="Chess.com profile link"
        hint="For example chess.com/member/yourname. Your username alone works too."
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={profile}
        error={error?.message}
        onChange={(event) => setProfile(event.target.value)}
      />
      <Button type="submit" variant={onAdded ? 'solid' : 'primary'} disabled={isPending || profile.trim() === ''}>
        {isPending ? 'Looking it up…' : 'Get my games'}
      </Button>
    </form>
  )
}
