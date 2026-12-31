import { expect, test } from '@playwright/test'
import { resolve } from 'node:path'
import { act, launch, nav, onboard, state } from './app'

test('stays light while the mascot rests', async () => {
  const r = await launch()
  await onboard(r, 'larpers', true)
  await r.page('mascot')
  await r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(x => x.webContents.getURL().includes('/main.html'))!.close())
  await r.main.waitForTimeout(3000)
  const read = () => r.app.evaluate(({ app }) => app.getAppMetrics().map(m => ({ type: m.type, cpu: m.cpu.percentCPUUsage, mb: Math.round(m.memory.workingSetSize / 1024) })))
  await read(); await r.main.waitForTimeout(10_000)
  const m = await read(), cpu = m.reduce((n, x) => n + x.cpu, 0)
  console.log(`resting: ${cpu.toFixed(1)}% CPU, ${m.reduce((n, x) => n + x.mb, 0)} MB in ${m.length} processes`, JSON.stringify(m))
  expect(cpu).toBeLessThan(process.env.CI ? 60 : 12)
  await r.close()
})

test('a hostile calendar cannot freeze or crash the app', async () => {
  const r = await launch()
  await onboard(r, 'nerds')
  const file = resolve('out/main/calendar-worker.js')
  const run = (rule: string) => r.app.evaluate(({ utilityProcess }, { file, rule }) => new Promise<string>(done => {
    const text = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:a\r\nDTSTART:20260105T100000Z\r\nDTEND:20260105T110000Z\r\nRRULE:${rule}\r\nSUMMARY:X\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`
    const c = utilityProcess.fork(file, [], { execArgv: ['--max-old-space-size=192'], stdio: 'ignore' })
    const t = setTimeout(() => { c.kill(); done('stopped') }, 3000)
    c.once('message', (m: { meetings?: unknown[] }) => { clearTimeout(t); c.kill(); done(`read ${m.meetings?.length}`) })
    c.postMessage({ text, from: Date.UTC(2026, 0, 5), to: Date.UTC(2026, 0, 8) })
  }), { file, rule })
  expect(await run('FREQ=DAILY')).toBe('read 3')
  const bomb = run('FREQ=DAILY;BYMONTH=2;BYMONTHDAY=30')
  // The app keeps answering while the reader is stuck
  const t = Date.now(); await act(r.main, { type: 'task.add', task: { title: 'Still here' } }); expect(Date.now() - t).toBeLessThan(1000)
  expect(await bomb).toBe('stopped')
  expect((await state(r.main)).tasks).toHaveLength(1)
  await r.close()
})

// These touch the real clipboard and screen, so they only run on the build machines.
test.describe('on a build machine', () => {
  test.skip(!process.env.CI, 'uses the real clipboard and screen')
  test('remembers copied text, skips secrets, and stops when switched off', async () => {
    const r = await launch(), copy = async (t: string) => { await r.app.evaluate(({ clipboard }, x) => clipboard.writeText(x), t); await r.main.waitForTimeout(1500) }
    await onboard(r, 'nerds')
    await copy('before'); expect((await state(r.main)).clips).toEqual([])
    await act(r.main, { type: 'settings.patch', patch: { clipboard: { enabled: true, keepDays: 7 } } }); await r.main.waitForTimeout(300)
    await copy('a useful sentence'); await copy('4242 4242 4242 4242'); await copy('another one')
    expect((await state(r.main)).clips.map(c => c.text)).toEqual(['another one', 'a useful sentence'])
    await act(r.main, { type: 'settings.patch', patch: { clipboard: { enabled: false, keepDays: 7 } } }); await copy('after')
    expect((await state(r.main)).clips).toHaveLength(2)
    await r.close()
  })
  test('takes a screenshot of the screen and of a chosen area', async () => {
    const r = await launch()
    await onboard(r, 'nerds')
    const whole = await r.main.evaluate(() => window.mascot.command({ type: 'capture', mode: 'screen' }))
    test.skip(!whole.ok && process.platform === 'darwin', 'this Mac does not allow screen recording')
    expect(whole).toMatchObject({ ok: true })
    void r.main.evaluate(() => window.mascot.command({ type: 'capture', mode: 'area' }))
    const c = await r.page('capture'); await c.getByTestId('area').waitFor()
    await c.mouse.move(100, 100); await c.mouse.down(); await c.mouse.move(300, 220, { steps: 4 }); await c.mouse.up()
    await expect.poll(async () => (await state(r.main)).shots.length).toBe(2)
    const s = (await state(r.main)).shots[0]!
    expect(Math.abs(s.width / s.height - 200 / 120)).toBeLessThan(0.05)
    await nav(r.main, 'Utilities'); await r.main.getByRole('button', { name: /Screenshot 2/ }).click()
    await expect(r.main.getByRole('dialog').getByRole('img')).toBeVisible()
    void r.main.evaluate(() => window.mascot.command({ type: 'capture', mode: 'area' })); const d = await r.page('capture'); await d.getByTestId('area').waitFor(); await d.keyboard.press('Escape').catch(() => undefined /* the window closes on key down */)
    await expect.poll(() => r.app.windows().some(w => w.url().includes('/capture.html'))).toBe(false)
    expect((await state(r.main)).shots).toHaveLength(2)
    await r.close()
  })
  test('connects a real Google calendar end to end', async () => {
    const r = await launch()
    await onboard(r, 'nerds')
    const ok = await r.main.evaluate(() => window.mascot.command({ type: 'calendar.connect', url: 'https://calendar.google.com/calendar/ical/en.usa%23holiday%40group.v.calendar.google.com/public/basic.ics' }))
    expect(ok).toMatchObject({ ok: true })
    const s = await state(r.main)
    expect(s.calendar).toMatchObject({ connected: true, host: 'calendar.google.com', error: null })
    expect(JSON.stringify(s)).not.toContain('basic.ics')
    expect(await r.main.evaluate(() => window.mascot.command({ type: 'calendar.connect', url: 'https://example.com/' }))).toMatchObject({ ok: false })
    expect((await state(r.main)).calendar.connected).toBe(true)
    await r.close()
  })
  test('global shortcuts are claimed', async () => {
    const r = await launch()
    await onboard(r, 'nerds')
    expect(await r.app.evaluate(({ globalShortcut }) => globalShortcut.isRegistered('CommandOrControl+Shift+Space'))).toBe(true)
    await act(r.main, { type: 'settings.patch', patch: { shortcuts: { quick: '', screenshot: 'CommandOrControl+Shift+9', note: '', focus: '', mascot: 'nonsense+++' } } })
    await expect.poll(async () => (await state(r.main)).shortcutErrors).toEqual(['mascot'])
    await r.close()
  })
})
