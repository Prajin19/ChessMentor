import { fireEvent, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { renderApp } from '../../test/renderApp'

vi.mock('../analysis/stockfish', () => ({ getEngine: vi.fn() }))

let user: object | null
let sent: { path: string; body: unknown }[]
let answer: () => Response

beforeEach(() => {
  user = { id: 'u1', email: 'ada@example.com', displayName: 'Ada' }
  sent = []
  answer = () => new Response(null, { status: 204 })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit = {}) => {
      if (path === '/api/auth/me') return Response.json({ user })
      if (init.method !== 'POST') return Response.json({ status: 'UP' })
      sent.push({ path, body: JSON.parse(init.body as string) })
      return answer()
    }),
  )
})

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

test('asks for a reset email without saying whether the account exists', async () => {
  user = null
  renderApp('/forgot-password')
  type('Email', 'ada@example.com')
  press('Email me a link')
  expect(await screen.findByText(/has an account, an email with a link is on its way/)).toBeInTheDocument()
  expect(sent).toEqual([{ path: '/api/auth/forgot-password', body: { email: 'ada@example.com' } }])
})

test('says when reset emails are not available', async () => {
  user = null
  answer = () => Response.json({ detail: "Password reset by email isn't available yet.", errors: {} }, { status: 503 })
  renderApp('/forgot-password')
  press('Email me a link')
  expect(await screen.findByText("Password reset by email isn't available yet.")).toBeInTheDocument()
})

test('sends the token from the link with the new password', async () => {
  user = null
  renderApp('/reset-password#abc-123')
  type('New password', 'a brand new password')
  press('Change password')
  expect(await screen.findByText(/Your password is changed/)).toBeInTheDocument()
  expect(sent).toEqual([
    { path: '/api/auth/reset-password', body: { token: 'abc-123', password: 'a brand new password' } },
  ])
})

test('explains an incomplete link', () => {
  renderApp('/reset-password')
  expect(screen.getByText(/This link is incomplete/)).toBeInTheDocument()
  expect(screen.queryByLabelText('New password')).not.toBeInTheDocument()
})

test('deletes the account only with the right password', async () => {
  renderApp('/account')
  expect(await screen.findByText('ada@example.com')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Delete my account' })).toBeDisabled()

  answer = () => Response.json({ detail: '', errors: { password: 'This is not your current password.' } }, { status: 400 })
  type(/^Your password/, 'wrong')
  press('Delete my account')
  expect(await screen.findByText('This is not your current password.')).toBeInTheDocument()

  answer = () => new Response(null, { status: 204 })
  type(/^Your password/, 'right')
  press('Delete my account')
  expect(await screen.findByRole('heading', { name: 'Account deleted' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Log in' })).toBeInTheDocument()
})

test('the account page needs a login', async () => {
  user = null
  renderApp('/account')
  expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
})
