import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { ApiError } from '../../api/client'
import { Button, buttonClass } from '../../ui/Button'
import { Field } from '../../ui/Field'
import { PageTitle } from '../../ui/PageTitle'
import { useResetPassword } from './account'

/** Opened from the emailed link, which carries its one-time token after the "#". */
export function ResetPasswordPage() {
  const token = useLocation().hash.slice(1)
  const { mutate, isPending, isSuccess, error } = useResetPassword()
  const [password, setPassword] = useState('')
  const fieldError = error instanceof ApiError ? error.fieldErrors.password : undefined

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    mutate({ token, password })
  }

  return (
    <div className="mx-auto w-full max-w-sm pt-6 lg:pt-14">
      <PageTitle>Choose a new password</PageTitle>
      <h2 className="font-serif text-4xl">Choose a new password</h2>
      <div role="status">
        {isSuccess && <p className="mt-6">Your password is changed, and you’re logged out on every device.</p>}
      </div>
      {isSuccess ? (
        <Link to="/login" className={`mt-5 w-full ${buttonClass('primary')}`}>
          Log in
        </Link>
      ) : token ? (
        <form onSubmit={handleSubmit} noValidate className="mt-6 grid gap-5">
          <Field
            id="password"
            label="New password"
            type="password"
            autoComplete="new-password"
            required
            hint="At least 10 characters. A few random words work well."
            value={password}
            error={fieldError}
            onChange={(event) => setPassword(event.target.value)}
          />
          <p role="alert" className="text-bad empty:hidden">
            {error && !fieldError ? error.message : ''}
          </p>
          <Button type="submit" variant="primary" disabled={isPending}>
            {isPending ? 'Changing password…' : 'Change password'}
          </Button>
        </form>
      ) : (
        <p className="mt-6">This link is incomplete. Copy the whole link from the email, or ask for a new one.</p>
      )}
      {!isSuccess && (
        <p className="mt-6 text-muted">
          <Link to="/forgot-password" className="text-ivory underline underline-offset-4">
            Ask for a new link
          </Link>
        </p>
      )}
    </div>
  )
}
