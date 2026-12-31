import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { Plan } from '../../src/android/device'
import type { AppState } from '../../src/shared/schema'
import { morning, open, PHONE, SMALL, TABLET, week } from './seed'

type W = { mascot: { state: () => Promise<AppState>; act: (a: unknown) => Promise<unknown> }; device: { last?: Plan; happen: (h: unknown) => void; allowedNow: Record<string, boolean>; pics: Map<string, string> } }
const state = (p: Page) => p.evaluate(() => (window as unknown as W).mascot.state())
const plan = (p: Page) => p.evaluate(() => (window as unknown as W).device.last)
const go = async (p: Page, name: string) => { await p.getByRole('navigation').first().waitFor(); const b = p.getByRole('navigation').getByRole('button', { name, exact: true }); if (await b.first().isVisible().catch(() => false)) await b.first().click(); else { await p.getByRole('navigation').getByRole('button', { name: 'More' }).click(); await p.locator('.morelist button', { hasText: name }).click() } }
test.use({ viewport: PHONE })

test('first run ends on a filled day, and it is still there after a restart', async ({ page: p }) => {
  await open(p, null)
  await p.getByRole('button', { name: /NERDS/ }).click(); await p.getByLabel('What should I call you?').fill('Swastik'); await p.getByRole('button', { name: 'Next' }).click(); await p.getByRole('button', { name: 'Just the planner' }).click()
  await expect(p.getByText('Your day')).toBeVisible()
  await p.getByLabel('Add or ask').fill('Read chapter 3 at 11 pm for 45 min'); await p.getByRole('button', { name: 'Go' }).click(); await expect(p.getByRole('status')).toContainText('Added')
  await p.waitForTimeout(500); await p.reload(); await expect(p.getByText('Read chapter 3').first()).toBeVisible()
})
for (const theme of ['larpers', 'nerds'] as const) for (const [size, viewport] of [['phone', PHONE], ['small phone', SMALL], ['tablet', TABLET]] as const) test(`every page fits and is accessible: ${theme}, ${size}`, async ({ browser }) => {
  const c = await browser.newContext({ viewport, hasTouch: true, reducedMotion: 'reduce' }), p = await c.newPage(), errors: string[] = []
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await open(p, week(theme, Date.now()))
  for (const n of ['Today', 'Planner', 'Tasks', 'Journal', 'Workout', 'Utilities', 'Mascot', 'Settings']) {
    await go(p, n); await p.waitForTimeout(200)
    expect(await p.evaluate(() => { const m = document.querySelector('main')!; return Math.max(document.documentElement.scrollWidth - innerWidth, m.scrollWidth - m.clientWidth) }), `${n} is too wide`).toBeLessThanOrEqual(0)
    const bad = (await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations.map(v => `${n}: ${v.id} ${v.nodes[0]?.html.slice(0, 160)} ${v.nodes[0]?.failureSummary?.slice(0, 220)}`)
    expect(bad).toEqual([])
  }
  expect(errors).toEqual([]); await c.close()
})
test('the back button closes what is on top, then goes home, then leaves', async ({ page: p }) => {
  await open(p, week('larpers', Date.now())); const back = () => p.evaluate(() => document.dispatchEvent(new CustomEvent('stoic:back')))
  await go(p, 'Tasks'); await p.getByRole('button', { name: 'Book dentist' }).click(); await expect(p.getByRole('dialog')).toBeVisible()
  await back(); await expect(p.getByRole('dialog')).toHaveCount(0); await expect(p.getByRole('heading', { name: 'Tasks', exact: true })).toBeVisible()
  await go(p, 'Settings'); await back(); await expect(p.getByRole('heading', { name: 'More' })).toBeVisible(); await back(); await expect(p.getByText('Your day')).toBeVisible()
})
test('the mascot asks for permission once, then comes out with everything it needs', async ({ page: p }) => {
  await open(p, week('nerds', Date.now())); await p.getByRole('navigation').getByRole('button', { name: 'More' }).click(); await p.getByRole('button', { name: 'Send out' }).click()
  await p.getByRole('button', { name: 'Open the setting' }).click()
  await expect(p.getByText('Inky is out with you')).toBeVisible()
  await expect.poll(async () => (await plan(p))?.mascot.out).toBe(true)
  const l = (await plan(p))!; expect(l.ring).toHaveLength(5); expect(l.items.length).toBeGreaterThan(3); expect(l.ring[1]!.label).toBe('Task is done')
  const frames = await p.evaluate(() => JSON.parse((window as unknown as W).device.pics.get('frames/inky-1') ?? '{}') as Record<string, string>)
  expect(Object.keys(frames)).toEqual(expect.arrayContaining(['idle', 'blink', 'left', 'right', 'happy', 'walk'])); expect(new Set(Object.values(frames)).size).toBeGreaterThan(7)
})
test('things done outside the app are caught up, at the time they happened', async ({ page: p }) => {
  await open(p, week('larpers', Date.now())); await expect(p.getByText('Your day')).toBeVisible()
  const id = (await state(p)).tasks.find(t => t.title === 'Ship the search page')!.id, at = Date.now() - 20 * 60_000
  await p.evaluate(([id, at]) => { const d = (window as unknown as W).device; d.happen({ type: 'press', at, actions: [{ type: 'task.done', id, done: true }, { type: 'journal.remove', id: 'x' }] }); d.happen({ type: 'press', at: Number(at) + 60_000, actions: [{ type: 'focus.start', kind: 'focus', minutes: 5, taskId: null }] }); d.happen({ type: 'share', at: Date.now(), text: 'From another app' }) }, [id, at] as const)
  await expect.poll(async () => (await state(p)).tasks.find(t => t.id === id)?.doneAt).toBe(at)
  await expect.poll(async () => (await state(p)).notes[0]?.text).toBe('From another app')
  const s = await state(p); expect(s.focus).toBeNull(); expect(s.focusLog.at(-1)).toMatchObject({ minutes: 5 })
})
test('a timer that ends while the app is open says so, once', async ({ page: p }) => {
  await open(p, week('nerds', morning()), morning())
  await p.getByRole('button', { name: 'Change the length' }).click(); await p.getByRole('button', { name: '10', exact: true }).click(); await p.getByRole('button', { name: 'Start', exact: true }).click()
  await p.clock.runFor(2000); await go(p, 'Tasks'); await expect(p.locator('.running')).toContainText('Ship the search page')
  await p.clock.runFor(10 * 60_000 + 1000); await expect(p.getByRole('alert')).toContainText('10 min of focus'); await p.clock.runFor(6000); await expect(p.getByRole('alert')).toHaveCount(1)
  await p.getByRole('alert').getByRole('button', { name: 'Break, 5 min' }).click(); await expect(p.locator('.running')).toContainText('Break')
})
test('blocks are moved by holding and dragging, and a swipe only scrolls', async ({ page: p }) => {
  await open(p, week('larpers', morning()), morning()); await go(p, 'Planner')
  const before = (await state(p)).days, block = p.getByTestId('item-block').filter({ hasText: 'Lunch' }); await block.scrollIntoViewIfNeeded(); const b = (await block.boundingBox())!, x = b.x + 90, y = b.y + 14, cdp = await p.context().newCDPSession(p)
  const touch = (type: string, dy: number) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + dy }] })
  await touch('touchStart', 0); for (let i = 1; i <= 5; i++) await touch('touchMove', -12 * i); await touch('touchEnd', 0); await p.clock.runFor(500); expect((await state(p)).days).toEqual(before)
  // Let the swipe's own momentum run out before taking aim again
  await p.waitForTimeout(700); await block.scrollIntoViewIfNeeded(); await p.waitForTimeout(150); const c = (await block.boundingBox())!, y2 = c.y + 14, t2 = (type: string, dy: number) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: type === 'touchEnd' ? [] : [{ x, y: y2 + dy }] })
  await t2('touchStart', 0); await p.clock.runFor(400); for (let i = 1; i <= 6; i++) { await t2('touchMove', 13 * i); await p.clock.runFor(16) } await t2('touchEnd', 0); await p.clock.runFor(300)
  await expect.poll(async () => Object.values((await state(p)).days).flat().find(q => q.title === 'Lunch')?.start).toBe((await state(p)).routine.find(q => q.title === 'Lunch')!.start + 60)
})
test('a passcode locks the journal when the app is left', async ({ page: p }) => {
  await open(p, week('larpers', Date.now())); await p.evaluate(() => (window as unknown as W).mascot.act({ type: 'journal.save', entry: { id: 'j', day: '2026-01-05', text: 'Private words', mood: null, tags: [], favorite: false, updatedAt: 0 } }))
  await go(p, 'Settings'); await p.getByLabel('New passcode').fill('4821'); await p.getByRole('button', { name: 'Set passcode' }).click(); await expect(p.getByText('Passcode set')).toBeVisible()
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }); await p.waitForTimeout(500)
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
  await expect.poll(async () => (await state(p)).journalLocked).toBe(true); expect((await state(p)).journal).toEqual([])
  await go(p, 'Journal'); await p.locator('.lockp input').fill('0000'); await p.keyboard.press('Enter'); await expect(p.getByText('not right')).toBeVisible(); await p.locator('.lockp input').fill('4821'); await p.keyboard.press('Enter'); await expect.poll(async () => (await state(p)).journal[0]?.text).toBe('Private words')
})
