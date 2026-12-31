import { app, safeStorage } from 'electron'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { closeSync, copyFileSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, writeSync } from 'node:fs'
import { join } from 'node:path'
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

/** Fills in settings added by newer versions, so old files keep loading. */
export const parseState = (raw: unknown): Persisted => {
  const o = raw as { settings?: Record<string, unknown> }
  const base = defaultSettings()
  const old = (o?.settings ?? {}) as Partial<Settings>
  const merged = { ...base, ...old, remind: { ...base.remind, ...old.remind }, clipboard: { ...base.clipboard, ...old.clipboard }, shortcuts: { ...base.shortcuts, ...old.shortcuts } }
  return Persisted.parse({ ...o, settings: merged })
}

const setAside = (name: string): void => {
  try { if (existsSync(file(name))) renameSync(file(name), file(`${name}.unreadable-${Date.now()}`)) } catch { /* leave it where it is */ }
}

export interface Loaded { state: Persisted; secrets: Secrets; warning: string | null }

export class Store {
  private key: Buffer | null = null
  private timer: NodeJS.Timeout | null = null
  private pending: { state?: Persisted; secrets?: Secrets } = {}
  private vaultOk = true
  private newKey = false
  private settled = process.platform !== 'win32'

  load(now: number): Loaded {
    mkdirSync(dir(), { recursive: true, mode: 0o700 })
    let warning: string | null = null
    let state = emptyState(now)
    const tries = ['state.json', ...this.backups()].filter(name => existsSync(file(name)))
    if (tries.length) {
      const good = tries.find(name => { try { state = parseState(JSON.parse(readFileSync(file(name), 'utf8'))); return true } catch { return false } })
      if (good !== 'state.json') {
        setAside('state.json')
        // Written back at once, so closing the app right after a repair cannot lose it again.
        if (good) writeAtomic(file('state.json'), JSON.stringify(state))
        warning = good ? 'Your planner file was damaged, so the last good backup was restored.' : 'Your planner file could not be read. It was kept safe and a new one was started.'
      }
    }
    let secrets = emptySecrets()
    try {
      this.key = this.openKey()
      if (this.key && existsSync(file('vault.bin'))) secrets = Secrets.parse(JSON.parse(this.open(readFileSync(file('vault.bin'))).toString('utf8')))
    } catch {
      // Never overwrite an encrypted journal we failed to open: keep both files and start a fresh pair.
      setAside('vault.bin'); setAside('vault.key')
      this.key = null
      try { this.key = this.openKey() } catch { this.vaultOk = false }
      warning = 'Your encrypted journal could not be opened with this computer\'s key. The file was kept, and a new journal was started.'
    }
    if (!this.key) this.vaultOk = false
    return { state, secrets, warning }
  }

  get encrypted(): boolean { return this.vaultOk }

  private backups(): string[] { return existsSync(dir()) ? readdirSync(dir()).filter(f => /^state\.\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse() : [] }

  private openKey(): Buffer | null {
    if (!safeStorage.isEncryptionAvailable()) return null
    const path = file('vault.key')
    if (existsSync(path)) {
      const key = Buffer.from(safeStorage.decryptString(readFileSync(path)), 'base64')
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
  /** `last` is for quitting normally, when the system is about to write its own files too. */
  flush(last = false): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    const { state, secrets } = this.pending
    this.pending = {}
    if (state) {
      const today = `state.${dayKey(Date.now())}.json`
      if (existsSync(file('state.json')) && !existsSync(file(today))) {
        copyFileSync(file('state.json'), file(today))
        for (const old of this.backups().slice(7)) rmSync(file(old), { force: true })
      }
      writeAtomic(file('state.json'), JSON.stringify(state))
    }
    if (secrets && this.key) {
      safeStorage.encryptString('x') // makes sure the system key exists
      if (!last && !this.keyIsSafe()) {
        this.pending.secrets = secrets
        this.timer = setTimeout(() => this.flush(), 1000)
        return
      }
      if (this.newKey) { writeAtomic(file('vault.key'), safeStorage.encryptString(this.key.toString('base64'))); this.newKey = false }
      writeAtomic(file('vault.bin'), this.seal(Buffer.from(JSON.stringify(secrets))))
    }
  }
  erase(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.pending = {}
    for (const f of readdirSync(dir())) if (/^(state|vault)\./.test(f)) rmSync(file(f), { force: true })
    for (const k of ['shots', 'images'] as const) rmSync(join(dir(), k), { recursive: true, force: true })
    this.key = this.openKey()
  }
}
