import { test } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { open, PHONE, TABLET, week, morning } from './seed'
const out = process.env.SHOTS
test.skip(!out, 'only for making pictures')
for (const theme of ['larpers', 'nerds'] as const) for (const [size, viewport] of [['phone', PHONE], ['tablet', TABLET]] as const) test(`pictures ${theme} ${size}`, async ({ browser }) => {
  mkdirSync(out!, { recursive: true })
  const c = await browser.newContext({ viewport, hasTouch: true, reducedMotion: 'reduce' }), p = await c.newPage()
  const snap = async (n: string) => { await p.clock.runFor(700); await p.waitForTimeout(250); await p.screenshot({ path: `${out}/${size}-${theme}-${n}.png` }) }
  await open(p, null, morning()); await p.getByRole('button', { name: /LARPERS/ }).waitFor(); await snap('0-pick')
  await p.getByRole('button', { name: theme === 'larpers' ? /LARPERS/ : /NERDS/ }).click(); await snap('1-setup'); await p.getByRole('button', { name: 'Next' }).click(); await snap('2-cast')
  await p.close()
  const q = await c.newPage(); await q.clock.install({ time: morning() })
  const { journal: _j, clips: _c, meetings: _m, ...plain } = week(theme)
  await q.addInitScript(v => localStorage.setItem('state', v), JSON.stringify(plain)); await q.goto('/')
  const shot = async (n: string) => { await q.clock.runFor(700); await q.waitForTimeout(250); await q.screenshot({ path: `${out}/${size}-${theme}-${n}.png` }) }
  const go = async (name: string) => { const b = q.getByRole('navigation').getByRole('button', { name, exact: true }); if (await b.count()) await b.first().click(); else { await q.getByRole('navigation').getByRole('button', { name: 'More' }).click(); await q.locator('.morelist button', { hasText: name }).click() } }
  await shot('3-today'); await q.locator('main').evaluate(m => { m.scrollTop = 640 }); await shot('3-today2')
  for (const n of ['Planner', 'Tasks', 'Journal', 'Workout', 'Utilities', 'Mascot', 'Settings']) { await go(n); await shot(`4-${n.toLowerCase()}`) }
  await go('Tasks'); await q.getByRole('button', { name: 'Book dentist' }).click(); await shot('5-task'); await q.keyboard.press('Escape')
  if (size === 'phone') { await q.getByRole('button', { name: 'More' }).click(); await shot('6-more'); await q.getByRole('button', { name: 'Send out' }).click(); await shot('7-need') }
  await c.close()
})
