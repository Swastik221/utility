// Starts the packaged app exactly as a customer would get it, drives it, and fails loudly if anything is wrong.
import { chromium } from '@playwright/test'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { getCurrentFuseWire, FuseState, FuseV1Options as F } from '@electron/fuses'

const mac = process.platform === 'darwin'
const exe = process.argv[2] ?? (mac ? `release/mac${process.arch === 'arm64' ? '-arm64' : ''}/Stokewick.app/Contents/MacOS/Stokewick` : 'release/win-unpacked/Stokewick.exe')
if (!existsSync(exe)) throw new Error(`missing ${exe}`)
const must = (ok, what) => { if (!ok) throw new Error(`failed: ${what}`); console.log(`ok   ${what}`) }
const fuses = await getCurrentFuseWire(exe)
for (const [f, want] of [[F.RunAsNode, FuseState.DISABLE], [F.EnableNodeOptionsEnvironmentVariable, FuseState.DISABLE], [F.EnableNodeCliInspectArguments, FuseState.DISABLE], [F.OnlyLoadAppFromAsar, FuseState.ENABLE], [F.EnableEmbeddedAsarIntegrityValidation, FuseState.ENABLE]]) must(fuses[f] === want, `fuse ${F[f]}`)

const dir = mkdtempSync(join(tmpdir(), 'stokewick-smoke-')), port = 9300 + Math.floor(Math.random() * 500)
const go = () => spawn(exe, [`--user-data-dir=${dir}`, `--remote-debugging-port=${port}`, '--use-mock-keychain'], { stdio: 'inherit' })
const attach = async () => { for (let i = 0; i < 80; i++) { try { return await chromium.connectOverCDP(`http://127.0.0.1:${port}`) } catch { await new Promise(r => setTimeout(r, 250)) } } throw new Error('the app did not start') }
const page = async (b, role) => { for (let i = 0; i < 80; i++) { const p = b.contexts().flatMap(c => c.pages()).find(x => x.url() === `app://stokewick/${role}.html`); if (p) return p; await new Promise(r => setTimeout(r, 250)) } throw new Error(`no ${role} window`) }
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
  must(await m.getByTestId('mascot').isVisible(), 'the mascot is on the screen')
  must((await p.evaluate(() => window.mascot.say('add buy milk for 10 minutes'))).text.includes('Added'), 'typed requests work')
  must((await p.evaluate(() => window.mascot.command({ type: 'journal.passcode', current: '', next: 'smoke-test' }))).ok, 'the encrypted journal opens')
  await p.screenshot({ path: process.env.SMOKE_SHOT ?? join(dir, 'smoke.png') })
  if (process.env.DESK_SHOT) {
    // A photo of the real desktop, to see that the mascot floats and its corners are see-through
    await p.evaluate(() => window.mascot.act({ type: 'settings.patch', patch: { hideFromCapture: false, mascotSize: 'large' } }))
    await p.waitForTimeout(800)
    await (await page(b, 'mascot')).evaluate(() => window.mascot.command({ type: 'panel.toggle' })); await p.waitForTimeout(1500)
    try {
      if (mac) execFileSync('screencapture', ['-x', process.env.DESK_SHOT])
      else execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; [System.Drawing.Graphics]::FromImage($i).CopyFromScreen(0,0,0,0,$i.Size); $i.Save('${process.env.DESK_SHOT}')`])
    } catch (e) { console.log('no desktop photo:', e.message) }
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
