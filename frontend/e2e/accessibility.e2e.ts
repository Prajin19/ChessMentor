import AxeBuilder from '@axe-core/playwright'
import { expect, signUp, test } from './test'

const pages = [
  ['/', 'Board'],
  ['/lessons', 'Lessons'],
  ['/lessons/rook-bishop-queen', 'Rooks, bishops and the queen'],
  ['/openings', 'Openings'],
  ['/openings/italian-quiet', 'Italian Game: Giuoco Pianissimo'],
  ['/puzzles', 'Puzzles'],
  ['/games', 'My games'],
  ['/games/chess-com', 'Chess.com games'],
  ['/progress', 'Your progress'],
  ['/account', 'Your account'],
  ['/forgot-password', 'Reset your password'],
  ['/reset-password#token', 'Choose a new password'],
  ['/login', 'Log in'],
  ['/register', 'Create'],
] as const

for (const [size, width] of [['laptop', 1280], ['phone', 320]] as const) {
  test(`every page passes the accessibility checks on a ${size}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 })
    // The two login pages come last and need a visitor.
    await signUp(page)
    for (const [address, title] of pages) {
      if (address === '/login') await page.context().clearCookies()
      await page.goto(address)
      await expect(page).toHaveTitle(new RegExp(`^${title}.* · ChessMentor$`))
      await page.waitForLoadState('networkidle')
      const { violations } = await new AxeBuilder({ page }).analyze()
      const found = violations.map(({ id, nodes }) => `${id}: ${nodes.slice(0, 3).map(({ target }) => target.join(' ')).join(' | ')}`)
      expect.soft(found, address).toEqual([])
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect.soft(overflow, `${address} scrolls sideways`).toBeLessThanOrEqual(0)
    }
  })
}

test('works with the keyboard alone', async ({ page }) => {
  await page.goto('/')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to the content' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()

  // A new page takes the focus, so the next Tab continues there and not in the menu.
  await page.getByRole('link', { name: 'Lessons' }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveTitle('Lessons · ChessMentor')
  await expect(page.getByRole('main')).toBeFocused()
  await expect(page.getByRole('link', { name: /Rooks, bishops/ })).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('main').getByRole('link').first()).toBeFocused()

  await page.goto('/')
  await expect(page.getByRole('button', { name: 'White rook on a1' })).toBeVisible()
  await page.getByRole('link', { name: 'Skip the board' }).focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('region', { name: 'Game', exact: true }).locator(':focus')).toBeVisible()
  await page.getByLabel('Type a move').focus()
  await page.keyboard.type('e4')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'White pawn on e4' })).toBeVisible()
})
