import { registerPlugin } from '@capacitor/core'
import type { Action } from '@shared/actions'
import type { Page } from '@shared/ipc'

export interface PlanButton { label: string; actions: Action[]; open: string | null; link: string | null }
export interface PlanItem { at: number; key: string; kind: string; mood: string; text: string; about: string | null; loud: boolean; buttons: PlanButton[] }
export interface RingItem { icon: string; label: string; hot: boolean; actions: Action[]; open: string | null; said: string | null; timer: { minutes: number; title: string; end: PlanItem } | null; clears: boolean }
/** Everything the phone needs to keep its promises while the app itself is asleep. */
export interface Plan {
  theme: 'larpers' | 'nerds'
  colors: Record<'bg' | 'panel' | 'ink' | 'soft' | 'line' | 'hot' | 'onHot', string>
  items: PlanItem[]
  focus: { endsAt: number; left: number; paused: boolean; title: string } | null
  now: { title: string; sub: string }
  mascot: { out: boolean; name: string; size: number; wander: boolean; look: string }
  ring: RingItem[]
}
/** Something that happened outside the app: a message shown, a button pressed, a thing shared to Stoic. */
export interface Happened { at: number; type: 'shown' | 'press' | 'open' | 'share' | 'home'; key?: string; actions?: Action[]; page?: string; text?: string; image?: string }
export interface Allowed { overlay: boolean; notify: boolean; battery: boolean }

export interface Device {
  native: boolean
  version: string
  media: string
  /** The newest copy first, then the backups of earlier days. */
  read(name: 'state' | 'vault'): Promise<string[]>
  write(name: 'state' | 'vault', data: string): Promise<void>
  erase(): Promise<void>
  savePicture(kind: 'images' | 'shots', file: string, base64: string): Promise<void>
  dropPicture(kind: 'images' | 'shots', file: string): Promise<void>
  pictures(kind: 'images' | 'shots'): Promise<string[]>
  frames(look: string, images: Record<string, string>): Promise<void>
  hasFrames(look: string): Promise<boolean>
  plan(p: Plan): Promise<void>
  happened(): Promise<Happened[]>
  allowed(): Promise<Allowed>
  ask(what: keyof Allowed | 'info'): Promise<void>
  calendar(url: string): Promise<string>
  save(name: string, mime: string, text: string, base64: boolean): Promise<boolean>
  copy(text: string): Promise<void>
  open(url: string): Promise<void>
  leave(): Promise<void>
  onNews(f: () => void): void
  onSay(f: (key: string) => void): void
}

interface Native {
  info(): Promise<{ version: string; media: string }>
  read(o: { name: string }): Promise<{ copies: string[] }>
  write(o: { name: string; data: string }): Promise<void>
  erase(): Promise<void>
  savePicture(o: { kind: string; file: string; data: string }): Promise<void>
  dropPicture(o: { kind: string; file: string }): Promise<void>
  pictures(o: { kind: string }): Promise<{ files: string[] }>
  frames(o: { look: string; images: Record<string, string> }): Promise<void>
  hasFrames(o: { look: string }): Promise<{ yes: boolean }>
  plan(o: { json: string }): Promise<void>
  happened(): Promise<{ list: string }>
  allowed(): Promise<Allowed>
  ask(o: { what: string }): Promise<void>
  calendar(o: { url: string }): Promise<{ text: string }>
  save(o: { name: string; mime: string; data: string; base64: boolean }): Promise<{ saved: boolean }>
  copy(o: { text: string }): Promise<void>
  open(o: { url: string }): Promise<void>
  leave(): Promise<void>
  addListener(event: string, f: (e: { key?: string }) => void): Promise<unknown>
}

const phone = async (convert: (path: string) => string): Promise<Device> => {
  const n = registerPlugin<Native>('Stoic'), i = await n.info()
  return {
    native: true, version: i.version, media: convert(i.media),
    read: async name => (await n.read({ name })).copies,
    write: (name, data) => n.write({ name, data }),
    erase: () => n.erase(),
    savePicture: (kind, file, data) => n.savePicture({ kind, file, data }),
    dropPicture: (kind, file) => n.dropPicture({ kind, file }),
    pictures: async kind => (await n.pictures({ kind })).files,
    frames: (look, images) => n.frames({ look, images }),
    hasFrames: async look => (await n.hasFrames({ look })).yes,
    plan: p => n.plan({ json: JSON.stringify(p) }),
    happened: async () => JSON.parse((await n.happened()).list) as Happened[],
    allowed: () => n.allowed(),
    ask: what => n.ask({ what }),
    calendar: async url => (await n.calendar({ url })).text,
    save: async (name, mime, data, base64) => (await n.save({ name, mime, data, base64 })).saved,
    copy: text => n.copy({ text }),
    open: url => n.open({ url }),
    leave: () => n.leave(),
    onNews: f => { void n.addListener('news', f) },
    onSay: f => { void n.addListener('say', e => { if (e.key) f(e.key) }) }
  }
}

/** The same app in a normal browser, used while building and testing. Nothing here ships to phones. */
const pretend = (): Device => {
  const pics = new Map<string, string>(), news: Array<() => void> = [], say: Array<(k: string) => void> = []
  let list: Happened[] = [], timers: Array<ReturnType<typeof setTimeout>> = []
  const allowed: Allowed = { overlay: false, notify: false, battery: false }
  const d: Device & { last?: Plan; happen?: (h: Happened) => void; pics: typeof pics; allowedNow: Allowed } = {
    native: false, version: '1.0.0', media: '/pretend', pics, allowedNow: allowed,
    read: async name => { const v = localStorage.getItem(name); return v === null ? [] : [v] },
    write: async (name, data) => localStorage.setItem(name, data),
    erase: async () => localStorage.clear(),
    savePicture: async (k, f, data) => { pics.set(`${k}/${f}`, data) }, dropPicture: async (k, f) => { pics.delete(`${k}/${f}`) },
    pictures: async k => [...pics.keys()].filter(x => x.startsWith(k)).map(x => x.slice(k.length + 1)),
    frames: async (look, images) => { pics.set(`frames/${look}`, JSON.stringify(images)) }, hasFrames: async look => pics.has(`frames/${look}`),
    plan: async p => {
      d.last = p; timers.forEach(clearTimeout)
      timers = p.items.filter(i => i.at - Date.now() < 86_400_000).map(i => setTimeout(() => { list.push({ at: Date.now(), type: 'shown', key: i.key }); say.forEach(f => f(i.key)) }, Math.max(0, i.at - Date.now())))
    },
    happened: async () => { const l = list; list = []; return l },
    allowed: async () => ({ ...allowed }), ask: async w => { if (w !== 'info') allowed[w] = true; setTimeout(() => news.forEach(f => f()), 50) },
    calendar: async () => { throw new Error('Calendars need the real app.') },
    save: async () => true, copy: async () => undefined, open: async () => undefined, leave: async () => undefined,
    onNews: f => { news.push(f) }, onSay: f => { say.push(f) },
    happen: h => { list.push(h); news.forEach(f => f()) }
  }
  Object.assign(window, { device: d })
  return d
}

export const findDevice = async (): Promise<Device> => {
  const { Capacitor } = await import('@capacitor/core')
  return Capacitor.isNativePlatform() ? phone(Capacitor.convertFileSrc) : pretend()
}
export const isPage = (p: string | undefined): p is Page => ['today', 'planner', 'tasks', 'workout', 'journal', 'utilities', 'mascot', 'settings', 'close'].includes(p ?? '')
