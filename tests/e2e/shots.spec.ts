import { test } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { act, launch, nav, state } from './app'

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
  // The mascot and what surrounds it, put back together over a busy desktop
  const face = (await m.screenshot({ omitBackground: true })).toString('base64')
  await m.evaluate(() => window.mascot.command({ type: 'panel.toggle' })); const c = await r.page('panel')
  await c.locator('.spoke[data-show]').first().waitFor()
  await c.evaluate(({ face, size }) => { document.documentElement.style.setProperty('background', 'repeating-linear-gradient(120deg, #7aa2c8 0 90px, #e9e2d0 90px 180px, #37424f 180px 270px)', 'important'); const i = new Image(); i.src = `data:image/png;base64,${face}`; i.id = 'face'; i.style.cssText = `position:fixed;width:${size}px;right:4px;bottom:0;z-index:-1`; document.body.append(i) }, { face, size: 136 })
  await c.waitForTimeout(700); await c.screenshot({ path: join(out, `${theme}-6-ring.png`) })
  await c.locator('.spoke[data-show]').nth(2).hover(); await c.waitForTimeout(250); await c.screenshot({ path: join(out, `${theme}-7-hint.png`) })
  await c.keyboard.type('g'); await c.keyboard.type('ym at 6'); await c.waitForTimeout(300); await c.screenshot({ path: join(out, `${theme}-8-ask.png`) })
  await c.keyboard.press('Escape'); await c.keyboard.press('Escape')
  await act(p, { type: 'focus.start', kind: 'focus', minutes: 0.45, taskId: (await state(p)).tasks[0]!.id }); await p.waitForTimeout(8000); const z = await m.evaluate(() => ({ w: innerWidth, h: innerHeight })); await m.mouse.move(z.w / 2, z.h * .55); await c.locator('.digits').waitFor(); await c.waitForTimeout(400); await c.screenshot({ path: join(out, `${theme}-9-hover.png`) })
  await m.mouse.move(1, 1); await act(p, { type: 'focus.start', kind: 'tiny', minutes: 0.05, taskId: null }); await c.locator('.pill').first().waitFor({ timeout: 12_000 }); await c.waitForTimeout(400); await c.screenshot({ path: join(out, `${theme}-91-says.png`) })
  if (r.errors.length) throw new Error(r.errors.join('\n'))
  await r.close()
})
