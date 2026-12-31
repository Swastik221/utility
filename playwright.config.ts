import { defineConfig } from '@playwright/test'
export default defineConfig({ testDir: 'tests/e2e', timeout: 60_000, workers: process.env.CI ? 1 : 3, fullyParallel: true, retries: process.env.CI ? 1 : 0, reporter: [['list']], outputDir: 'test-results' })
