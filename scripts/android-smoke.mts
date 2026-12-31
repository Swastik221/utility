// Installs the app on a running Android device or emulator and uses it the way a person would. Usage: node scripts/android-smoke.mts <apk> <folder for pictures>
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { _android as android } from '@playwright/test'
const [apk = '', out = 'android-shots', small = ''] = process.argv.slice(2), PKG = 'app.stoic.planner'
mkdirSync(out, { recursive: true })
const raw = (...a: string[]) => execFileSync('adb', a, { maxBuffer: 1 << 28, timeout: 90_000 })
const sh = (...a: string[]) => raw('shell', ...a).toString()
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
const until = async (what: string, f: () => boolean | Promise<boolean>, ms = 25_000) => { const end = Date.now() + ms; for (;;) { try { if (await f()) { console.log('ok  ', what); return } } catch { /* not yet */ } if (Date.now() > end) { throw new Error(`Timed out: ${what}`) } await wait(400) } }
let n = 0, last = 'start'
const shot = (name: string) => { last = name; console.log('shot', name); writeFileSync(`${out}/${String(++n).padStart(2, '0')}-${name}.png`, raw('exec-out', 'screencap', '-p')) }
/** Where Stoic's floating windows are, from the window manager itself. */
const windows = () => { const l = [...sh('dumpsys', 'window', 'windows').matchAll(/Window #\d+ Window\{[^}]*? Stoic\}:([\s\S]*?)(?=\n {2}Window #|\n\n)/g)]; return l.map(m => /(?:frame|mFrame)=\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/.exec(m[1]!)).filter(m => m !== null).map(m => { const [x, y, r, b] = m.slice(1).map(Number) as [number, number, number, number]; return { x, y, w: r - x, h: b - y } }) }
const body = () => windows().sort((a, b) => a.w * a.h - b.w * b.h)[0]!
const tap = (x: number, y: number) => sh('input', 'tap', String(Math.round(x)), String(Math.round(y)))
const home = async () => { sh('input', 'keyevent', 'KEYCODE_HOME'); await wait(1500) }
const diary = () => sh('logcat', '-d').split('\n').filter(l => /Stoic|Capacitor|AndroidRuntime|MascotService|app\.stoic\.planner|CONSOLE/.test(l) && !/chatty|PackageManager|dex2oat|ziparchive/i.test(l)).slice(-90).map(l => l.slice(0, 260)).join('\n')
process.on('uncaughtException', e => { console.error('STOPPED after', last, '\n', e.message); try { shot('failed') } catch { /* no picture */ } try { console.error(sh('dumpsys', 'activity', 'services', PKG).slice(0, 1200)); console.error(diary()) } catch { /* no log */ } process.exit(1) })
// Nothing here may hang for ever: say where it stopped, and stop
setTimeout(() => { console.error('Stopped after 9 minutes, last step:', last); try { shot('stuck') } catch { /* no picture */ } process.exit(1) }, 9 * 60_000).unref()
const [device] = await android.devices()
if (!device) throw new Error('No Android device')
device.setDefaultTimeout(30_000)
const d = Number(/(\d+)\s*$/.exec(sh('wm', 'density').trim())![1]) / 160
console.log('Android', sh('getprop', 'ro.build.version.release').trim(), sh('wm', 'size').trim(), 'density', d, 'webview', /versionName=([\d.]+)/.exec(sh('dumpsys', 'package', 'com.google.android.webview'))?.[1])
sh('settings', 'put', 'global', 'hide_error_dialogs', '1'); sh('settings', 'put', 'system', 'screen_off_timeout', '1800000'); sh('am', 'broadcast', '-a', 'android.intent.action.CLOSE_SYSTEM_DIALOGS')
raw('install', '-r', apk); sh('pm', 'grant', PKG, 'android.permission.POST_NOTIFICATIONS')
// Installing with every permission also allows floating over other apps, which a real person has to allow themselves
sh('appops', 'set', PKG, 'SYSTEM_ALERT_WINDOW', 'deny')
sh('settings', 'put', 'global', 'heads_up_notifications_enabled', '1')
/** Finds the page inside the running app. A page from before a restart may linger for a moment, so it has to answer first. */
const page = async () => {
  for (let i = 0; i < 20; i++) {
    const p = await Promise.race([(async () => { const v = await device.webView({ pkg: PKG }); const q = await v.page(); await q.evaluate(() => document.readyState); return q })().catch(() => null), wait(6000).then(() => null)])
    if (p) { p.setDefaultTimeout(20_000); return p }
    await wait(800)
  }
  throw new Error('The page inside the app never answered')
}

sh('am', 'start', '-W', '-n', `${PKG}/.MainActivity`)
let p = await page()
await p.getByRole('button', { name: /LARPERS/ }).waitFor(); await wait(1500); shot('worlds')
await p.getByRole('button', { name: /LARPERS/ }).click(); await wait(600); shot('setup')
await p.getByRole('button', { name: 'Next' }).click(); await wait(600)
await p.getByRole('button', { name: 'Bring them to my screen' }).click()
await p.getByText('Android asks for your permission').waitFor(); await wait(500); shot('permission')
sh('appops', 'set', PKG, 'SYSTEM_ALERT_WINDOW', 'allow')
await p.getByRole('button', { name: 'Open the setting' }).click(); await wait(2500); shot('system-setting')
sh('input', 'keyevent', 'KEYCODE_BACK')
await until('the mascot goes out once allowed', () => windows().length === 1)
await wait(1200); shot('out-over-stoic')
await p.getByLabel('Add or ask').fill('Write the intro for 30 min'); await p.getByRole('button', { name: 'Go' }).click(); await p.getByRole('button', { name: 'Write the intro' }).first().waitFor()
await wait(1200)

await home(); shot('over-the-home-screen')
let b = body(); console.log('mascot at', b)
tap(b.x + b.w / 2, b.y + b.h / 2)
await until('tapping opens the ring', () => windows().length === 2); await wait(2200); shot('ring')
const inward = b.x > 300 ? -1 : 1, size = 94 * d
tap(b.x + b.w / 2 + inward * (size / 2 + 66 * d), b.y + size * 0.56)
await until('the ring closes after a choice', () => windows().length <= 2 && !windows().some(w => w.h > 1200 && w.w > 700)); await wait(700); shot('timer-started')
await until('the running timer is in the notification bar', () => /pkg=app\.stoic\.planner[\s\S]{0,4000}(?:Timer running|android\.showChronometer=Boolean \(true\))/.test(sh('dumpsys', 'notification', '--noredact')))
sh('am', 'start', '-n', `${PKG}/.MainActivity`)
p = await page(); await p.getByRole('button', { name: 'Pause' }).waitFor(); console.log('ok   the app knows about a timer started outside it'); await wait(800); shot('app-with-timer')

// A short timer ends while another screen is in front: the mascot says so
await p.evaluate(async () => { const m = (window as unknown as { mascot: { act: (a: unknown) => Promise<unknown> } }).mascot; await m.act({ type: 'focus.stop' }); await m.act({ type: 'focus.start', kind: 'focus', minutes: 0.2, taskId: null }) })
await wait(1200); await home(); await until('the mascot speaks when the timer ends', () => windows().length === 2, 20_000); await wait(700); shot('timer-ended')

// Dragged home
b = body()
// The picture itself knows how large the screen is and which way it is turned
const png = raw('exec-out', 'screencap', '-p'), SW = png.readUInt32BE(16), SH = png.readUInt32BE(20)
sh('input', 'swipe', String(Math.round(b.x + b.w / 2)), String(Math.round(b.y + b.h / 3)), String(Math.round(SW / 2)), String(Math.round(SH - 70 * d)), '900')
await until('dragging to the bottom sends them home', () => windows().length === 0)

// With the mascot home and the app killed, a timer still ends on time
sh('am', 'start', '-n', `${PKG}/.MainActivity`); p = await page()
await until('the app agrees they are home', async () => (await p.evaluate(async () => (await (window as unknown as { mascot: { state: () => Promise<{ settings: { mascotOut: boolean } }> } }).mascot.state()).settings.mascotOut)) === false)
await p.evaluate(async () => { await (window as unknown as { mascot: { act: (a: unknown) => Promise<unknown> } }).mascot.act({ type: 'focus.start', kind: 'focus', minutes: 0.35, taskId: null }) })
await wait(1500); await home(); await wait(1500); sh('am', 'kill', PKG); await wait(1200)
console.log('process after kill:', JSON.stringify(sh('sh', '-c', `'pidof ${PKG} || true'`).trim()))
await until('a reminder arrives after the app was killed', () => /channel=timers/.test(sh('dumpsys', 'notification', '--noredact')), 40_000); shot('notification'); sh('cmd', 'statusbar', 'expand-notifications'); await wait(1500); shot('notification-open'); sh('cmd', 'statusbar', 'collapse')

// Shared from another app
sh('am', 'start', '-a', 'android.intent.action.SEND', '-t', 'text/plain', '--es', 'android.intent.extra.TEXT', "'An idea from the browser'", '-n', `${PKG}/.MainActivity`)
await wait(3000); p = await page()
await until('shared text becomes a note', async () => (await p.evaluate(async () => (await (window as unknown as { mascot: { state: () => Promise<{ notes: Array<{ text: string }> }> } }).mascot.state()).notes.some(n => n.text.includes('An idea from the browser')))))

// Everything survives, encrypted where it should be
await p.evaluate(async () => { const m = (window as unknown as { mascot: { act: (a: unknown) => Promise<unknown> } }).mascot; await m.act({ type: 'journal.save', entry: { id: 'j1', day: '2026-01-02', text: 'secret-sentence-in-the-journal', mood: null, tags: [], favorite: false, updatedAt: 0 } }) })
await until('the journal is on disk', () => sh('run-as', PKG, 'ls', 'files/stoic').split('\n').some(l => l.trim() === 'vault'))
sh('am', 'force-stop', PKG)
const files = sh('run-as', PKG, 'sh', '-c', `'cd files/stoic && ls && (grep -l secret-sentence * || true)'`); console.log(files.trim().replaceAll('\n', ' '))
if (/^(?:vault|state)$/m.test(files.split('vault.key').at(-1) ?? '') && files.split('\n').filter(l => l === 'vault').length > 1) throw new Error('The journal is readable on disk')
sh('am', 'start', '-W', '-n', `${PKG}/.MainActivity`); p = await page()
await until('the journal opens again after a restart', async () => (await p.evaluate(async () => (await (window as unknown as { mascot: { state: () => Promise<{ journal: Array<{ text: string }>; tasks: unknown[] }> } }).mascot.state()).journal.some(j => j.text.includes('secret-sentence')))))
const crash = sh('logcat', '-d', '-b', 'crash'); if (crash.includes(PKG)) { console.error(crash.slice(-4000)); throw new Error('It crashed along the way') }
const errors = sh('logcat', '-d').split('\n').filter(l => /Capacitor\/Console.*(?:Error|unhandled)/i.test(l)); if (errors.length) console.log('page errors:\n' + errors.slice(0, 10).join('\n'))
for (const [name, tab] of [['planner', 'Planner'], ['tasks', 'Tasks'], ['journal', 'Journal']] as const) { await p.getByRole('navigation').getByRole('button', { name: tab, exact: true }).first().click(); await wait(700); shot(name) }
await p.evaluate(async () => { await (window as unknown as { mascot: { act: (a: unknown) => Promise<unknown> } }).mascot.act({ type: 'settings.patch', patch: { theme: 'nerds', mascot: 'inky', mascotOut: true } }) })
await until('Inky comes out', () => windows().length === 1); await wait(1500); await p.getByRole('navigation').getByRole('button', { name: 'Today', exact: true }).first().click(); await wait(900); shot('nerds'); await home(); b = body(); tap(b.x + b.w / 2, b.y + b.h / 2); await wait(1500); shot('nerds-ring')
// Over an ordinary app, for the landing page
tap(20 * d, 300 * d); await wait(800); sh('am', 'start', '-a', 'android.settings.SETTINGS'); await wait(3500); b = body(); tap(b.x + b.w / 2, b.y + b.h / 2); await wait(2500); shot('over-settings')
await device.close(); raw('uninstall', PKG)
if (small) {
  // The slimmed-down build people really install cannot be driven from here, so check that it opens, draws its first page, and does not crash
  raw('install', '-r', small); sh('logcat', '-c'); sh('am', 'start', '-W', '-n', `${PKG}/.MainActivity`)
  // An empty screen makes a tiny picture, and the first page a very detailed one
  await until('the release build opens and draws', () => raw('exec-out', 'screencap', '-p').length > 150_000 && /mCurrentFocus=.*app\.stoic\.planner/.test(sh('dumpsys', 'window')), 60_000); shot('release-build')
  if (sh('logcat', '-d', '-b', 'crash').includes(PKG)) throw new Error('The release build crashed'); raw('uninstall', PKG)
}
console.log('All good.'); process.exit(0)
