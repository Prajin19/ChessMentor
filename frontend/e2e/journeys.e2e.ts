import AxeBuilder from '@axe-core/playwright'
import { emailsTo } from './mail'
import { expect, menu, password, play, signUp, test } from './test'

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
  await page.goto('/board')
  await play(page, 'e4', 'e5', 'Nf3')
  await page.getByRole('region', { name: 'Engine analysis' }).getByRole('switch').click()
  await expect(page.getByRole('list', { name: 'Best lines' }).getByRole('listitem').first()).toBeVisible({ timeout: 30_000 })

  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible()
  await page.reload()
  await menu(page).getByRole('link', { name: 'My games' }).click()
  await page.getByRole('button', { name: 'Open Your game' }).click()
  await expect(page.getByRole('region', { name: 'Game', exact: true })).toContainText('Nf3')
})

test('the coach explains a mistake and suggests practice, without an account', async ({ page }) => {
  await page.goto('/board')
  // With it on, the coach may know the answer before the button is there.
  await page.getByRole('switch', { name: 'Show best move' }).click()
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
  await menu(page).getByRole('link', { name: 'Puzzles' }).click()
  await page.getByRole('button', { name: 'Show solution' }).click()
  await expect(page.getByRole('button', { name: /Next puzzle/ })).toBeVisible()
  await menu(page).getByRole('link', { name: 'Progress' }).click()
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
  await menu(page).getByRole('link', { name: 'Progress' }).click()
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

test('forget the password and choose a new one from the email', async ({ page }) => {
  test.skip(process.env.E2E_URL !== undefined, 'Needs the mail server that comes with the test app.')
  const email = await signUp(page)
  await page.getByRole('button', { name: 'Log out' }).click()
  await page.getByRole('link', { name: 'Log in' }).click()
  await page.getByRole('link', { name: 'Forgot your password?' }).click()
  // The login page has an email field too.
  await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible()
  await page.getByLabel('Email').fill(email)
  await page.getByRole('button', { name: 'Email me a link' }).click()
  await expect(page.getByText('an email with a link is on its way')).toBeVisible()

  const [message] = emailsTo(email)
  const link = /http:\/\/localhost:8090\/reset-password#\S+/.exec(message)![0]
  await page.goto(link)
  await page.getByLabel('New password').fill('my second password')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByText('Your password is changed')).toBeVisible()
  await page.getByRole('main').getByRole('link', { name: 'Log in' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('my second password')
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible()
})

test('delete the account', async ({ page, problems }) => {
  const email = await signUp(page)
  await page.getByRole('link', { name: 'Account' }).click()
  await page.getByLabel('Your password').fill('not the password')
  await page.getByRole('button', { name: 'Delete my account' }).click()
  await expect(page.getByText('This is not your current password.')).toBeVisible()
  await page.getByLabel('Your password').fill(password)
  await page.getByRole('button', { name: 'Delete my account' }).click()
  await expect(page.getByRole('heading', { name: 'Account deleted' })).toBeVisible()
  await expect(page).toHaveTitle('Account deleted · ChessMentor')

  await page.getByRole('link', { name: 'Log in' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page.getByText('The email or password is incorrect.')).toBeVisible()
  // The browser itself reports the two refused requests.
  expect(problems.splice(0)).toEqual([expect.stringContaining('400'), expect.stringContaining('401')])
})

test('add a Chess.com profile and open one of its games', async ({ page }) => {
  // Stands in for Chess.com, so the test doesn't depend on it. The security policy still applies.
  const player = 'https://api.chess.com/pub/player/ada'
  const answers: Record<string, unknown> = {
    [player]: { url: 'https://www.chess.com/member/Ada' },
    [`${player}/stats`]: { chess_rapid: { last: { rating: 1204 } } },
    [`${player}/games/archives`]: { archives: [`${player}/games/2026/12`] },
    [`${player}/games/2026/12`]: {
      games: [
        {
          ...{ url: 'https://www.chess.com/game/live/1', rules: 'chess', time_class: 'rapid', end_time: 1796077939 },
          pgn: '[Event "Live Chess"]\n[White "Grace"]\n[Black "Ada"]\n[Result "0-1"]\n\n1. f3 {[%clk 0:10:00]} 1... e5 {[%clk 0:09:58.1]} 2. g4 {[%clk 0:09:55]} 2... Qh4# {[%clk 0:09:50]} 0-1',
          white: { username: 'Grace', rating: 1190, result: 'checkmated' },
          black: { username: 'Ada', rating: 1204, result: 'win' },
        },
      ],
    },
  }
  await page.route('https://api.chess.com/**', (route) =>
    route.fulfill({ json: answers[route.request().url()], headers: { 'access-control-allow-origin': '*' } }),
  )
  // Works for a visitor, straight from the board.
  await page.goto('/board')
  await page.getByRole('link', { name: 'Get my games from Chess.com' }).click()
  await page.getByLabel('Chess.com profile link').fill('https://www.chess.com/member/ada')
  await page.getByRole('button', { name: 'Get my games' }).click()
  await expect(page.getByText('Won against Grace')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Won against Grace')).toBeVisible()

  await signUp(page)
  await menu(page).getByRole('link', { name: 'My games' }).click()
  await page.getByRole('link', { name: 'Chess.com', exact: true }).click()
  await expect(page.getByLabel('Chess.com profile link')).toHaveValue('Ada')
  await page.getByRole('button', { name: 'Get my games' }).click()
  await expect(page.getByText('Won against Grace')).toBeVisible()
  await expect(page.getByLabel('Ratings')).toContainText('1204')
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map(({ id }) => id)).toEqual([])
  await page.getByRole('button', { name: /^Open game against Grace/ }).click()
  await expect(page.getByRole('region', { name: 'Game', exact: true })).toContainText('Grace vs Ada')

  // The profile is still there after a new visit.
  await page.goto('/games/chess-com')
  await expect(page.getByText('Won against Grace')).toBeVisible()
})

test('the board points out the best move before it is played', async ({ page }) => {
  await page.goto('/board')
  await play(page, 'e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6')
  const best = page.getByRole('region', { name: 'Best move' })
  await expect(best).toContainText('4. Qxf7#', { timeout: 30_000 })
  await expect(best).toContainText('It leads to checkmate in 1 move.')
  const ring = /31, 107, 69/
  const [from, to] = ['h5', 'f7'].map((square) => page.locator(`[data-square="${square}"] > div`))
  await expect(from!).toHaveCSS('box-shadow', ring)
  await expect(to!).toHaveCSS('box-shadow', ring)

  // The queen visits f7 and comes home, without the move being played.
  const queen = page.getByRole('img', { name: 'White queen on h5' })
  const away = async () => {
    const [a, b] = [await queen.boundingBox(), await to!.boundingBox()]
    return Math.hypot(a!.x - b!.x, a!.y - b!.y)
  }
  await expect.poll(away, { intervals: [50] }).toBeLessThan(5)
  await expect.poll(away).toBeGreaterThan(100)
  await expect(best).toContainText('4. Qxf7#')

  // The move that allowed this is marked on its square and in the list.
  await expect(page.locator('[data-verdict="blunder"]').first()).toBeVisible({ timeout: 15_000 })

  await best.getByRole('switch').click()
  await expect(from!).not.toHaveCSS('box-shadow', ring)
  // The choice survives a new visit.
  await page.reload()
  await expect(best.getByRole('switch')).not.toBeChecked()
})

test('the things on the desk open the parts of the site', async ({ page }) => {
  await page.goto('/')
  const desk = page.getByRole('navigation', { name: 'On the desk' })
  await desk.getByRole('link', { name: /^Openings/ }).click()
  await expect(page).toHaveTitle('Openings · ChessMentor')
  await page.goBack()
  await desk.getByRole('link', { name: /^Board/ }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'White pawn on e2' })).toBeVisible()
})

test('play the mentor, take a move back, and go on after a reload', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Play the mentor' }).click()
  await page.getByRole('button', { name: /^Regular/ }).click()
  await page.getByRole('button', { name: 'Start the game' }).click()
  await play(page, 'e4')
  // The real engine answers.
  await expect(page.getByText(/^The mentor played/)).toBeVisible()
  await play(page, 'd4')
  await expect(page.getByRole('list', { name: 'Moves' }).getByRole('button')).toHaveCount(4)
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map(({ id }) => id)).toEqual([])

  await page.reload()
  await expect(page.getByRole('button', { name: 'White pawn on d4' })).toBeVisible()
  await page.getByRole('button', { name: 'Take back' }).click()
  await expect(page.getByRole('button', { name: 'White pawn on d2' })).toBeVisible()
  await expect(page.getByText('this game won’t change your level')).toBeVisible()
})
