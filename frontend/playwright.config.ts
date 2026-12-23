import { defineConfig, devices } from '@playwright/test'

/**
 * Runs the built app the way production does: one server, a real database, real browser.
 * Set E2E_URL to test an app that is already running, such as the Docker image.
 */
export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  globalSetup: process.env.E2E_URL ? undefined : './e2e/startApp.ts',
  outputDir: 'node_modules/.tmp/e2e',
  // More would make the chess engines compete for the processor.
  workers: 2,
  fullyParallel: true,
  forbidOnly: true,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    ...devices['Desktop Chrome'],
    // Edge is part of Windows, so there is no browser to download.
    channel: process.env.E2E_BROWSER ?? 'msedge',
    baseURL: process.env.E2E_URL ?? 'http://localhost:8090',
    screenshot: 'only-on-failure',
  },
})
