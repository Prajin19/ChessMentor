import AxeBuilder from '@axe-core/playwright'
import { expect, password, play, signUp, test } from './test'

test('sign up, log out, mistype the password, log in', async ({ page, problems }) => {
  const email = await signUp(page)
  await page.getByRole('button', { name: 'Log out' }).click()
  await page.getByRole('link', { name: 'Log in' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('not the password')
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page.getByText('The email or password is incorrect.')).toBeVisible()
  // The browser itself reports the refused login.
  expect(problems.splice(0)).toEqual([expect.stringContaining('401')])

  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible()
  // The login survives a new visit.
  await page.goto('/progress')
  await expect(page.getByRole('heading', { name: 'Your progress' })).toBeVisible()
})

test('play, analyse with Stockfish, save and reopen a game', async ({ page }) => {
  await signUp(page)
  await page.goto('/')
  await play(page, 'e4', 'e5', 'Nf3')
  await page.getByRole('region', { name: 'Engine analysis' }).getByRole('switch').click()
  await expect(page.getByRole('list', { name: 'Best lines' }).getByRole('listitem').first()).toBeVisible({ timeout: 30_000 })

  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible()
  await page.reload()
  await page.getByRole('link', { name: 'My games' }).click()
  await page.getByRole('button', { name: 'Open Your game' }).click()
  await expect(page.getByRole('region', { name: 'Game', exact: true })).toContainText('Nf3')
})

test('the coach explains a mistake and suggests practice, without an account', async ({ page }) => {
  await page.goto('/')
  await play(page, 'e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6')
  await page.getByRole('button', { name: 'Coach' }).click()
  await page.getByRole('button', { name: 'Explain 3... Nf6' }).click()
  await expect(page.getByText('It lets White force checkmate in 1 move: 4. Qxf7#')).toBeVisible({ timeout: 30_000 })
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map(({ id }) => id)).toEqual([])

  await page.getByRole('button', { name: 'Flip board' }).click()
  await page.getByRole('button', { name: 'What to practise' }).click()
  await page.getByRole('button', { name: 'Review the game' }).click()
  await expect(page.getByRole('heading', { name: 'Checkmates' })).toBeVisible({ timeout: 30_000 })
  await page.getByRole('link', { name: /^Lesson: Checkmate/ }).click()
  await expect(page).toHaveTitle('Checkmate and stalemate · ChessMentor')
})

test('a finished puzzle appears on the progress page', async ({ page }) => {
  await signUp(page)
  await page.getByRole('link', { name: 'Puzzles' }).click()
  await page.getByRole('button', { name: 'Show solution' }).click()
  await expect(page.getByRole('button', { name: /Next puzzle/ })).toBeVisible()
  await page.getByRole('link', { name: 'Progress' }).click()
  await expect(page.getByText('0 of your last 1')).toBeVisible()
})

test('lesson progress is kept', async ({ page }) => {
  await signUp(page)
  await page.goto('/lessons/rook-bishop-queen')
  await expect(page.getByRole('heading', { name: 'The board' })).toBeVisible()
  await page.getByRole('button', { name: 'Continue' }).click()
  await play(page, 'Ra7')
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('heading', { name: 'The bishop' })).toBeVisible()
  await page.getByRole('link', { name: 'Progress' }).click()
  await expect(page.getByText('You have done 2 of')).toBeVisible()
})

test('learn an opening line, then play it from memory', async ({ page }) => {
  await signUp(page)
  await page.goto('/openings/italian-quiet')
  const moves = ['e4', 'Nf3', 'Bc4', 'c3', 'd3', 'O-O']
  for (const move of moves) {
    await expect(page.getByText(`Play ${move}.`)).toBeVisible()
    await play(page, move)
  }
  await page.getByRole('button', { name: 'Now play it from memory' }).click()
  for (const move of moves) {
    await expect(page.getByText(/What (is your first move|do you play now)/)).toBeVisible()
    await play(page, move)
  }
  await expect(page.getByText('This line comes back in 1 day.')).toBeVisible()
})
