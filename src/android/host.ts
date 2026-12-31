import { Action, reduce, UNDOABLE, type Core } from '@shared/actions'
import { answer } from '@shared/assistant'
import { Command, type Bridge, type Page, type Result, type Showing } from '@shared/ipc'
import { focusEnded, type Nudge } from '@shared/nudges'
import { parseState } from '@shared/parse'
import { activeTask, focusLeft, inOrder, tasksFor } from '@shared/schedule'
import { emptySecrets, emptyState, Meeting, Secrets, type AppState, type CalendarStatus, type Shot } from '@shared/schema'
import { dayKey, duration } from '@shared/time'
import { character, pick } from '@shared/voice'
import { revert } from '@shared/actions'
import { ICONS } from '../renderer/ui/icons'
import { media, setMedia } from '../renderer/ui/media'
import { isPage, type Allowed, type Device, type Plan, type PlanItem } from './device'
import { drawPoses } from './frames'
import { upcoming, type Due } from './upcoming'

type News = { page: (p: Page | 'ask' | 'note') => void; card: (n: Nudge | null) => void; need: (a: Allowed) => void }
export interface Host { bridge: Bridge; device: Device; on: (n: Partial<News>) => void; allowed: () => Promise<Allowed>; addPicture: (b: Blob, name?: string) => Promise<Result>; back: () => void }

const COLORS = {
  larpers: { bg: '#0b0a0a', panel: '#151312', ink: '#e4ded2', soft: '#a69e93', line: '#453f3a', hot: '#f05a3c', onHot: '#140705' },
  nerds: { bg: '#fbfbf7', panel: '#ffffff', ink: '#171b34', soft: '#515873', line: '#b9c3d4', hot: '#5346c0', onHot: '#ffffff' }
}
const SIZE = { small: 72, medium: 94, large: 124 }
const uid = () => crypto.randomUUID()
const b64 = (a: Uint8Array) => btoa(String.fromCharCode(...a))
const un64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const hashOf = async (code: string, salt: string): Promise<string> => {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(code.normalize('NFKC')), 'PBKDF2', false, ['deriveBits'])
  return b64(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: un64(salt) as BufferSource, iterations: 600_000 }, key, 256)))
}
const toPng = async (b: Blob, max: number): Promise<{ data: string; width: number; height: number }> => {
  const img = await createImageBitmap(b), k = Math.min(1, max / Math.max(img.width, img.height))
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k))
  const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height); img.close()
  return { data: c.toDataURL('image/png').split(',')[1]!, width: c.width, height: c.height }
}
const chooseFile = (accept: string): Promise<File | null> => new Promise(done => {
  const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.style.display = 'none'
  i.onchange = () => { done(i.files?.[0] ?? null); i.remove() }; i.oncancel = () => { done(null); i.remove() }
  document.body.append(i); i.click()
})

/** Does on a phone what the main process does on a computer: owns the plan, applies the rules, and keeps the files. */
export const createHost = async (device: Device): Promise<Host> => {
  setMedia(device.media)
  let notice: string | null = null
  const first = <T,>(copies: string[], read: (raw: unknown) => T, damaged: string): T | null => {
    for (const [i, c] of copies.entries()) { try { const v = read(JSON.parse(c)); if (i > 0) notice = damaged; return v } catch { /* try the copy before it */ } }
    if (copies.length) notice = 'A file could not be read, so a new one was started. The old one was kept.'
    return null
  }
  const state = first(await device.read('state'), parseState, 'Your planner file was damaged, so the last good backup was restored.') ?? emptyState(Date.now())
  const secret = first(await device.read('vault'), x => Secrets.parse(x), 'Your journal file was damaged, so the last good backup was restored.') ?? emptySecrets()
  let core: Core = { ...state, journal: secret.journal, clips: [], meetings: [] }
  let calendarUrl = secret.calendarUrl, passcode = secret.passcode
  let calendar: CalendarStatus = { connected: calendarUrl !== '', host: hostOf(calendarUrl), checkedAt: null, error: null }
  let unlocked = passcode === null, tries = 0, blockedUntil = 0, undoId = 0
  let history: Array<{ id: number; before: Core; after: Core; whole?: boolean }> = []
  let dues: Due[] = [], card: Nudge | null = null, sendOut = false, firstPage: Page | null = null
  let grabbed: { token: string; blob: Blob } | null = null
  const states = new Set<(s: AppState) => void>(), flushers = new Set<() => void>(), pages = new Set<(p: Page) => void>(), news: Partial<News>[] = []
  const tell = <K extends keyof News>(k: K, v: Parameters<News[K]>[0]) => news.forEach(n => (n[k] as ((x: typeof v) => void) | undefined)?.(v))

  const view = (): AppState => ({
    ...core, journal: unlocked ? core.journal : [], calendar, journalLocked: !unlocked, hasPasscode: passcode !== null, canTouchId: false,
    platform: 'android', appVersion: device.version, shortcutErrors: [], notice
  })
  const broadcast = () => { const v = view(); states.forEach(f => f(v)) }

  // ---------- Saving ----------
  let dirty = { state: false, vault: false }, saving: Promise<void> = Promise.resolve(), timer: ReturnType<typeof setTimeout> | null = null
  const save = (what: Partial<typeof dirty>) => { dirty = { state: dirty.state || !!what.state, vault: dirty.vault || !!what.vault }; timer ??= setTimeout(() => void flush(), 200) }
  const flush = (): Promise<void> => {
    if (timer) clearTimeout(timer); timer = null
    const todo = dirty; dirty = { state: false, vault: false }
    return (saving = saving.then(async () => {
      const { journal, clips: _c, meetings: _m, ...plain } = core
      try {
        if (todo.state) await device.write('state', JSON.stringify(plain))
        if (todo.vault) await device.write('vault', JSON.stringify({ version: 1, journal, clips: [], calendarUrl, passcode } satisfies Secrets))
        if (notice?.startsWith('Your changes')) { notice = null; broadcast() }
      } catch {
        notice = 'Your changes cannot be saved right now. Check that the phone is not full. Stoic keeps trying.'; broadcast()
        dirty = { state: dirty.state || todo.state, vault: dirty.vault || todo.vault }; timer ??= setTimeout(() => void flush(), 2000)
      }
    }))
  }

  // ---------- What the phone does while the app sleeps ----------
  const item = (at: number, n: Nudge, about: string | null): PlanItem => ({ at, key: n.key, kind: n.kind, mood: n.mood, text: n.text, about, loud: n.kind === 'focus' || n.kind === 'meeting', buttons: n.buttons.map(b => ({ label: b.label, actions: b.actions, open: b.open ?? (b.actions.some(a => a.type === 'focus.start') ? 'today' : null), link: b.open === 'link' ? (n.link ?? null) : null })) })
  const look = () => `${core.settings.mascot}${core.settings.mascot === 'custom' ? `-${core.settings.customFace?.slice(0, 8) ?? ''}` : ''}-1`
  const makePlan = (now: number): Plan => {
    const set = core.settings, v = set.theme, t = activeTask(core), f = core.focus, next = inOrder(tasksFor(core, dayKey(now)).filter(x => !x.doneAt))[0], m = set.focusMinutes
    dues = upcoming(core, now)
    const target = t ?? null, ended = focusEnded({ ...core, focus: { kind: 'focus', minutes: m, taskId: target?.id ?? null, startedAt: now, pausedAt: null, pausedFor: 0 } })
    const name = set.mascot === 'custom' ? set.customFaceName : character(set.mascot).name
    return {
      theme: v, colors: COLORS[v], items: dues.map(d => item(d.at, d.nudge, d.about)),
      focus: f ? { endsAt: now + focusLeft(f, now), left: focusLeft(f, now), paused: !!f.pausedAt, title: f.kind === 'break' ? 'Break' : (core.tasks.find(x => x.id === f.taskId)?.title ?? 'Focus') } : null,
      now: t ? { title: t.title, sub: 'Running now' } : next ? { title: next.title, sub: `Up next, ${duration(next.minutes)}` } : { title: pick(v, 'Nothing left.', 'All clear!'), sub: pick(v, 'Rest like you mean it.', 'Enjoy the quiet.') },
      mascot: { out: set.mascotOut && set.onboarded, name, size: SIZE[set.mascotSize], wander: set.wander && set.motion !== 'reduced', look: look() },
      ring: [
        f ? { icon: ICONS.stop, label: 'Stop the timer', hot: true, actions: [{ type: 'focus.stop' }], open: null, said: pick(v, 'Stopped.', 'All stopped.'), timer: null, clears: true }
          : { icon: ICONS.timer, label: `Focus ${m} min`, hot: true, actions: [{ type: 'focus.start', kind: 'focus', minutes: m, taskId: target?.id ?? null }], open: null, said: null, clears: false, timer: ended && { minutes: m, title: target?.title ?? 'Focus', end: item(0, ended, target?.id ?? null) } },
        t ? { icon: ICONS.check, label: 'Task is done', hot: false, actions: [{ type: 'task.done', id: t.id, done: true }], open: null, said: pick(v, 'Done. Next.', 'Nice work.'), timer: null, clears: false }
          : { icon: ICONS.drop, label: 'I drank water', hot: false, actions: [{ type: 'care.water' }], open: null, said: pick(v, 'Good. Back to it.', 'Cheers!'), timer: null, clears: false },
        { icon: ICONS.chat, label: 'Ask or add', hot: false, actions: [], open: 'ask', said: null, timer: null, clears: false },
        { icon: ICONS.note, label: 'Write a note', hot: false, actions: [], open: 'note', said: null, timer: null, clears: false },
        { icon: ICONS.out, label: 'Open Stoic', hot: false, actions: [], open: 'today', said: null, timer: null, clears: false }
      ]
    }
  }
  let planTimer: ReturnType<typeof setTimeout> | null = null, drawn = ''
  const replan = () => { planTimer ??= setTimeout(() => void planNow(), 400) }
  const planNow = async () => {
    if (planTimer) clearTimeout(planTimer); planTimer = null
    try {
      if (core.settings.mascotOut && drawn !== look()) {
        const id = look()
        if (!await device.hasFrames(id)) await device.frames(id, await drawPoses(core.settings.mascot, core.settings.customFace && media('images', core.settings.customFace)))
        drawn = id
      }
      await device.plan(makePlan(Date.now()))
    } catch (e) { console.error('plan', e) }
  }

  // ---------- Changes ----------
  const commit = (next: Core) => {
    const old = core; core = next
    save({ state: true, vault: next.journal !== old.journal }); broadcast(); replan()
  }
  const act = (a: Action, now = Date.now()): Result => {
    const before = core
    if (a.type.startsWith('journal.') && !unlocked) return { ok: false, message: 'The journal is locked.' }
    const next = reduce(core, a, now, uid)
    if (next === core) return { ok: true }
    if (UNDOABLE.has(a.type)) history = [...history, { id: ++undoId, before, after: next }].slice(-20)
    commit(next)
    if (a.type === 'shot.remove') { const s = before.shots.find(x => x.id === a.id); if (s) void device.dropPicture('shots', s.file) }
    if (a.type === 'focus.start') show(null)
    return UNDOABLE.has(a.type) ? { ok: true, undo: undoId } : { ok: true }
  }
  const show = (n: Nudge | null) => { card = n; tell('card', n) }
  /** The mascot may only leave the app once Android allows it to appear over other apps. */
  const letOut = async (): Promise<boolean> => { const a = await device.allowed(); if (a.overlay) return true; sendOut = true; tell('need', a); return false }

  // ---------- Things that happened while the app was away ----------
  let draining: Promise<void> | null = null
  const drain = (): Promise<void> => (draining ??= (async () => {
    try {
      // Looks again until nothing is left, so something that arrives in the middle is never missed
      for (let list = await device.happened(); list.length; list = await device.happened()) for (const h of list.sort((a, b) => a.at - b.at)) {
        const f = core.focus
        if (f && !f.pausedAt && (f.startedAt + f.pausedFor + f.minutes * 60_000 <= h.at || (h.type === 'shown' && h.key === `focus:${f.startedAt}`))) act({ type: 'focus.stop' }, h.at)
        if (h.type === 'shown' && h.key && !h.key.startsWith('focus:')) act({ type: 'care.seen', key: h.key, nudge: true }, h.at)
        for (const raw of h.actions ?? []) { const a = Action.safeParse(raw); if (a.success && !a.data.type.startsWith('journal.')) act(a.data, h.at) }
        if (h.type === 'home') act({ type: 'settings.patch', patch: { mascotOut: false } }, h.at)
        if (h.type === 'share' && h.text?.trim()) { act({ type: 'note.save', note: { id: uid(), text: h.text.trim().slice(0, 20_000), pinned: false, taskId: activeTask(core)?.id ?? null, createdAt: h.at, updatedAt: h.at } }); notice = 'Saved to your notes.'; broadcast() }
        if (h.type === 'share' && h.image) { try { notice = (await addPicture(await (await fetch(convert(h.image))).blob())).message ?? null; broadcast() } catch { notice = 'That picture could not be read.'; broadcast() } }
        if (h.page) { if (isPage(h.page)) { firstPage = h.page; pages.forEach(p => p(h.page as Page)) } else if (h.page === 'ask' || h.page === 'note') tell('page', h.page); else if (h.page === 'mascot-ask') void letOut() }
      }
      if (sendOut && (await device.allowed()).overlay) { sendOut = false; act({ type: 'settings.patch', patch: { mascotOut: true } }) }
      if (core.settings.mascotOut && !(await device.allowed()).overlay) act({ type: 'settings.patch', patch: { mascotOut: false } })
    } finally { draining = null }
  })())
  const convert = (path: string) => (device.native ? `${device.media}/${path}` : path)
  const addPicture = async (b: Blob, name?: string): Promise<Result> => {
    try {
      const p = await toPng(b, 2400), id = uid(), t = activeTask(core), now = Date.now()
      await device.savePicture('shots', `${id}.png`, p.data)
      const shot: Shot = { id, file: `${id}.png`, name: (name ?? `Picture ${core.shots.length + 1}`).slice(0, 120), tags: [], note: '', taskId: t?.id ?? null, pinned: false, width: p.width, height: p.height, createdAt: now }
      commit({ ...core, shots: [shot, ...core.shots].slice(0, 5000) })
      return { ok: true, message: t ? `Saved and attached to "${t.title}".` : 'Saved to your pictures.' }
    } catch { return { ok: false, message: 'That picture could not be read. Try another one.' } }
  }

  // ---------- Calendar ----------
  const readSafely = (text: string): Promise<Meeting[]> => new Promise((done, fail) => {
    const w = new Worker(new URL('./ics-worker.ts', import.meta.url), { type: 'module' }), now = Date.now()
    const stop = setTimeout(() => { w.terminate(); fail(new Error('That calendar took too long to read.')) }, 8000)
    w.onmessage = e => { clearTimeout(stop); w.terminate(); const r = Meeting.array().max(500).safeParse((e.data as { meetings?: unknown }).meetings); if (r.success) done(r.data); else fail(new Error('That calendar could not be read.')) }
    w.onerror = () => { clearTimeout(stop); w.terminate(); fail(new Error('That calendar could not be read.')) }
    w.postMessage({ text, from: now - 86_400_000, to: now + 14 * 86_400_000 })
  })
  const refresh = async (): Promise<Result> => {
    const from = calendarUrl
    if (!from) return { ok: false }
    try {
      const text = await device.calendar(from)
      if (!/BEGIN:VCALENDAR/i.test(text.slice(0, 2000))) throw new Error('That link opened a web page, not a calendar. Use the secret address in iCal format.')
      const meetings = await readSafely(text)
      if (calendarUrl !== from) return { ok: false }
      calendar = { connected: true, host: hostOf(from), checkedAt: Date.now(), error: null }; core = { ...core, meetings }; replan()
      return { ok: true, message: `Connected. ${meetings.length === 1 ? 'One event' : `${meetings.length} events`} in the next two weeks.` }
    } catch (e) {
      const m = e instanceof Error && e.message ? e.message : 'Could not reach your calendar. It will be tried again.'
      calendar = { ...calendar, error: m }
      return { ok: false, message: m }
    } finally { broadcast() }
  }

  // ---------- Passcode ----------
  const wait = (): Result | null => (Date.now() < blockedUntil ? { ok: false, message: `Too many tries. Wait ${Math.ceil((blockedUntil - Date.now()) / 1000)} seconds.` } : null)
  const matches = async (code: string): Promise<boolean> => {
    if (!passcode) return true
    const right = await hashOf(code, passcode.salt) === passcode.hash
    tries = right ? 0 : tries + 1
    if (tries >= 5) blockedUntil = Date.now() + Math.min(15 * 60_000, 30_000 * 2 ** (tries - 5))
    return right
  }
  const lockUp = async () => { if (!passcode || !unlocked) return; await settle(); unlocked = false; broadcast() }
  let settled: (() => void) | null = null
  const settle = (): Promise<void> => new Promise(done => { const t = setTimeout(() => settled?.(), 600); settled = () => { clearTimeout(t); settled = null; done() }; if (flushers.size) flushers.forEach(f => f()); else settled() })

  const backup = (): string => { const { journal, clips: _c, meetings: _m, ...plain } = core; return JSON.stringify({ app: 'stoic', state: plain, journal }, null, 2) }
  const run = async (c: Command): Promise<Result> => {
    switch (c.type) {
      case 'open': pages.forEach(f => f(c.page)); return { ok: true }
      case 'nudge.press': {
        const n = card
        if (!n || n.key !== c.key) return { ok: false }
        const b = n.buttons[c.index]; show(null)
        if (!b) return { ok: true }
        for (const a of b.actions) act(a)
        if (b.open === 'link') { if (n.link) await device.open(n.link) } else if (b.open) pages.forEach(f => f(b.open as Page))
        return { ok: true }
      }
      case 'capture': { const f = await chooseFile('image/*'); return f ? addPicture(f, f.name.replace(/\.\w+$/, '')) : { ok: true } }
      case 'shot.copy': case 'shot.export': {
        const s = core.shots.find(x => x.id === c.id)
        if (!s) return { ok: false }
        const data = b64Of(await (await fetch(media('shots', s.file))).arrayBuffer())
        return await device.save(`${s.name}.png`, 'image/png', data, true) ? { ok: true, message: 'Saved.' } : { ok: true }
      }
      case 'text.copy': await device.copy(c.text); return { ok: true, message: 'Copied.' }
      case 'meeting.join': { const m = core.meetings.find(x => x.id === c.id); if (!m?.link) return { ok: false }; await device.open(m.link); return { ok: true } }
      case 'calendar.connect': {
        const u = c.url.trim().replace(/^webcals?:\/\//i, 'https://')
        if (!/^https:\/\/[^\s/@]+\.[^\s/@]+\//i.test(u)) return { ok: false, message: 'That does not look like a calendar link. It should start with https:// and end in .ics.' }
        const old = calendarUrl
        calendarUrl = u; const r = await refresh()
        if (r.ok) { save({ vault: true }); return r }
        calendarUrl = old; calendar = { connected: old !== '', host: hostOf(old), checkedAt: null, error: null }; broadcast()
        return r
      }
      case 'calendar.disconnect': calendarUrl = ''; calendar = { connected: false, host: '', checkedAt: null, error: null }; core = { ...core, meetings: [] }; save({ vault: true }); broadcast(); replan(); return { ok: true, message: 'Disconnected.' }
      case 'calendar.refresh': return refresh()
      case 'journal.lock': await lockUp(); return { ok: true }
      case 'journal.unlock': {
        const w = wait(); if (w) return w
        if (c.passcode === null || !await matches(c.passcode)) return { ok: false, message: 'That passcode is not right.' }
        unlocked = true; broadcast(); return { ok: true }
      }
      case 'journal.passcode': {
        const w = wait(); if (w) return w
        if (!await matches(c.current)) return { ok: false, message: 'The current passcode is not right.' }
        if (c.next && c.next.length < 4) return { ok: false, message: 'Use at least 4 characters.' }
        if (c.next) { const salt = b64(crypto.getRandomValues(new Uint8Array(16))); passcode = { salt, hash: await hashOf(c.next, salt) } } else passcode = null
        unlocked = true; save({ vault: true }); broadcast()
        return { ok: true, message: c.next ? 'Passcode set. There is no way to recover it, so keep it somewhere safe.' : 'Passcode removed.' }
      }
      case 'image.pick': {
        const f = await chooseFile('image/*')
        if (!f) return { ok: true }
        let p: Awaited<ReturnType<typeof toPng>>
        try { p = await toPng(f, c.use === 'cover' ? 2000 : 1000) } catch { return { ok: false, message: 'That picture could not be read. Try a PNG or JPEG.' } }
        const file = `${uid()}.png`; await device.savePicture('images', file, p.data)
        if (c.use === 'cover') { if (core.settings.coverFile) void device.dropPicture('images', core.settings.coverFile); act({ type: 'settings.patch', patch: { cover: 'custom', coverFile: file } }); return { ok: true } }
        grabbed = { token: file, blob: await (await fetch(`data:image/png;base64,${p.data}`)).blob() }
        return { ok: true, token: file }
      }
      case 'face.save': {
        if (grabbed?.token !== c.token) return { ok: false, message: 'Choose a picture first.' }
        const img = await createImageBitmap(grabbed.blob), w = c.size * img.width, k = document.createElement('canvas'); k.width = 256; k.height = 288
        const g = k.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(img, c.x * img.width, c.y * img.height, w, w * 1.125, 0, 0, 256, 288)
        const face = `${uid()}.png`; await device.savePicture('images', face, k.toDataURL('image/png').split(',')[1]!)
        void device.dropPicture('images', c.token); if (core.settings.customFace) void device.dropPicture('images', core.settings.customFace)
        grabbed = null; act({ type: 'settings.patch', patch: { mascot: 'custom', customFace: face, customFaceName: c.name.trim() || 'My hero' } })
        return { ok: true, message: `${c.name.trim() || 'Your hero'} is ready.` }
      }
      case 'image.drop': if (grabbed?.token === c.token) { grabbed = null; void device.dropPicture('images', c.token) } return { ok: true }
      case 'data.export': if (!unlocked) return { ok: false, message: 'Unlock the journal first, because the backup includes it.' }; return await device.save('stoic-backup.json', 'application/json', backup(), false) ? { ok: true, message: 'Backup saved. It is not encrypted, so keep it somewhere private.' } : { ok: true }
      case 'journal.export': if (!unlocked) return { ok: false, message: 'Unlock the journal first.' }; return await device.save('journal.md', 'text/markdown', [...core.journal].reverse().map(e => `# ${e.day}\n\n${e.mood ? `Mood: ${e.mood}\n\n` : ''}${e.text}\n${e.tags.length ? `\n${e.tags.map(t => `#${t}`).join(' ')}\n` : ''}`).join('\n'), false) ? { ok: true, message: 'Journal saved as a text file. It is not encrypted.' } : { ok: true }
      case 'data.import': {
        if (!unlocked) return { ok: false, message: 'Unlock the journal first.' }
        const f = await chooseFile('.json,application/json')
        if (!f) return { ok: true }
        try {
          const raw = JSON.parse(await f.text()) as { app?: string; state?: unknown; journal?: unknown }
          if (raw.app !== 'stoic') throw new Error()
          const st = parseState(raw.state), journal = Secrets.shape.journal.parse(raw.journal), before = core
          const shots = new Set(await device.pictures('shots')), images = new Set(await device.pictures('images')), s = st.settings, face = s.customFace && images.has(s.customFace) ? s.customFace : null, cover = s.coverFile && images.has(s.coverFile) ? s.coverFile : null
          commit({ ...core, ...st, journal, shots: st.shots.filter(x => shots.has(x.file)), settings: { ...s, mascotOut: false, customFace: face, mascot: s.mascot === 'custom' && !face ? 'ronin' : s.mascot, coverFile: cover, cover: s.cover === 'custom' && !cover ? 'generated' : s.cover } })
          history = [{ id: ++undoId, before, after: core, whole: true }]
          return { ok: true, message: 'Backup restored.', undo: undoId }
        } catch { return { ok: false, message: 'That file is not a Stoic backup, so nothing was changed.' } }
      }
      case 'data.erase': {
        if (!confirm('Erase everything in Stoic? This deletes your plans, journal, workouts, notes, pictures and backups from this device. It cannot be undone.')) return { ok: true }
        await saving; await device.erase(); history = []; calendarUrl = ''; passcode = null; unlocked = true; drawn = ''; dirty = { state: false, vault: false }
        calendar = { connected: false, host: '', checkedAt: null, error: null }; core = { ...emptyState(Date.now()), journal: [], clips: [], meetings: [] }
        broadcast(); await planNow(); return { ok: true }
      }
      case 'update.check': await device.open('https://stoic-planner.vercel.app'); return { ok: true }
      case 'notice.close': notice = null; broadcast(); return { ok: true }
      case 'undo': {
        const last = history.find(h => h.id === c.id)
        if (!last) return { ok: false, message: 'That can no longer be undone.' }
        history = history.filter(h => h !== last)
        const next = last.whole ? { ...last.before, meetings: core.meetings } : revert(core, last.before, last.after)
        commit(unlocked ? next : { ...next, journal: core.journal }); return { ok: true, message: 'Undone.' }
      }
      case 'flushed': settled?.(); return { ok: true }
      default: return { ok: false, message: 'That is not available on this device.' }
    }
  }

  const sub = <T,>(set: Set<(v: T) => void>) => (f: (v: T) => void) => { set.add(f); return () => { set.delete(f) } }
  const off = () => () => undefined
  const bridge: Bridge = {
    role: 'main', state: async () => view(),
    act: async raw => {
      const a = Action.safeParse(raw)
      if (!a.success) return { ok: false, message: 'That could not be saved. Check what you typed.' }
      if (a.data.type === 'settings.patch' && a.data.patch.mascotOut && !await letOut()) { const { mascotOut: _o, ...rest } = a.data.patch; return Object.keys(rest).length ? act({ type: 'settings.patch', patch: rest }) : { ok: true } }
      return act(a.data)
    },
    command: async raw => { const c = Command.safeParse(raw); if (!c.success) return { ok: false }; try { return await run(c.data) } catch (e) { console.error(c.data.type, e); return { ok: false, message: 'Something went wrong. Please try again.' } } },
    say: async text => { const r = answer(text.slice(0, 500), core, Date.now(), uid); for (const a of r.actions) act(Action.parse(a)); return { text: r.text } },
    capture: async () => null,
    begin: async () => { const page = firstPage; firstPage = null; return { nudge: card, open: false, peek: false, anchor: null, page } satisfies Showing & { page: Page | null } },
    onState: sub(states), onPage: sub(pages), onFlush: f => { flushers.add(f); return () => { flushers.delete(f) } }, onNudge: off, onLook: off, onReact: off
  }

  // ---------- Clockwork ----------
  // The phone itself announces the end of a timer. The page only steps in if that has not happened a few seconds later.
  setInterval(() => { const f = core.focus, now = Date.now(); if (document.hidden || !f || f.pausedAt || now < f.startedAt + f.pausedFor + f.minutes * 60_000 + 4000) return; const n = focusEnded(core); act({ type: 'focus.stop' }, now); if (n && !core.settings.mascotOut) show(n) }, 1000)
  device.onSay(key => { const n = dues.find(d => d.nudge.key === key)?.nudge ?? (key.startsWith('focus:') ? focusEnded(core) : null); if (n) show(n); void drain() })
  device.onNews(() => void drain())
  // Android and the page can both report the same moment, so each is acted on once
  let away = false
  const leave = () => { if (away) return; away = true; void settle().then(async () => { await flush(); await planNow(); if (passcode) void lockUp() }) }
  const arrive = () => { away = false; void drain().then(() => { broadcast(); replan(); if (calendarUrl && Date.now() - (calendar.checkedAt ?? 0) > 10 * 60_000) void refresh() }) }
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else arrive() })
  document.addEventListener('stoic:away', leave); document.addEventListener('stoic:here', arrive)
  setInterval(() => { if (!document.hidden && calendarUrl) void refresh() }, 10 * 60_000)
  await drain()
  replan(); if (calendarUrl) void refresh()
  return { bridge, device, on: n => { news.push(n) }, allowed: () => device.allowed(), addPicture, back: () => void device.leave() }
}
const hostOf = (url: string): string => { try { return url ? new URL(url).hostname : '' } catch { return '' } }
const b64Of = (buf: ArrayBuffer): string => { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s) }
