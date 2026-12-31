import { _electron, expect, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { Bridge } from '../../src/shared/ipc'

declare global { interface Window { mascot: Bridge } }
export interface Run { app: ElectronApplication; main: Page; dir: string; errors: string[]; page(role: string): Promise<Page>; close(): Promise<void> }

/** Every test gets its own empty data folder and a pretend keychain, so nothing real is touched. */
export const launch = async (dir = mkdtempSync(join(tmpdir(), 'stokewick-test-'))): Promise<Run> => {
  const app = await _electron.launch({ args: [resolve('.'), `--user-data-dir=${dir}`], env: { ...process.env, STOKEWICK_TEST: '1' } as Record<string, string> })
  const errors: string[] = []
  const watch = (p: Page) => { p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) }) }
  app.on('window', watch)
  const page = async (role: string): Promise<Page> => { for (let i = 0; i < 100; i++) { const p = app.windows().find(w => w.url().includes(`/${role}.html`)); if (p) return p; await new Promise(r => setTimeout(r, 100)) } throw new Error(`no ${role} window`) }
  const main = await page('main')
  watch(main)
  await main.waitForLoadState('domcontentloaded')
  return { app, main, dir, errors, page, close: () => app.close() }
}
export const onboard = async (r: Run, theme: 'larpers' | 'nerds', out = false): Promise<void> => {
  await r.main.getByRole('button', { name: new RegExp(theme, 'i') }).click()
  await r.main.getByLabel(/What should I call you/).fill('Sam')
  await r.main.getByRole('button', { name: 'Next' }).click()
  await r.main.getByRole('button', { name: out ? 'Bring them to my screen' : 'Just the planner' }).click()
  await expect(r.main.getByRole('navigation')).toBeVisible()
}
export const act = (p: Page, a: unknown) => p.evaluate(x => window.mascot.act(x), a)
export const state = (p: Page) => p.evaluate(() => window.mascot.state())
export const nav = (p: Page, name: string) => p.getByRole('navigation').getByRole('button', { name, exact: true }).click()
