import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { ApiError } from '../../api/client'
import { Button } from '../../ui/Button'
import { Field } from '../../ui/Field'
import { useMe, useStartSession } from './account'
import { PageTitle } from '../../ui/PageTitle'

const text = {
  login: {
    title: 'Log in',
    submit: 'Log in',
    busy: 'Logging in…',
    question: 'New to ChessMentor?',
    other: { to: '/register', label: 'Create an account' },
  },
  register: {
    title: 'Create your account',
    submit: 'Create account',
    busy: 'Creating account…',
    question: 'Already have an account?',
    other: { to: '/login', label: 'Log in' },
  },
}

export function AccountPage({ kind }: { kind: 'login' | 'register' }) {
  const { user } = useMe()
  const { mutate, isPending, error } = useStartSession(kind)
  const [values, setValues] = useState({ displayName: '', email: '', password: '' })
  const location = useLocation()
  const { from = '/' } = (location.state ?? {}) as { from?: string }
  const { title, submit, busy, question, other } = text[kind]

  // Also runs after a successful submit, which sets the user.
  if (user) return <Navigate to={from} replace />

  const errors = error instanceof ApiError ? error.fieldErrors : {}
  const hasFieldErrors = Object.keys(errors).length > 0
  const field = (name: keyof typeof values) => ({
    id: name,
    value: values[name],
    error: errors[name],
    required: true,
    onChange: (event: { target: { value: string } }) => setValues({ ...values, [name]: event.target.value }),
  })

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const { displayName, email, password } = values
    mutate(kind === 'register' ? { displayName, email, password } : { email, password })
  }

  return (
    <div className="mx-auto w-full max-w-sm pt-6 lg:pt-14">
      <PageTitle>{title}</PageTitle>
      <h2 className="font-serif text-4xl">{title}</h2>
      <form onSubmit={handleSubmit} noValidate className="mt-6 grid gap-5">
        {kind === 'register' && (
          <Field label="Name" hint="Shown only to you for now." autoComplete="nickname" {...field('displayName')} />
        )}
        <Field label="Email" type="email" autoComplete="email" {...field('email')} />
        <Field
          label="Password"
          type="password"
          hint={kind === 'register' ? 'At least 10 characters. A few random words work well.' : undefined}
          autoComplete={kind === 'register' ? 'new-password' : 'current-password'}
          {...field('password')}
        />
        {kind === 'login' && (
          <Link to="/forgot-password" className="-mt-2 justify-self-start text-muted underline underline-offset-4 hover:text-ivory">
            Forgot your password?
          </Link>
        )}
        <p role="alert" className="text-bad empty:hidden">
          {error && !hasFieldErrors ? error.message : ''}
        </p>
        <Button type="submit" variant="primary" disabled={isPending}>
          {isPending ? busy : submit}
        </Button>
      </form>
      <p className="mt-6 text-muted">
        {question}{' '}
        <Link to={other.to} state={{ from }} replace className="text-ivory underline underline-offset-4">
          {other.label}
        </Link>
      </p>
    </div>
  )
}
