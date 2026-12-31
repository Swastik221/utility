import { defineConfig } from '@playwright/test'
// The phone app's pages, in a normal browser at phone and tablet size. The native half is tested on real Android in CI.
export default defineConfig({
  testDir: 'tests/android', timeout: 30_000, workers: process.env.CI ? 2 : 4, fullyParallel: true, retries: process.env.CI ? 1 : 0, reporter: [['list']], outputDir: 'test-results/android',
  use: { baseURL: 'http://localhost:4431', hasTouch: true, ...(process.env.CI ? {} : { channel: 'chrome' }) },
  webServer: { command: 'npx vite preview --config vite.android.ts --port 4431 --strictPort', url: 'http://localhost:4431', reuseExistingServer: !process.env.CI }
})
