import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../api/client'
import { Button } from '../../ui/Button'
import { Field } from '../../ui/Field'
import { PageTitle } from '../../ui/PageTitle'
import { useForgotPassword, useMe } from './account'

export function ForgotPasswordPage() {
  const { user } = useMe()
  const { mutate, isPending, isSuccess, error, variables } = useForgotPassword()
  const [typed, setTyped] = useState<string>()
  const email = typed ?? user?.email ?? ''
  const fieldError = error instanceof ApiError ? error.fieldErrors.email : undefined

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    mutate(email)
  }

  return (
    <div className="mx-auto w-full max-w-sm pt-6 lg:pt-14">
      <PageTitle>Reset your password</PageTitle>
      <h2 className="font-serif text-4xl">Reset your password</h2>
      <div role="status">
        {isSuccess && (
          <p className="mt-6">
            If <span className="font-semibold break-words">{variables}</span> has an account, an email with a link is on its
            way. The link works for 30 minutes. If it doesn’t arrive, look in your spam folder.
          </p>
        )}
      </div>
      {!isSuccess && (
        <form onSubmit={handleSubmit} noValidate className="mt-6 grid gap-5">
          <Field
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            required
            hint="We’ll email you a link to choose a new password."
            value={email}
            error={fieldError}
            onChange={(event) => setTyped(event.target.value)}
          />
          <p role="alert" className="text-bad empty:hidden">
            {error && !fieldError ? error.message : ''}
          </p>
          <Button type="submit" variant="primary" disabled={isPending}>
            {isPending ? 'Sending…' : 'Email me a link'}
          </Button>
        </form>
      )}
      <p className="mt-6 text-muted">
        <Link to={user ? '/account' : '/login'} className="text-ivory underline underline-offset-4">
          {user ? 'Back to your account' : 'Back to log in'}
        </Link>
      </p>
    </div>
  )
}
