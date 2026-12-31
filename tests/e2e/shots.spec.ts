import { test } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { act, launch, nav, onboard } from './app'

// Takes a picture of every page in both themes, to be checked by eye.
const out = process.env.SHOTS ?? 'test-results/shots'
for (const theme of ['larpers', 'nerds'] as const) test(`pictures of ${theme}`, async () => {
  mkdirSync(out, { recursive: true })
  const r = await launch(), p = r.main, snap = (n: string) => p.screenshot({ path: join(out, `${theme}-${n}.png`) })
  await p.waitForTimeout(700)
  if (theme === 'larpers') await snap('0-pick')
  await p.getByRole('button', { name: new RegExp(theme, 'i') }).click(); await p.waitForTimeout(300); await snap('1-setup')
  await p.getByLabel(/What should I call you/).fill('Sam'); await p.getByRole('button', { name: 'Next' }).click(); await p.waitForTimeout(500); await snap('2-cast')
  await p.getByRole('button', { name: 'Bring them to my screen' }).click(); await p.getByRole('navigation').waitFor()
  const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  for (const task of [{ title: 'Finish the assignment', minutes: 90, day, top: true, firstStep: 'Open the brief and read page one' }, { title: 'Read 20 pages', minutes: 40, day }, { title: 'Call the bank', minutes: 15, day, start: 1000, priority: 'high' }, { title: 'Reply to emails', minutes: 20, day }]) await act(p, { type: 'task.add', task })
  await p.waitForTimeout(500); await snap('3-today')
  for (const n of ['Planner', 'Tasks', 'Workout', 'Journal', 'Utilities', 'Mascot', 'Settings']) { await nav(p, n); await p.waitForTimeout(450); await snap(`4-${n.toLowerCase()}`) }
  const m = await r.page('mascot'); await m.waitForTimeout(400); await m.screenshot({ path: join(out, `${theme}-5-mascot.png`), omitBackground: true })
  await m.evaluate(() => window.mascot.command({ type: 'panel.toggle' })); const c = await r.page('panel'); await c.waitForTimeout(700); await c.screenshot({ path: join(out, `${theme}-6-panel.png`), omitBackground: true })
  await c.getByRole('tab', { name: 'Tools' }).click(); await c.waitForTimeout(300); await c.screenshot({ path: join(out, `${theme}-7-tools.png`), omitBackground: true })
  if (r.errors.length) throw new Error(r.errors.join('\n'))
  await r.close()
})
