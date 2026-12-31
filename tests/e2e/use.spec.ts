import { expect, test } from '@playwright/test'
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { act, launch, nav, onboard, state } from './app'

const key = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

test('a new person can set up, close the app, and find everything where they left it', async () => {
  let r = await launch()
  await onboard(r, 'nerds')
  await r.main.getByLabel('Add or ask').fill('Read chapter 3 for 45 min')
  await r.main.getByLabel('Add or ask').press('Enter')
  await expect(r.main.getByRole('status')).toContainText('Added "Read chapter 3" for today, 45 min')
  await expect(r.main.getByRole('button', { name: 'Read chapter 3' }).first()).toBeVisible()
  const before = await state(r.main)
  expect(before.routine.length).toBeGreaterThan(8)
  expect(before.workouts).toHaveLength(4)
  await r.close()
  r = await launch(r.dir)
  await expect(r.main.getByRole('heading', { name: /Good .*, Sam/ })).toBeVisible()
  const after = await state(r.main)
  expect(after.tasks).toEqual(before.tasks)
  expect(after.routine).toEqual(before.routine)
  expect(r.errors).toEqual([])
  await r.close()
})

test('tasks: start small, finish, undo, edit, and carry over', async () => {
  const r = await launch(), p = r.main
  await onboard(r, 'larpers')
  await act(p, { type: 'task.add', task: { title: 'Write essay', minutes: 60, day: key(), start: null } })
  await act(p, { type: 'task.add', task: { title: 'Old thing', minutes: 20, day: key(-2) } })
  await p.getByRole('button', { name: 'Just 2 minutes' }).click()
  await expect(p.getByText('1:5', { exact: false }).first()).toBeVisible()
  expect((await state(p)).focus).toMatchObject({ kind: 'tiny', minutes: 2 })
  await p.getByRole('button', { name: 'Done', exact: true }).click()
  await expect.poll(async () => (await state(p)).tasks.find(t => t.title === 'Write essay')!.doneAt).not.toBeNull()
  await p.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(async () => (await state(p)).tasks.find(t => t.title === 'Write essay')!.doneAt).toBeNull()
  await p.getByRole('button', { name: 'Bring to today' }).click()
  await expect.poll(async () => (await state(p)).tasks.find(t => t.title === 'Old thing')!.day).toBe(key())
  await nav(p, 'Tasks')
  await p.getByRole('button', { name: 'Old thing' }).click()
  const d = p.getByRole('dialog')
  await d.getByLabel('Task name').fill('Renamed thing')
  await d.getByLabel('Smallest first step').fill('Open it')
  await d.getByLabel('Add to checklist').fill('Step one'); await d.getByLabel('Add to checklist').press('Enter')
  await d.getByLabel('Notes').fill('See https://example.com/a for more')
  await p.keyboard.press('Escape')
  await expect(d).toBeHidden()
  // Closing at once must still save the last thing typed.
  await expect.poll(async () => (await state(p)).tasks.find(t => t.title === 'Renamed thing')).toMatchObject({ firstStep: 'Open it', notes: 'See https://example.com/a for more', checklist: [{ text: 'Step one', done: false }] })
  expect(r.errors).toEqual([])
  await r.close()
})

test('planner: drag, resize, keyboard, and the weekly routine stays separate', async () => {
  const r = await launch(), p = r.main
  await onboard(r, 'nerds')
  await act(p, { type: 'block.save', day: key(), block: { id: 'probe', title: 'Probe', kind: 'work', start: 180, length: 60, flexible: true } })
  await nav(p, 'Planner')
  const find = async () => { const s = await state(p); return s.days[key()]!.find(b => b.id === 'probe')! }
  const el = p.getByRole('button', { name: /^Probe,/ })
  await el.scrollIntoViewIfNeeded()
  const b = (await el.boundingBox())!
  await p.mouse.move(b.x + 40, b.y + 10); await p.mouse.down(); await p.mouse.move(b.x + 40, b.y + 50, { steps: 5 }); await p.mouse.move(b.x + 40, b.y + 88, { steps: 5 }); await p.mouse.up()
  await expect.poll(async () => (await find()).start).toBe(240)
  const c = (await el.boundingBox())!
  await p.mouse.move(c.x + 40, c.y + c.height - 3); await p.mouse.down(); await p.mouse.move(c.x + 40, c.y + c.height + 36, { steps: 6 }); await p.mouse.up()
  await expect.poll(async () => (await find()).length).toBe(90)
  await el.focus(); await p.keyboard.press('ArrowUp')
  await expect.poll(async () => (await find()).start).toBe(235)
  expect((await state(p)).routine.some(x => x.id === 'probe')).toBe(false)
  await el.click()
  await p.getByRole('dialog').getByLabel('Name').fill('Renamed'); await p.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(p.getByRole('button', { name: /^Renamed,/ })).toBeVisible()
  await p.getByRole('button', { name: 'Reset this day to the routine' }).click()
  await expect(p.getByRole('button', { name: /^Renamed,/ })).toHaveCount(0)
  await p.getByRole('button', { name: 'Weekly routine' }).click()
  await expect(p.getByRole('heading', { name: 'Weekly routine' })).toBeVisible()
  expect(r.errors).toEqual([])
  await r.close()
})

test('workout: log a session and see the record', async () => {
  const r = await launch(), p = r.main
  await onboard(r, 'larpers')
  await nav(p, 'Workout')
  await p.getByRole('button', { name: 'Start this one' }).first().click()
  await p.getByLabel('Bench press set 1 weight').fill('62.5'); await p.getByLabel('Bench press set 1 reps').fill('8')
  await p.getByLabel('Bench press set 1 done').check()
  await expect(p.getByRole('timer')).toBeVisible()
  await p.getByRole('button', { name: 'Finish' }).click()
  await p.getByRole('button', { name: 'Progress' }).click()
  await expect(p.getByText('62.5 kg × 8')).toBeVisible()
  const s = await state(p)
  expect(s.sessions[0]!.finishedAt).not.toBeNull()
  // Next time starts from what was really lifted
  await act(p, { type: 'session.start', workoutId: s.sessions[0]!.workoutId })
  expect((await state(p)).sessions[0]!.entries[0]!.sets[0]).toMatchObject({ weight: 62.5, reps: 8, done: false })
  expect(r.errors).toEqual([])
  await r.close()
})

test('journal: private on disk, private from other windows, and locked by passcode', async () => {
  let r = await launch()
  const secret = 'the otter said nothing about the lighthouse'
  await onboard(r, 'nerds', true)
  await nav(r.main, 'Journal')
  await r.main.getByLabel('Journal entry').fill(secret)
  await r.main.getByRole('button', { name: 'Good', exact: true }).click()
  await expect.poll(async () => (await state(r.main)).journal[0]).toMatchObject({ text: secret, mood: 'good' })
  const m = await r.page('mascot')
  expect(JSON.stringify(await state(m))).not.toContain('otter')
  await m.evaluate(() => window.mascot.command({ type: 'panel.toggle' }))
  expect(JSON.stringify(await state(await r.page('panel')))).not.toContain('otter')
  expect(await r.main.evaluate(() => window.mascot.command({ type: 'journal.passcode', current: '', next: 'hunter2' }))).toMatchObject({ ok: true })
  await r.close()
  for (const f of readdirSync(r.dir).filter(f => /^(state|vault)/.test(f))) expect(readFileSync(join(r.dir, f)).includes('otter'), f).toBe(false)
  r = await launch(r.dir)
  expect((await state(r.main)).journal).toEqual([])
  await nav(r.main, 'Journal')
  await r.main.getByLabel('Passcode').fill('wrong'); await r.main.getByRole('button', { name: 'Unlock' }).click()
  await expect(r.main.getByRole('alert')).toContainText('not right')
  expect(await act(r.main, { type: 'journal.remove', id: 'x' })).toMatchObject({ ok: false })
  await r.main.getByLabel('Passcode').fill('hunter2'); await r.main.getByRole('button', { name: 'Unlock' }).click()
  await expect(r.main.getByLabel('Journal entry')).toHaveValue(secret)
  // Locking in the middle of a word keeps the word
  await r.main.getByLabel('Journal entry').fill(`${secret} at all`)
  await r.main.getByRole('button', { name: 'Lock' }).click()
  await r.main.getByLabel('Passcode').fill('hunter2'); await r.main.getByRole('button', { name: 'Unlock' }).click()
  await expect(r.main.getByLabel('Journal entry')).toHaveValue(`${secret} at all`)
  // Guessing is slowed down
  await r.main.evaluate(() => window.mascot.command({ type: 'journal.lock' }))
  for (let i = 0; i < 5; i++) await r.main.evaluate(() => window.mascot.command({ type: 'journal.unlock', passcode: 'nope' }))
  expect((await r.main.evaluate(() => window.mascot.command({ type: 'journal.unlock', passcode: 'hunter2' }))).message).toContain('Too many tries')
  await r.close()
})

test('notes, calculator and focus timer', async () => {
  const r = await launch(), p = r.main
  await onboard(r, 'larpers')
  await nav(p, 'Utilities')
  await p.getByRole('button', { name: 'Notes', exact: true }).click()
  await p.getByLabel('New note').fill('<img src=x onerror=alert(1)> & buy milk'); await p.getByRole('button', { name: 'Save note' }).click()
  await expect(p.getByLabel('Note', { exact: true })).toHaveValue('<img src=x onerror=alert(1)> & buy milk')
  // Deleting right after typing must not bring the note back when the draft would have saved.
  await p.getByLabel('Note', { exact: true }).fill('changed and then deleted')
  await p.getByRole('button', { name: 'Delete note' }).click(); await p.waitForTimeout(900)
  expect((await state(p)).notes).toEqual([])
  await p.getByRole('button', { name: 'Calculator' }).click()
  await p.getByLabel('Calculate').fill('18% of 2,400'); await expect(p.getByText('432', { exact: true })).toBeVisible()
  await p.getByRole('button', { name: 'Focus', exact: true }).click()
  await p.getByRole('button', { name: 'Start', exact: true }).click(); await expect(p.getByRole('timer')).toHaveText(/^2[45]:/)
  await p.getByRole('button', { name: 'Pause' }).click(); await expect(p.getByRole('button', { name: 'Resume' })).toBeVisible()
  await p.getByRole('button', { name: 'End', exact: true }).click(); expect((await state(p)).focus).toBeNull()
  expect(r.errors).toEqual([])
  await r.close()
})

test('typing right up to the moment of quitting is saved, and one bad item does not cost the rest', async () => {
  let r = await launch()
  await onboard(r, 'nerds')
  await nav(r.main, 'Journal')
  await r.main.getByLabel('Journal entry').fill('last words')
  await r.close()
  const f = join(r.dir, 'state.json'), s = JSON.parse(readFileSync(f, 'utf8')) as { workouts: Array<{ name: unknown }> }
  s.workouts[0]!.name = 42
  writeFileSync(f, JSON.stringify(s))
  r = await launch(r.dir)
  const t = await state(r.main)
  expect(t.journal[0]!.text).toBe('last words')
  expect(t.workouts).toHaveLength(3)
  expect(t.settings.name).toBe('Sam')
  await r.close()
})

test('closing the day sends everything somewhere and sets up tomorrow', async () => {
  const r = await launch(), p = r.main
  await onboard(r, 'larpers')
  for (const title of ['Done one', 'Later one', 'Someday one']) await act(p, { type: 'task.add', task: { title } })
  const id = async (t: string) => (await state(p)).tasks.find(x => x.title === t)!
  await act(p, { type: 'task.done', id: (await id('Done one')).id, done: true })
  await p.getByRole('button', { name: 'Close the day' }).click()
  const d = p.getByRole('dialog'); await expect(d.getByText('That happened.', { exact: false })).toBeVisible()
  await d.getByRole('listitem').filter({ hasText: 'Later one' }).getByRole('button', { name: 'Tomorrow' }).click()
  await d.getByRole('listitem').filter({ hasText: 'Someday one' }).getByRole('button', { name: 'Someday', exact: true }).click()
  await d.getByLabel('The one thing tomorrow starts with').fill('Call the bank'); await d.getByLabel(/One line about today/).fill('Good, in the end')
  await d.getByRole('button', { name: 'Day closed' }).click(); await expect(d).toBeHidden()
  expect((await id('Later one')).day).toBe(key(1)); expect((await id('Someday one')).day).toBeNull()
  expect(await id('Call the bank')).toMatchObject({ day: key(1), top: true }); expect((await state(p)).journal[0]!.text).toBe('Good, in the end')
  expect(r.errors).toEqual([])
  await r.close()
})

test('a damaged file never loses the plan or stops the app', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'stoic-test-'))
  let r = await launch(dir)
  await onboard(r, 'nerds')
  await act(r.main, { type: 'task.add', task: { title: 'Survivor' } })
  await r.close()
  writeFileSync(join(dir, `state.${key(-1)}.json`), readFileSync(join(dir, 'state.json')))
  for (const bad of ['', '{', '{"version":1}', '\u0000\u0000\u0000', '[]', 'null']) {
    writeFileSync(join(dir, 'state.json'), bad)
    r = await launch(dir)
    await r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)
    expect((await state(r.main)).tasks.some(t => t.title === 'Survivor'), JSON.stringify(bad)).toBe(true)
    await expect(r.main.getByRole('alert')).toContainText('last good backup')
    await r.close()
  }
  expect(readdirSync(dir).filter(f => f.includes('unreadable')).length).toBeGreaterThan(0)
  r = await launch(dir); expect((await state(r.main)).tasks.some(t => t.title === 'Survivor')).toBe(true); await r.close()
  writeFileSync(join(dir, 'vault.bin'), 'garbage')
  r = await launch(dir)
  await expect(r.main.getByRole('navigation')).toBeVisible()
  expect(readdirSync(dir).some(f => f.startsWith('vault.bin.unreadable'))).toBe(true)
  await r.close()
  expect(existsSync(join(dir, 'state.json'))).toBe(true)
})
