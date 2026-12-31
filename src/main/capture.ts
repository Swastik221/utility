import { app, BrowserWindow, desktopCapturer, nativeImage, screen, shell, systemPreferences, type Display, type NativeImage } from 'electron'
import { randomUUID } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { CaptureInfo } from '@shared/ipc'
import type { Shot } from '@shared/schema'
import { mediaDir } from './store'
import { create } from './windows'

const mac = process.platform === 'darwin'
/** On a Mac, asking for the screen once is what makes the system show its own permission question and list the app. */
export const screenAllowed = async (): Promise<boolean> => {
  const ok = () => !mac || systemPreferences.getMediaAccessStatus('screen') === 'granted'
  if (ok()) return true
  try { await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 16, height: 16 } }) } catch { /* the answer comes from the status */ }
  return ok()
}
export const openScreenSettings = () => shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture')

const grab = async (d: Display): Promise<NativeImage> => {
  const size = { width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) }
  const all = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size })
  const found = all.find(s => s.display_id === String(d.id)) ?? all[screen.getAllDisplays().findIndex(x => x.id === d.id)] ?? all[0]
  if (!found || found.thumbnail.isEmpty()) throw new Error('blocked')
  return found.thumbnail
}

export const saveShot = async (img: NativeImage, name: string, now: number): Promise<Shot> => {
  const id = randomUUID()
  const { width, height } = img.getSize()
  await writeFile(join(mediaDir('shots'), `${id}.png`), img.toPNG(), { mode: 0o600 })
  return { id, file: `${id}.png`, name, tags: [], note: '', taskId: null, createdAt: now, width: Math.max(1, width), height: Math.max(1, height), pinned: false }
}

/** One capture at a time. The screen is frozen first, then you choose the part to keep. */
export class Capture {
  private win: BrowserWindow | null = null
  private image: NativeImage | null = null
  private display: Display | null = null
  private info: CaptureInfo | null = null
  private finish: ((img: NativeImage | null) => void) | null = null

  get busy(): boolean { return this.finish !== null || this.win !== null }
  current(): CaptureInfo | null { return this.info }

  async take(mode: 'screen' | 'area' | 'window'): Promise<NativeImage | null> {
    if (this.busy) return null
    const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
    if (mode === 'screen') return grab(d)
    let done!: (img: NativeImage | null) => void
    const result = new Promise<NativeImage | null>(r => { done = r })
    this.finish = done
    try {
      if (mode === 'area') {
        this.image = await grab(d)
        this.info = { mode, image: this.image.toDataURL() }
      } else {
        const own = new Set(BrowserWindow.getAllWindows().map(w => w.getMediaSourceId()))
        const list = (await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 360, height: 240 } })).filter(s => !own.has(s.id) && !s.thumbnail.isEmpty() && s.name.trim())
        this.info = { mode, windows: list.slice(0, 40).map(s => ({ id: s.id, name: s.name.slice(0, 120), image: s.thumbnail.toDataURL() })) }
      }
    } catch (e) { this.end(null); throw e }
    this.display = d
    const w = create('capture', { ...d.bounds, frame: false, resizable: false, movable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, enableLargerThanScreen: true, hasShadow: false, roundedCorners: false, backgroundColor: '#0b0a0a', ...(mac && { type: 'panel' as const }) })
    this.win = w
    w.setAlwaysOnTop(true, 'screen-saver')
    if (mac) w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true })
    w.once('ready-to-show', () => { w.setBounds(d.bounds); w.show(); w.focus() })
    w.once('closed', () => { this.win = null; this.end(null) })
    return result
  }
  area(r: { x: number; y: number; width: number; height: number }): void {
    if (!this.image || !this.display) return
    const full = this.image.getSize()
    const kx = full.width / this.display.bounds.width, ky = full.height / this.display.bounds.height
    const x = Math.min(full.width - 1, Math.max(0, Math.round(r.x * kx))), y = Math.min(full.height - 1, Math.max(0, Math.round(r.y * ky)))
    this.end(this.image.crop({ x, y, width: Math.max(1, Math.min(full.width - x, Math.round(r.width * kx))), height: Math.max(1, Math.min(full.height - y, Math.round(r.height * ky))) }))
  }
  async window(id: string): Promise<void> {
    if (!this.info?.windows?.some(w => w.id === id)) return
    const max = screen.getAllDisplays().reduce((m, d) => ({ width: Math.max(m.width, d.size.width * d.scaleFactor), height: Math.max(m.height, d.size.height * d.scaleFactor) }), { width: 0, height: 0 })
    this.win?.hide()
    const all = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: Math.round(max.width), height: Math.round(max.height) } }).catch(() => [])
    const src = all.find(s => s.id === id)
    this.end(src && !src.thumbnail.isEmpty() ? src.thumbnail : null)
  }
  cancel(): void { this.end(null) }
  private end(img: NativeImage | null): void {
    const f = this.finish
    this.finish = null; this.image = null; this.info = null
    const w = this.win
    this.win = null
    if (w && !w.isDestroyed()) w.destroy()
    f?.(img)
  }
}

/** Re-encodes a chosen picture, which also removes any hidden location or camera details. */
export const importImage = async (path: string, max: number): Promise<{ file: string; image: NativeImage } | null> => {
  const img = nativeImage.createFromPath(path)
  if (img.isEmpty()) return null
  const { width, height } = img.getSize()
  if (width < 16 || height < 16) return null
  const k = Math.min(1, max / Math.max(width, height))
  const small = k < 1 ? img.resize({ width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)), quality: 'best' }) : img
  const file = `${randomUUID()}.png`
  await writeFile(join(mediaDir('images'), file), small.toPNG(), { mode: 0o600 })
  return { file, image: small }
}
export const isDev = !app.isPackaged
