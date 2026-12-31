import { type BrowserWindow, powerMonitor, screen } from 'electron'
import type { Look } from '@shared/ipc'
import { clampTo, nearestSpot, nextSpot, spots, stepTo, type Point } from '@shared/roam'
import { makeMascot, SIZES } from './windows'

/** Owns where the mascot is. It drifts along the edges, rests a lot, and never takes focus from what you are doing. */
export class Mascot {
  win: BrowserWindow | null = null
  held = false
  private pos: Point = { x: 0, y: 0 }
  private goal: Point | null = null
  private speed = 0
  private restUntil = 0
  private timer: NodeJS.Timeout | null = null
  private grip: Point = { x: 0, y: 0 }
  private last = ''
  private w = 0
  private h = 0
  private solid = false
  constructor(private opts: { wander: () => boolean; busy: () => boolean; reduced: () => boolean; moved: () => void }) {}

  get out(): boolean { return this.win !== null && !this.win.isDestroyed() }
  bounds() { return { ...this.pos, width: this.w, height: this.h } }
  area() { return screen.getDisplayMatching({ x: Math.round(this.pos.x), y: Math.round(this.pos.y), width: this.w || 1, height: this.h || 1 }).workArea }

  show(size: keyof typeof SIZES, hideFromCapture: boolean): void {
    if (this.out) return
    this.w = SIZES[size]; this.h = Math.round(this.w * 1.125)
    const area = screen.getPrimaryDisplay().workArea
    this.pos = clampTo(area, { x: area.x + area.width - this.w - 4, y: area.y + area.height - this.h }, this.w, this.h)
    const win = makeMascot(this.w)
    this.win = win
    this.place()
    win.setContentProtection(hideFromCapture)
    win.setIgnoreMouseEvents(true, { forward: true })
    this.solid = false
    win.once('ready-to-show', () => { if (!win.isDestroyed()) win.showInactive() })
    win.on('closed', () => { if (this.win === win) this.hide() })
    this.restUntil = Date.now() + 25_000
    this.run(33)
  }
  hide(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    const w = this.win
    this.win = null; this.goal = null; this.held = false; this.last = ''
    if (w && !w.isDestroyed()) w.destroy()
  }
  /** Only the drawn pixels catch the mouse. Everything around them clicks through to the app below. */
  setSolid(solid: boolean): void {
    if (!this.out || solid === this.solid || (this.held && !solid)) return
    this.solid = solid
    this.win!.setIgnoreMouseEvents(!solid, { forward: true })
  }
  grab(on: boolean): void {
    if (!this.out) return
    if (on) {
      const c = screen.getCursorScreenPoint()
      this.grip = { x: c.x - this.pos.x, y: c.y - this.pos.y }
      this.goal = null; this.speed = 0
      this.run(16)
    } else if (this.held) {
      this.pos = clampTo(this.area(), this.pos, this.w, this.h)
      this.place()
      this.restUntil = Date.now() + 4 * 60_000
    }
    this.held = on
  }
  /** Called when a monitor is unplugged or the resolution changes. */
  rescue(): void {
    if (!this.out) return
    this.pos = clampTo(this.area(), this.pos, this.w, this.h); this.goal = null; this.place()
  }
  private place(): void {
    if (!this.out) return
    // Setting the size every time stops Windows from growing the window on scaled displays.
    this.win!.setBounds({ x: Math.round(this.pos.x), y: Math.round(this.pos.y), width: this.w, height: this.h })
    this.opts.moved()
  }
  private run(ms: number): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => this.tick(), ms)
  }
  private tick(): void {
    if (!this.out) return
    const c = screen.getCursorScreenPoint()
    const now = Date.now()
    if (this.held) {
      this.pos = { x: c.x - this.grip.x, y: c.y - this.grip.y }
      this.place()
    } else if (this.goal) {
      const s = stepTo(this.pos, this.goal, this.speed, 2.1)
      this.pos = s.p; this.speed = s.speed
      this.place()
      if (s.done) { this.goal = null; this.restUntil = now + 45_000 + Math.random() * 60_000 }
    } else if (now > this.restUntil && this.opts.wander() && !this.opts.busy() && !this.opts.reduced()) {
      const list = spots(this.area(), this.w, this.h)
      this.goal = list[nextSpot(nearestSpot(list, this.pos), list.length, Math.random())]!
    }
    if (this.opts.busy()) this.goal = null
    this.look(c)
    this.run(this.held ? 16 : this.goal ? 16 : 90)
  }
  private look(c: Point): void {
    const area = this.area()
    const dx = c.x - (this.pos.x + this.w / 2), dy = c.y - (this.pos.y + this.h * 0.42)
    const q = (v: number) => Math.round(v * 12) / 12
    const l: Look = {
      yaw: q(Math.tanh(dx / 420)), pitch: q(Math.tanh(dy / 420)), moving: this.goal ? Math.sign(this.goal.x - this.pos.x) || 1 : 0,
      side: this.pos.x + this.w / 2 > area.x + area.width / 2 ? 'right' : 'left', held: this.held, asleep: powerMonitor.getSystemIdleTime() > 90
    }
    const k = JSON.stringify(l)
    if (k !== this.last) { this.last = k; this.win!.webContents.send('look', l) }
  }
}
