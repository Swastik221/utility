import { expect, test } from '@playwright/test'
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { blit, png } from '../../scripts/png.mts'
import { drawFace, FH, FW, restState } from '../../src/renderer/art/face.ts'
import { act, launch, nav, onboard, state, type Run } from './app'

const box = mkdtempSync(join(tmpdir(), 'stokewick-files-'))
/** A stand-in photo: a drawn portrait on a soft background. */
const photo = join(box, 'photo.png')
{ const W = 900, H = 1100, px = new Uint8Array(W * H * 4); for (let i = 0; i < W * H; i++) { const y = Math.floor(i / W); px.set([150 + y / 20, 160, 175 - y / 30, 255], i * 4) } const f = new Uint8ClampedArray(FW * FH * 4); drawFace('emperor', restState(), f); blit(px, W, f, FW, FH, 130, 200, 10); writeFileSync(photo, png(W, H, px)) }
const answerDialogs = (r: Run, open: string | null, save: string | null, button = 1) => r.app.evaluate(({ dialog }, { open, save, button }) => {
  const d = dialog as unknown as Record<string, unknown>
  d.showOpenDialog = async () => ({ canceled: !open, filePaths: open ? [open] : [] })
  d.showSaveDialog = async () => ({ canceled: !save, filePath: save ?? '' })
  d.showMessageBox = async () => ({ response: button })
}, { open, save, button })

test('turns a photo into a living mascot, and refuses files that are not pictures', async () => {
  const r = await launch(), p = r.main
  await onboard(r, 'larpers', true)
  await nav(p, 'Mascot')
  const fake = join(box, 'fake.png'); writeFileSync(fake, 'not a picture')
  await answerDialogs(r, fake, null)
  await p.getByRole('button', { name: /Your own hero/ }).click()
  await expect(p.getByText('could not be read')).toBeVisible()
  await answerDialogs(r, photo, null)
  await p.getByRole('button', { name: /Your own hero/ }).click()
  const d = p.getByRole('dialog', { name: 'Frame the face' })
  await expect(d).toBeVisible(); await p.waitForTimeout(500)
  if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, 'crop.png') })
  await d.getByLabel('Photo.', { exact: false }).focus(); await p.keyboard.press('ArrowDown')
  await d.getByLabel('Name').fill('Coach'); await d.getByRole('button', { name: 'Bring them to life' }).click()
  await expect(d).toBeHidden()
  const s = await state(p)
  expect(s.settings).toMatchObject({ mascot: 'custom', customFaceName: 'Coach' })
  expect(readdirSync(join(r.dir, 'images'))).toEqual([s.settings.customFace])
  const m = await r.page('mascot'); await m.waitForTimeout(500)
  const lit = await m.evaluate(() => { const c = document.querySelector('canvas')!, x = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < x.length; i += 4) if (x[i + 3] && x[i]! > 120) n++; return n })
  expect(lit).toBeGreaterThan(300)
  if (process.env.SHOTS) await m.screenshot({ path: join(process.env.SHOTS, 'custom.png'), omitBackground: true })
  expect(r.errors).toEqual([])
  await r.close()
})

test('backs up, erases everything, and restores it', async () => {
  const r = await launch(), p = r.main, file = join(box, 'backup.json')
  await onboard(r, 'nerds')
  await act(p, { type: 'task.add', task: { title: 'Keep me' } })
  await act(p, { type: 'journal.save', entry: { id: 'j', day: '2026-01-01', text: 'dear diary', mood: 'good', tags: ['x'], favorite: false, updatedAt: 0 } })
  await answerDialogs(r, null, file)
  await nav(p, 'Settings'); await p.getByRole('button', { name: 'Save a backup' }).click()
  await expect(p.getByText('Backup saved')).toBeVisible()
  expect(JSON.parse(readFileSync(file, 'utf8')).state.tasks).toHaveLength(1)
  await answerDialogs(r, null, null, 0); await p.getByRole('button', { name: 'Erase everything' }).click(); await p.waitForTimeout(300)
  expect((await state(p)).tasks).toHaveLength(1)
  await answerDialogs(r, null, null, 1); await p.getByRole('button', { name: 'Erase everything' }).click()
  await expect(p.getByRole('button', { name: /LARPERS/ })).toBeVisible()
  await p.waitForTimeout(600)
  for (const f of readdirSync(r.dir).filter(f => /^state/.test(f))) expect(readFileSync(join(r.dir, f), 'utf8')).not.toContain('Keep me')
  await onboard(r, 'larpers'); await nav(p, 'Settings')
  const junk = join(box, 'junk.json')
  for (const bad of ['{', '{"app":"stokewick"}', '{"app":"stokewick","state":{"version":1},"journal":[]}', '[]']) { writeFileSync(junk, bad); await answerDialogs(r, junk, null); expect(await p.evaluate(() => window.mascot.command({ type: 'data.import' }))).toMatchObject({ ok: false }) }
  await answerDialogs(r, file, null); await p.getByRole('button', { name: 'Restore a backup' }).click()
  await expect.poll(async () => (await state(p)).tasks.map(t => t.title)).toEqual(['Keep me'])
  expect((await state(p)).journal[0]!.text).toBe('dear diary')
  expect((await state(p)).settings.theme).toBe('nerds')
  expect(r.errors).toEqual([])
  await r.close()
  const again = await launch(r.dir)
  expect((await state(again.main)).tasks.map(t => t.title)).toEqual(['Keep me'])
  expect(existsSync(file)).toBe(true)
  await again.close()
})

test('the quick bar adds, answers and starts things from anywhere', async () => {
  const r = await launch()
  await onboard(r, 'larpers')
  await act(r.main, { type: 'task.add', task: { title: 'Essay' } })
  // Opened the same way the global shortcut opens it
  await r.app.evaluate(({ app }) => { app.emit('test:quick') })
  const q = await r.page('quick')
  await q.getByLabel('Ask or add').fill('lunch with Ana tomorrow at 1'); await q.keyboard.press('Enter')
  await expect(q.getByRole('status')).toContainText('Added "Lunch with Ana" for tomorrow at 1:00 pm')
  await q.getByLabel('Ask or add').fill('focus'); await q.keyboard.press('ArrowDown'); await q.keyboard.press('Enter')
  await expect.poll(async () => (await state(r.main)).focus?.kind).toBe('focus')
  expect(r.errors).toEqual([])
  await r.close()
})
