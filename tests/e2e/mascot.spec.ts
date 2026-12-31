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

test('its card opens beside it, answers, and changes the plan', async () => {
  const r = await launch()
  await onboard(r, 'nerds', true)
  const m = await r.page('mascot')
  await expect(m.getByRole('img', { name: /Inky/ })).toBeVisible()
  const s = m.viewportSize() ?? await m.evaluate(() => ({ width: innerWidth, height: innerHeight }))
  await m.mouse.move(s.width / 2, s.height * 0.55); await m.mouse.down(); await m.mouse.up()
  const c = await r.page('panel')
  await expect(c.getByRole('tab', { name: 'Today' })).toBeVisible()
  await expect.poll(async () => (await win(r, 'panel'))!.bounds.height).toBeGreaterThan(200)
  inside((await win(r, 'panel'))!)
  await c.getByLabel('Ask or add').fill('add stretch for 10 minutes'); await c.keyboard.press('Enter')
  await expect(c.getByRole('status')).toContainText('Added "Stretch"')
  await c.getByLabel('Ask or add').fill("what's left?"); await c.keyboard.press('Enter')
  await expect(c.getByRole('status')).toContainText('Stretch')
  await c.getByRole('button', { name: "I'm stuck" }).click()
  await expect.poll(async () => (await state(r.main)).focus?.kind).toBe('tiny')
  await c.getByRole('button', { name: 'Quiet mode' }).click()
  await expect.poll(async () => (await state(r.main)).settings.quiet).toBe(true)
  await c.keyboard.press('Escape')
  await expect.poll(async () => (await win(r, 'panel'))!.visible).toBe(false)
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
