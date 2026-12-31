// Starts the packaged app exactly as a customer would get it, drives it, and fails loudly if anything is wrong.
import { chromium } from '@playwright/test'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { getCurrentFuseWire, FuseState, FuseV1Options as F } from '@electron/fuses'

const mac = process.platform === 'darwin'
const exe = process.argv[2] ?? (mac ? `release/mac${process.arch === 'arm64' ? '-arm64' : ''}/Stoic.app/Contents/MacOS/Stoic` : 'release/win-unpacked/Stoic.exe')
if (!existsSync(exe)) throw new Error(`missing ${exe}`)
const must = (ok, what) => { if (!ok) throw new Error(`failed: ${what}`); console.log(`ok   ${what}`) }
const fuses = await getCurrentFuseWire(exe)
for (const [f, want] of [[F.RunAsNode, FuseState.DISABLE], [F.EnableNodeOptionsEnvironmentVariable, FuseState.DISABLE], [F.EnableNodeCliInspectArguments, FuseState.DISABLE], [F.OnlyLoadAppFromAsar, FuseState.ENABLE], [F.EnableEmbeddedAsarIntegrityValidation, FuseState.ENABLE]]) must(fuses[f] === want, `fuse ${F[f]}`)

const dir = mkdtempSync(join(tmpdir(), 'stoic-smoke-')), port = 9300 + Math.floor(Math.random() * 500)
const go = () => spawn(exe, [`--user-data-dir=${dir}`, `--remote-debugging-port=${port}`, '--use-mock-keychain'], { stdio: 'inherit' })
const attach = async () => { for (let i = 0; i < 80; i++) { try { return await chromium.connectOverCDP(`http://127.0.0.1:${port}`) } catch { await new Promise(r => setTimeout(r, 250)) } } throw new Error('the app did not start') }
const page = async (b, role) => { for (let i = 0; i < 80; i++) { const p = b.contexts().flatMap(c => c.pages()).find(x => x.url() === `app://stoic/${role}.html`); if (p) return p; await new Promise(r => setTimeout(r, 250)) } throw new Error(`no ${role} window`) }
const shoot = file => {
  try {
    if (mac) execFileSync('screencapture', ['-x', file])
    else execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; [System.Drawing.Graphics]::FromImage($i).CopyFromScreen(0,0,0,0,$i.Size); $i.Save('${file}')`])
  } catch (e) { console.log('no desktop photo:', e.message) }
}
const stop = c => new Promise(done => { c.once('exit', done); c.kill(); setTimeout(() => c.kill('SIGKILL'), 5000) })

let child = go()
try {
  let b = await attach(), p = await page(b, 'main')
  await p.getByRole('button', { name: /LARPERS/ }).click()
  await p.getByRole('button', { name: 'Next' }).click()
  await p.getByRole('button', { name: 'Bring them to my screen' }).click()
  await p.getByRole('navigation').waitFor()
  must(true, 'first run works')
  const m = await page(b, 'mascot')
  await m.getByTestId('mascot').waitFor()
  must(true, 'the mascot is on the screen')
  must((await p.evaluate(() => window.mascot.say('add buy milk for 10 minutes'))).text.includes('Added'), 'typed requests work')
  must((await p.evaluate(() => window.mascot.command({ type: 'journal.passcode', current: '', next: 'smoke-test' }))).ok, 'the encrypted journal opens')
  await p.screenshot({ path: process.env.SMOKE_SHOT ?? join(dir, 'smoke.png') })
  await p.evaluate(() => window.mascot.act({ type: 'settings.patch', patch: { hideFromCapture: false } }))
  if (process.env.REAL_POINTER) {
    // The real mouse, on the real screen: proof that the see-through window lets clicks in and out in the right places
    const point = (x, y, click) => {
      if (mac) execFileSync('osascript', ['-l', 'JavaScript', '-e', `ObjC.import('CoreGraphics'); const p={x:${x},y:${y}}, e=t=>$.CGEventPost($.kCGHIDEventTap,$.CGEventCreateMouseEvent($(),t,p,0)); e($.kCGEventMouseMoved); ${click ? 'delay(0.15); e($.kCGEventLeftMouseDown); delay(0.06); e($.kCGEventLeftMouseUp);' : ''}`])
// mouse_event travels through the same input path as a physical mouse. SetCursorPos alone does not.
      else execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms; Add-Type -Name M -Namespace W -MemberDefinition '[DllImport("user32.dll")] public static extern void mouse_event(int f,int x,int y,int d,int e);'; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; function Glide($x,$y){ [W.M]::mouse_event(0x8001,[int]($x*65535/($b.Width-1)),[int]($y*65535/($b.Height-1)),0,0) }; Glide ${x - 6} ${y - 4}; Start-Sleep -m 80; Glide ${x} ${y}; ${click ? 'Start-Sleep -m 150; [W.M]::mouse_event(2,0,0,0,0); Start-Sleep -m 60; [W.M]::mouse_event(4,0,0,0,0);' : ''}`])
    }
    const go2 = async (x, y, click = false) => { point(Math.round(x), Math.round(y), click); await p.waitForTimeout(700) }
    const m = await page(b, 'mascot')
    const face = async () => m.evaluate(() => ({ x: screenX + innerWidth / 2, y: screenY + innerHeight * 0.55 }))
    const on = async (pg, sel) => pg.evaluate(q => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return { x: screenX + r.x + r.width / 2, y: screenY + r.y + r.height / 2 } }, sel)
    await p.evaluate(() => window.mascot.act({ type: 'settings.patch', patch: { wander: false, quiet: true } }))
    await p.evaluate(() => window.mascot.act({ type: 'focus.start', kind: 'focus', minutes: 25, taskId: null }))
    let f = await face(); await go2(f.x - 260, f.y - 300); await go2(f.x, f.y)
    const c = await page(b, 'panel').catch(() => null)
    const digits = c && await c.locator('.digits').textContent({ timeout: 4000 }).catch(() => null)
    if (!digits && mac) console.log('skip real pointer: this Mac does not allow it')
    else {
      must(/^2[45]:/.test(digits ?? ''), `hovering with the real mouse shows the timer (${digits})`)
      await go2(f.x, f.y, true)
      must(await c.locator('.spoke[data-show]').count() >= 5, 'a real click fans out the actions')
      const pause = await on(c, '[aria-label="Pause"]'); await go2(pause.x, pause.y, true)
      must((await p.evaluate(() => window.mascot.state())).focus?.pausedAt, 'a real click on an action works')
      if (process.env.RING_SHOT) { await go2(f.x, f.y); shoot(process.env.RING_SHOT) }
      await c.keyboard.press('Escape'); await p.waitForTimeout(500)
      must(await c.locator('.spoke').count() === 0, 'and it all goes away')
    }
    await p.evaluate(() => window.mascot.act({ type: 'focus.stop' }))
  }
  if (process.env.DESK_SHOT) {
    // A photo of the real desktop, to see that the mascot floats and its corners are see-through
    await p.evaluate(() => window.mascot.act({ type: 'settings.patch', patch: { hideFromCapture: false, mascotSize: 'large' } }))
    await p.waitForTimeout(800)
    await (await page(b, 'mascot')).evaluate(() => window.mascot.command({ type: 'panel.toggle' })); await p.waitForTimeout(1500)
    shoot(process.env.DESK_SHOT)
  }
  // Killed without warning, like a crash or a forced restart, as soon as the files are on disk
  for (let i = 0; i < 120 && !existsSync(join(dir, 'vault.bin')); i++) await p.waitForTimeout(250)
  await b.close(); await stop(child)
  must(JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')).tasks.length === 1, 'the plan was saved')
  must(readdirSync(dir).includes('vault.bin'), 'the journal file exists')
  child = go(); b = await attach(); p = await page(b, 'main')
  await p.getByRole('navigation').waitFor()
  const s = await p.evaluate(() => window.mascot.state())
  must(s.tasks[0]?.title === 'Buy milk' && s.journalLocked, 'everything is still there after a restart')
  await b.close()
} finally { await stop(child) }
