import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { act, launch, nav, onboard, state } from './app'

test('windows cannot reach Node, the network, other files or other pages', async () => {
  const r = await launch(), p = r.main
  await onboard(r, 'nerds', true)
  const got = await p.evaluate(async () => {
    const g = globalThis as Record<string, unknown>
    const tryFetch = async (u: string) => { try { return (await fetch(u)).status } catch { return 'blocked' } }
    let evil: unknown = 'blocked'
    const s = document.createElement('script'); s.textContent = 'window.hacked = 1'; document.body.append(s)
    const h = document.createElement('div'); h.innerHTML = '<img src="data:,x" onerror="window.hacked = 2">'; document.body.append(h)
    await new Promise(d => setTimeout(d, 200))
    evil = g.hacked ?? 'blocked'
    const img = (u: string) => new Promise(done => { const i = new Image(); i.onload = () => done('loaded'); i.onerror = () => done('blocked'); i.src = u })
    return {
      node: [typeof g.require, typeof g.process, typeof g.Buffer, typeof g.ipcRenderer], opened: window.open('https://example.com') === null, evil,
      web: await tryFetch('https://example.com'), file: await tryFetch('file:///etc/hosts'),
      up: await Promise.all(['/../../package.json', '/%2e%2e/%2e%2e/package.json', '/media/shots/..%2f..%2fstate.json', '/media/images/../state.json', '/..%5c..%5cpackage.json'].map(tryFetch)),
      remote: await img('https://example.com/a.png'), keys: Object.keys(window.mascot).sort()
    }
  })
  expect(got.node).toEqual(['undefined', 'undefined', 'undefined', 'undefined'])
  expect(got.opened).toBe(true)
  expect(got.evil).toBe('blocked')
  expect([got.web, got.file, got.remote]).toEqual(['blocked', 'blocked', 'blocked'])
  for (const x of got.up) expect(['blocked', 404]).toContain(x)
  expect(got.keys).toEqual(['act', 'begin', 'capture', 'command', 'onFlush', 'onLook', 'onNudge', 'onPage', 'onReact', 'onState', 'role', 'say', 'state'])
  const url = p.url()
  await p.evaluate(() => { location.href = 'https://example.com' }).catch(() => undefined)
  await p.waitForTimeout(400)
  expect(p.url()).toBe(url)
  const flags = await r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map(w => { const x = (w.webContents as unknown as { getLastWebPreferences(): Record<string, unknown> }).getLastWebPreferences(); return [x.sandbox, x.contextIsolation, x.nodeIntegration, x.webSecurity] }))
  for (const f of flags) expect(f).toEqual([true, true, false, true])
  await r.close()
})

test('bad or forbidden requests are refused', async () => {
  const r = await launch(), p = r.main
  await onboard(r, 'nerds', true)
  const before = await state(p)
  for (const a of [null, 1, 'x', {}, { type: 'nope' }, { type: 'task.add', task: { title: '' } }, { type: 'task.add', task: { title: 'x'.repeat(5000) } }, { type: 'settings.patch', patch: { customFace: '../../x.png' } }, { type: 'settings.patch', patch: { waterEvery: 0 } }, { type: 'shot.add', shot: {} }, { type: 'task.add', task: { title: 'x', __proto__: null, extra: 1 } }]) expect((await act(p, a)).ok, JSON.stringify(a)).toBe(false)
  expect((await state(p)).tasks).toEqual(before.tasks)
  const m = await r.page('mascot')
  expect(await act(m, { type: 'task.add', task: { title: 'x' } })).toEqual({ ok: false })
  for (const c of [{ type: 'data.erase' }, { type: 'data.export' }, { type: 'journal.unlock', passcode: '' }, { type: 'calendar.connect', url: 'https://a.com/b.ics' }]) expect(await m.evaluate(x => window.mascot.command(x as never), c)).toEqual({ ok: false })
  await m.evaluate(() => window.mascot.command({ type: 'panel.toggle' }))
  const c = await r.page('panel')
  expect(await act(c, { type: 'settings.patch', patch: { theme: 'larpers' } })).toEqual({ ok: false })
  expect(await act(c, { type: 'journal.save', entry: { id: 'a', day: '2026-01-01', text: 'x', mood: null, tags: [], favorite: false, updatedAt: 0 } })).toEqual({ ok: false })
  for (const url of ['http://example.com/a.ics', 'https://localhost/a.ics', 'https://127.0.0.1/a.ics', 'https://[::1]/a.ics', 'https://192.168.1.1/a', 'https://user:pw@example.com/a', 'file:///etc/passwd', 'javascript:alert(1)', 'https://example.com:8443/a', 'https://printer.local/a']) expect((await p.evaluate(u => window.mascot.command({ type: 'calendar.connect', url: u }), url)).ok, url).toBe(false)
  await r.close()
})

for (const theme of ['larpers', 'nerds'] as const) test(`every page is accessible in ${theme}`, async () => {
  const r = await launch(), p = r.main
  const check = async (name: string, page = p) => {
    const { violations } = await new AxeBuilder({ page }).setLegacyMode().withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
    expect.soft(violations.map(v => `${name}: ${v.id} ${v.nodes.slice(0, 3).map(n => `${n.target.join(' ')} ${n.failureSummary?.split('\n')[1]?.trim()}`).join(' | ')}`)).toEqual([])
  }
  await onboard(r, theme, true)
  for (const task of [{ title: 'One', top: true }, { title: 'Two', start: 600, priority: 'high' }]) await act(p, { type: 'task.add', task })
  await act(p, { type: 'task.done', id: (await state(p)).tasks[1]!.id, done: true })
  await check('today')
  for (const n of ['Planner', 'Tasks', 'Workout', 'Journal', 'Utilities', 'Mascot', 'Settings']) { await nav(p, n); await p.waitForTimeout(250); await check(n) }
  await nav(p, 'Tasks'); await p.getByRole('button', { name: 'One', exact: true }).click(); await check('task sheet'); await p.keyboard.press('Escape')
  const m = await r.page('mascot'); await m.evaluate(() => window.mascot.command({ type: 'panel.toggle' })); const c = await r.page('panel'); await c.waitForTimeout(400); await check('panel', c)
  await r.close()
})
