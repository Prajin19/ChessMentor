import { expect, test } from './test'

test('the browser gets protective headers and compressed, cached files', async ({ request, page }) => {
  const home = await request.get('/')
  expect(home.headers()['content-security-policy']).toContain("default-src 'self'")
  const script = await page.goto('/').then(() => page.locator('script[src]').first().getAttribute('src'))
  const file = await request.get(script!)
  expect(file.headers()['cache-control']).toContain('immutable')
  expect(file.headers()['content-encoding']).toBe('gzip')
  expect(file.headers()['set-cookie']).toBeUndefined()
})

test('cookies are limited to HTTPS when the visitor uses HTTPS', async ({ request }) => {
  const behindProxy = await request.get('/api/auth/me', { headers: { 'X-Forwarded-Proto': 'https' } })
  expect(behindProxy.headers()['set-cookie']).toMatch(/XSRF-TOKEN=.*; Secure/)
  expect(behindProxy.headers()['strict-transport-security']).toContain('max-age=')
})
