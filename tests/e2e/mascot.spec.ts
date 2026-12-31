import { expect, test } from '@playwright/test'
import { act, launch, onboard, state, type Run } from './app'

const win = (r: Run, role: string) => r.app.evaluate(({ BrowserWindow, screen }, role) => {
  const w = BrowserWindow.getAllWindows().find(x => x.webContents.getURL().includes(`/${role}.html`))
  return w ? { bounds: w.getBounds(), top: w.isAlwaysOnTop(), visible: w.isVisible(), focusable: w.isFocusable(), area: screen.getDisplayMatching(w.getBounds()).workArea } : null
}, role)
const inside = (w: NonNullable<Awaited<ReturnType<typeof win>>>) => { const { bounds: b, area: a } = w; expect(b.x).toBeGreaterThanOrEqual(a.x - 1); expect(b.y).toBeGreaterThanOrEqual(a.y - 1); expect(b.x + b.width).toBeLessThanOrEqual(a.x + a.width + 1); expect(b.y + b.height).toBeLessThanOrEqual(a.y + a.height + 1) }

test('floats above other apps, never takes focus, and comes home when called', async () => {
  const r = await launch()
  await onboard(r, 'larpers', true)
  await r.page('mascot')
  await expect.poll(async () => (await win(r, 'mascot'))?.visible).toBe(true)
  const w = (await win(r, 'mascot'))!
  expect(w).toMatchObject({ top: true, focusable: false })
  inside(w)
  // It keeps working when the planner is hidden
  await r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(x => x.webContents.getURL().includes('/main.html'))!.close())
  expect((await win(r, 'mascot'))!.visible).toBe(true)
  await act(r.main, { type: 'settings.patch', patch: { mascotOut: false } })
  await expect.poll(async () => win(r, 'mascot')).toBeNull()
  expect(r.errors).toEqual([])
  await r.close()
})

test('its actions fan out around it, answer, and change the plan', async () => {
  const r = await launch()
  await onboard(r, 'nerds', true)
  await act(r.main, { type: 'task.add', task: { title: 'Essay', minutes: 60 } })
  const m = await r.page('mascot')
  await expect(m.getByRole('img', { name: /Inky/ })).toBeVisible()
  const s = await m.evaluate(() => ({ width: innerWidth, height: innerHeight }))
  const tap = async () => { await m.mouse.move(s.width / 2, s.height * 0.55); await m.mouse.down(); await m.mouse.up() }
  await tap()
  const c = await r.page('panel')
  const start = c.getByRole('button', { name: 'Just 2 minutes of "Essay"' })
  await expect(start).toBeVisible()
  await expect(c.locator('.words')).toContainText('Essay')
  inside((await win(r, 'panel'))!)
  // Every action can be reached, and what is shown is really on the screen
  await expect.poll(() => c.locator('.spoke[data-show]').count()).toBeGreaterThanOrEqual(5)
  await c.waitForTimeout(600)
  for (const b of await c.locator('.spoke[data-show]').all()) { const x = (await b.boundingBox())!, v = await c.evaluate(() => ({ w: innerWidth, h: innerHeight })); expect(x.x).toBeGreaterThanOrEqual(0); expect(x.y).toBeGreaterThanOrEqual(0); expect(x.x + x.width).toBeLessThanOrEqual(v.w); expect(x.y + x.height).toBeLessThanOrEqual(v.h) }
  const planner = c.getByRole('button', { name: 'Open the planner' })
  await expect(planner).not.toHaveAttribute('data-show', /.*/)
  await planner.focus(); await c.keyboard.press('Shift+Tab'); await c.keyboard.press('Tab'); await expect(planner).toHaveAttribute('data-show', /.*/)
  await expect(c.locator('.words')).toContainText('Open the planner')
  // Typing anywhere starts asking
  await c.evaluate(() => (document.activeElement as HTMLElement).blur())
  await c.keyboard.type('add stretch for 10 minutes'); await c.keyboard.press('Enter')
  await expect(c.locator('.said')).toContainText('Added "Stretch"')
  await c.getByRole('textbox', { name: 'Ask or add' }).fill("what's left?"); await c.keyboard.press('Enter')
  await expect(c.locator('.said')).toContainText('Stretch')
  await c.keyboard.press('Escape')
  await start.click()
  await expect.poll(async () => (await state(r.main)).focus?.kind).toBe('tiny')
  await expect.poll(async () => (await win(r, 'panel'))!.visible).toBe(false)
  // With a task running, the first action is Done, and a click on the mascot opens and closes it all
  await c.mouse.move(2, 2)
  await tap(); await expect(c.getByRole('button', { name: 'Done' })).toBeVisible()
  await expect(c.locator('.digits')).toHaveText(/^[12]:\d\d$/)
  await tap(); await expect.poll(async () => (await win(r, 'panel'))!.visible).toBe(false)
  expect(r.errors).toEqual([])
  await r.close()
})

test('shows the time when hovered, only while something is running', async () => {
  const r = await launch()
  await onboard(r, 'larpers', true)
  await act(r.main, { type: 'settings.patch', patch: { quiet: true } })
  const m = await r.page('mascot'), s = await m.evaluate(() => ({ width: innerWidth, height: innerHeight }))
  const on = () => m.mouse.move(s.width / 2, s.height * 0.55), off = () => m.mouse.move(1, 1)
  await on(); await m.waitForTimeout(500)
  expect((await win(r, 'panel'))?.visible ?? false).toBe(false)
  await off()
  await act(r.main, { type: 'focus.start', kind: 'focus', minutes: 25, taskId: null })
  await on()
  const c = await r.page('panel')
  await expect(c.locator('.digits')).toHaveText(/^2[45]:\d\d$/)
  await expect(c.locator('.ring')).toBeVisible()
  expect(await c.locator('button').count()).toBe(0)
  await off(); await expect.poll(async () => (await win(r, 'panel'))!.visible).toBe(false)
  await act(r.main, { type: 'focus.pause' }); await on()
  await expect(c.locator('.under')).toContainText('Paused')
  expect(r.errors).toEqual([])
  await r.close()
})

test('speaks up when a timer ends, and its buttons work', async () => {
  const r = await launch()
  await onboard(r, 'larpers', true)
  await r.page('mascot')
  await act(r.main, { type: 'task.add', task: { title: 'Essay', minutes: 60 } })
  const id = (await state(r.main)).tasks[0]!.id
  await act(r.main, { type: 'focus.start', kind: 'tiny', minutes: 0.05, taskId: id })
  const c = await r.page('panel')
  await expect(c.getByText('That was the hard part', { exact: false })).toBeVisible({ timeout: 12_000 })
  inside((await win(r, 'panel'))!)
  await c.getByRole('button', { name: /Keep going/ }).click()
  await expect.poll(async () => (await state(r.main)).focus).toMatchObject({ kind: 'focus', taskId: id })
  expect(r.errors).toEqual([])
  await r.close()
})

test('changes character, size and theme while out', async () => {
  const r = await launch()
  await onboard(r, 'larpers', true)
  for (const mascot of ['emperor', 'runner', 'inventor', 'countess', 'orator', 'inky', 'cat', 'bunny', 'hamster', 'custom'] as const) { await act(r.main, { type: 'settings.patch', patch: { mascot } }); await r.main.waitForTimeout(120) }
  await act(r.main, { type: 'settings.patch', patch: { mascotSize: 'large', theme: 'nerds' } })
  await expect.poll(async () => (await win(r, 'mascot'))?.bounds.width).toBe(176)
  inside((await win(r, 'mascot'))!)
  await expect.poll(() => r.main.evaluate(() => document.documentElement.dataset.theme)).toBe('nerds')
  expect(r.errors).toEqual([])
  await r.close()
})
