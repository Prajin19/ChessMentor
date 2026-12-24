import { expect, test as base, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'

/** Fails a test when the page logs an error, which includes anything the security policy blocks. */
export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = []
      page.on('pageerror', (error) => problems.push(error.message))
      page.on('console', (message) => {
        if (message.type() === 'error') problems.push(message.text())
      })
      await use(problems)
      expect(problems).toEqual([])
    },
    { auto: true },
  ],
})

export { expect }

export const password = 'a long test password'

export async function signUp(page: Page) {
  const email = `e2e-${randomUUID()}@example.com`
  await page.goto('/register')
  await page.getByLabel('Name').fill('Test Player')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible()
  return email
}

/** The menu at the top. The home page links to the same places. */
export const menu = (page: Page) => page.getByRole('navigation', { name: 'Main' })

export async function play(page: Page, ...moves: string[]) {
  for (const move of moves) {
    await page.getByLabel('Type a move').fill(move)
    await page.getByRole('button', { name: 'Play', exact: true }).click()
  }
}
