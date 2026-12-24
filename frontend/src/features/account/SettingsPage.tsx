import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { ApiError } from '../../api/client'
import { Button, buttonClass } from '../../ui/Button'
import { Field } from '../../ui/Field'
import { PageTitle } from '../../ui/PageTitle'
import { useDeleteAccount, useMe } from './account'

export function SettingsPage() {
  const { user, isPending: isLoading } = useMe()
  const { mutate, isPending, isSuccess, error } = useDeleteAccount()
  const [password, setPassword] = useState('')
  const fieldError = error instanceof ApiError ? error.fieldErrors.password : undefined

  if (isSuccess) {
    return (
      <div className="mx-auto w-full max-w-sm pt-6 lg:pt-14">
        <PageTitle>Account deleted</PageTitle>
        <h2 className="font-serif text-4xl">Account deleted</h2>
        <p role="status" className="mt-6">
          Your account, games and progress are gone. You can still use the board, lessons and openings without one.
        </p>
      </div>
    )
  }
  if (isLoading) return null
  if (!user) return <Navigate to="/login" state={{ from: '/account' }} replace />

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    mutate(password)
  }

  return (
    <div className="mx-auto w-full max-w-md pt-6 lg:pt-14">
      <PageTitle>Your account</PageTitle>
      <h2 className="font-serif text-4xl">Your account</h2>
      <dl className="mt-6 grid gap-4">
        <div>
          <dt className="text-sm text-muted">Name</dt>
          <dd className="break-words">{user.displayName}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Email</dt>
          <dd className="break-words">{user.email}</dd>
        </div>
      </dl>
      <Link to="/forgot-password" className={`mt-6 ${buttonClass('solid')}`}>
        Change password
      </Link>

      <section aria-labelledby="delete-title" className="mt-10 border-t border-line pt-6">
        <h3 id="delete-title" className="font-serif text-2xl">
          Delete your account
        </h3>
        <p className="mt-2 text-muted">
          This removes your account, saved games, and puzzle, lesson and opening progress for good. It can’t be undone.
        </p>
        <form onSubmit={handleSubmit} noValidate className="mt-5 grid gap-5">
          <Field
            id="password"
            label="Your password, to confirm"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            error={fieldError}
            onChange={(event) => setPassword(event.target.value)}
          />
          <p role="alert" className="text-bad empty:hidden">
            {error && !fieldError ? error.message : ''}
          </p>
          <Button type="submit" variant="danger" disabled={isPending || password === ''} className="justify-self-start">
            {isPending ? 'Deleting…' : 'Delete my account'}
          </Button>
        </form>
      </section>
    </div>
  )
}
