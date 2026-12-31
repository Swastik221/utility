import { app, safeStorage } from 'electron'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { closeSync, copyFileSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, writeSync } from 'node:fs'
import { join } from 'node:path'
import type { z } from 'zod'
import { defaultSettings, emptySecrets, emptyState, Persisted, Secrets, Settings } from '@shared/schema'
import { dayKey } from '@shared/time'

const dir = () => app.getPath('userData')
const file = (name: string) => join(dir(), name)
export const mediaDir = (kind: 'shots' | 'images'): string => {
  const d = join(dir(), kind)
  mkdirSync(d, { recursive: true, mode: 0o700 })
  return d
}

/** Written beside the real file, flushed, then swapped in, so a crash or power cut never leaves half a file. */
const writeAtomic = (path: string, data: Buffer | string): void => {
  const tmp = `${path}.tmp`
  const fd = openSync(tmp, 'w', 0o600)
  try {
    const bytes = Buffer.from(data)
    let off = 0
    while (off < bytes.length) off += writeSync(fd, bytes, off)
    fsyncSync(fd)
  } finally { closeSync(fd) }
  renameSync(tmp, path)
}

/** Fills in settings added by newer versions, and keeps every item that is still readable if one is not. */
export const parseState = (raw: unknown): Persisted => {
  const o = raw as Record<string, unknown> & { settings?: Record<string, unknown> }
  const base = defaultSettings()
  const old = (o?.settings ?? {}) as Partial<Settings>
  const settings = { ...base, ...old, remind: { ...base.remind, ...old.remind }, clipboard: { ...base.clipboard, ...old.clipboard }, shortcuts: { ...base.shortcuts, ...old.shortcuts } }
  const whole = Persisted.safeParse({ ...o, settings })
  if (whole.success) return whole.data
  const shape = Persisted.shape
  const list = <T>(v: unknown, item: z.ZodType<T>): T[] => (Array.isArray(v) ? v.flatMap(x => { const r = item.safeParse(x); return r.success ? [r.data] : [] }) : [])
  const or = <T>(v: unknown, kind: z.ZodType<T>, other: T): T => { const r = kind.safeParse(v); return r.success ? r.data : other }
  if (o?.version !== 1 || !Array.isArray(o.tasks) || !Array.isArray(o.routine)) throw new Error('not a plan')
  const fresh = emptyState(Date.now())
  return Persisted.parse({
    version: 1, settings: or(settings, shape.settings, { ...base, onboarded: true }),
    routine: list(o.routine, shape.routine.element), tasks: list(o.tasks, shape.tasks.element), workouts: list(o.workouts, shape.workouts.element), sessions: list(o.sessions, shape.sessions.element),
    notes: list(o.notes, shape.notes.element), shots: list(o.shots, shape.shots.element), quotes: list(o.quotes, shape.quotes.element), focusLog: list(o.focusLog, shape.focusLog.element),
    days: or(o.days, shape.days, {}), focus: or(o.focus, shape.focus, null), care: or(o.care, shape.care, fresh.care)
  })
}

const setAside = (name: string): void => {
  try { if (existsSync(file(name))) renameSync(file(name), file(`${name}.unreadable-${Date.now()}`)) } catch { /* leave it where it is */ }
}
const BUSY = new Set(['EBUSY', 'EPERM', 'EACCES', 'EAGAIN', 'EMFILE', 'EIO'])
export class FilesBusy extends Error {}
/** A file another program is holding is not a damaged file. Wait for it, and never replace it. */
const readPatiently = (name: string): Buffer => {
  for (let i = 0; ; i++) {
    try { return readFileSync(file(name)) } catch (e) {
      if (!BUSY.has((e as NodeJS.ErrnoException).code ?? '')) throw e
      if (i >= 10) throw new FilesBusy('Stokewick could not open its own files. Another program, such as a backup or antivirus tool, may be using them. Nothing was changed. Please try again in a minute.')
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200)
    }
  }
}

export interface Loaded { state: Persisted; secrets: Secrets; warning: string | null }

export class Store {
  private key: Buffer | null = null
  private timer: NodeJS.Timeout | null = null
  private pending: { state?: Persisted; secrets?: Secrets } = {}
  private vaultOk = true
  private newKey = false
  private failures = 0
  private settled = process.platform !== 'win32'
  constructor(private trouble: (failing: boolean) => void = () => undefined) {}

  load(now: number): Loaded {
    mkdirSync(dir(), { recursive: true, mode: 0o700 })
    let warning: string | null = null
    let state = emptyState(now)
    const tries = ['state.json', ...this.backups('state')].filter(name => existsSync(file(name)))
    if (tries.length) {
      const good = tries.find(name => { const raw = readPatiently(name); try { state = parseState(JSON.parse(raw.toString('utf8'))); return true } catch { return false } })
      if (good !== 'state.json') {
        setAside('state.json')
        // Written back at once, so closing the app right after a repair cannot lose it again.
        if (good) writeAtomic(file('state.json'), JSON.stringify(state))
        warning = good ? 'Your planner file was damaged, so the last good backup was restored.' : 'Your planner file could not be read. It was kept safe and a new one was started.'
      }
    }
    let secrets = emptySecrets()
    const vaults = ['vault.bin', ...this.backups('vault')].filter(name => existsSync(file(name)))
    const sealedKey = existsSync(file('vault.key')) ? readPatiently('vault.key') : null
    try { this.key = this.openKey(sealedKey) } catch { this.key = null }
    if (vaults.length) {
      const good = this.key && vaults.find(name => { const raw = readPatiently(name); try { secrets = Secrets.parse(JSON.parse(this.open(raw).toString('utf8'))); return true } catch { return false } })
      if (good !== 'vault.bin') {
        setAside('vault.bin')
        warning = good ? 'Your journal file was damaged, so the last good backup was restored.' : 'Your encrypted journal could not be opened with this computer\'s key. The file was kept, and a new journal was started.'
        if (good) writeAtomic(file('vault.bin'), readPatiently(good))
      }
    }
    if (!this.key) { setAside('vault.key'); try { this.key = this.openKey(null) } catch { /* reported below */ } }
    if (!this.key) this.vaultOk = false
    return { state, secrets, warning }
  }

  get encrypted(): boolean { return this.vaultOk }

  private backups(kind: 'state' | 'vault'): string[] { return readdirSync(dir()).filter(f => new RegExp(`^${kind}\\.\\d{4}-\\d{2}-\\d{2}\\.(?:json|bin)$`).test(f)).sort().reverse() }
  /** Keeps the first version of each day, for a week. */
  private backUp(kind: 'state' | 'vault', name: string): void {
    const copy = `${kind}.${dayKey(Date.now())}.${name.split('.').at(-1)}`
    if (!existsSync(file(name)) || existsSync(file(copy))) return
    copyFileSync(file(name), file(copy))
    for (const old of this.backups(kind).slice(7)) rmSync(file(old), { force: true })
  }

  private openKey(sealed: Buffer | null): Buffer | null {
    if (!safeStorage.isEncryptionAvailable()) return null
    if (sealed) {
      const key = Buffer.from(safeStorage.decryptString(sealed), 'base64')
      if (key.length !== 32) throw new Error('bad key')
      return key
    }
    this.newKey = true
    return randomBytes(32)
  }
  /**
   * On Windows the system key that protects ours reaches the disk a few seconds after the first launch.
   * Until then nothing encrypted is written, so a crash or forced restart cannot leave files nobody can open.
   */
  private keyIsSafe(): boolean {
    if (this.settled) return true
    try { this.settled = readFileSync(file('Local State'), 'utf8').includes('"encrypted_key"') } catch { /* not there yet */ }
    return this.settled
  }
  private seal(data: Buffer): Buffer {
    const iv = randomBytes(12)
    const c = createCipheriv('aes-256-gcm', this.key!, iv)
    const body = Buffer.concat([c.update(data), c.final()])
    return Buffer.concat([Buffer.from([1]), iv, c.getAuthTag(), body])
  }
  private open(blob: Buffer): Buffer {
    if (blob[0] !== 1 || blob.length < 29) throw new Error('bad vault')
    const d = createDecipheriv('aes-256-gcm', this.key!, blob.subarray(1, 13))
    d.setAuthTag(blob.subarray(13, 29))
    return Buffer.concat([d.update(blob.subarray(29)), d.final()])
  }

  save(state: Persisted | undefined, secrets: Secrets | undefined): void {
    if (state) this.pending.state = state
    if (secrets) this.pending.secrets = secrets
    this.timer ??= setTimeout(() => this.flush(), 250)
  }
  /** Each half is forgotten only once it is safely on disk. `last` is for quitting normally, when the system also writes its own files. */
  flush(last = false): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    let wait = 0
    const attempt = (f: () => void) => { try { f() } catch (e) { console.error('save failed', e); wait = 2000 } }
    attempt(() => {
      const { state } = this.pending
      if (!state) return
      this.backUp('state', 'state.json')
      writeAtomic(file('state.json'), JSON.stringify(state))
      if (this.pending.state === state) delete this.pending.state
    })
    attempt(() => {
      const { secrets } = this.pending
      if (!secrets || !this.key) return
      safeStorage.encryptString('x') // makes sure the system key exists
      if (!last && !this.keyIsSafe()) { wait ||= 1000; return }
      if (this.newKey) { writeAtomic(file('vault.key'), safeStorage.encryptString(this.key.toString('base64'))); this.newKey = false }
      this.backUp('vault', 'vault.bin')
      writeAtomic(file('vault.bin'), this.seal(Buffer.from(JSON.stringify(secrets))))
      if (this.pending.secrets === secrets) delete this.pending.secrets
    })
    const bad = wait === 2000
    if (bad !== this.failures > 0) this.trouble(bad)
    this.failures = bad ? this.failures + 1 : 0
    if (wait && !last) this.timer = setTimeout(() => this.flush(), wait)
  }
  /** Removes pictures nobody uses any more, such as a face that was chosen and then cancelled. */
  sweep(keep: Array<string | null>): void {
    try { const d = mediaDir('images'); for (const f of readdirSync(d)) if (!keep.includes(f)) rmSync(join(d, f), { force: true }) } catch { /* next time */ }
  }
  erase(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.pending = {}
    for (const f of readdirSync(dir())) if (/^(state|vault)\./.test(f)) rmSync(file(f), { force: true })
    for (const k of ['shots', 'images'] as const) rmSync(join(dir(), k), { recursive: true, force: true })
    this.key = this.openKey(null)
  }
}
