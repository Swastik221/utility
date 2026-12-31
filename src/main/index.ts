import { app, BrowserWindow, clipboard, ClipboardItem, dialog, globalShortcut, ipcMain, Menu, nativeImage, nativeTheme, powerMonitor, screen, systemPreferences, Tray, type IpcMainInvokeEvent } from 'electron'
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { Action, addClip, pruneClips, reduce, revert, UNDOABLE, type Core } from '@shared/actions'
import { answer } from '@shared/assistant'
import { Command, type Page, type Result, type Role } from '@shared/ipc'
import { focusEnded, nextNudge, type Nudge } from '@shared/nudges'
import { stageFor, type Anchor } from '@shared/wheel'
import { focusLeft } from '@shared/schedule'
import { emptySecrets, emptyState, Secrets, type AppState, type CalendarStatus, type Meeting } from '@shared/schema'
import { looksSecret } from '@shared/secrets'
import { character } from '@shared/voice'
import { cleanUrl, fetchCalendar } from './calendar'
import { readSafely } from './calendar-host'
import { Capture, importImage, openScreenSettings, saveShot, screenAllowed } from './capture'
import { Mascot } from './mascot'
import { mediaDir, parseState, Store } from './store'
import { lockDown, makeMain, makePanel, makeQuick, openLink, overlay, registerScheme, roleOf, trusted } from './windows'

const mac = process.platform === 'darwin'
const RELEASES = 'https://github.com/Swastik221/stoic-releases/releases'
// The test run never touches the real keychain. This switch is ignored in the packaged app.
if (!app.isPackaged && process.env.STOIC_TEST) app.commandLine.appendSwitch('use-mock-keychain')

app.setName('Stoic')
app.setAboutPanelOptions({ applicationName: 'Stoic', copyright: '© 2026 Swastik', credits: 'Built by Swastik, with coffee' })
app.setAppUserModelId('com.swastik221.stoic')
app.enableSandbox()
registerScheme()
if (!app.requestSingleInstanceLock()) app.quit()
else void app.whenReady().then(start).catch(e => { console.error(e); dialog.showErrorBox('Stoic could not start', String(e instanceof Error ? e.message : e)); app.exit(1) })

const uid = () => randomUUID()

function start(): void {
  lockDown()
  const store = new Store(failing => { notice = failing ? 'Your changes cannot be saved right now. Check that the disk is not full. Stoic keeps trying, so please leave it open.' : null; broadcast() })
  const loaded = store.load(Date.now())
  let core: Core = { ...loaded.state, journal: loaded.secrets.journal, clips: pruneClips(loaded.secrets.clips, Date.now(), loaded.state.settings.clipboard.keepDays), meetings: [] }
  let calendarUrl = loaded.secrets.calendarUrl
  let passcode = loaded.secrets.passcode
  let calendar: CalendarStatus = { connected: calendarUrl !== '', host: hostOf(calendarUrl), checkedAt: null, error: null }
  let unlocked = passcode === null
  let tries = 0
  let blockedUntil = 0
  let shortcutErrors: string[] = []
  let notice = loaded.warning ?? (store.encrypted ? null : 'This computer cannot encrypt files right now, so your journal and clipboard history will not be saved. Everything else works.')
  let history: Array<{ id: number; before: Core; after: Core; whole?: boolean }> = []
  let undoId = 0
  let nudge: Nudge | null = null
  let nudgeTimer: NodeJS.Timeout | null = null
  let main: BrowserWindow | null = null
  let panel: BrowserWindow | null = null
  let quick: BrowserWindow | null = null
  let panelOpen = false
  let peek = false
  let peekTimer: NodeJS.Timeout | null = null
  let shutAt = 0
  let anchor: Anchor | null = null
  let quitting = false
  let ready = false
  let firstPage: Page | null = null
  let quickPage: Page = 'today'
  let queued = false
  const picks = new Map<string, string>()
  const capture = new Capture()
  const reduced = () => core.settings.motion === 'reduced' || systemReduced()
  const mascot = new Mascot({ wander: () => core.settings.wander, busy: () => panelOpen || nudge !== null, reduced, moved: () => { if (panel?.isVisible()) placePanel() } })

  // ---------- State ----------
  const viewFor = (role: Role): AppState => {
    const { journal, clips, ...rest } = core
    // The journal is only ever sent to the main window, and only while it is unlocked.
    return {
      ...rest, journal: role === 'main' && unlocked ? journal : [], clips: role === 'capture' || role === 'mascot' ? [] : clips,
      calendar, journalLocked: !unlocked, hasPasscode: passcode !== null, canTouchId: mac && systemPreferences.canPromptTouchID(),
      platform: mac ? 'mac' : process.platform === 'win32' ? 'windows' : 'other', appVersion: app.getVersion(), shortcutErrors, notice: role === 'main' ? notice : null
    }
  }
  const broadcast = () => {
    if (queued) return
    queued = true
    setImmediate(() => {
      queued = false
      for (const w of BrowserWindow.getAllWindows()) { const r = roleOf(w.webContents); if (r && r !== 'capture') w.webContents.send('state', viewFor(r)) }
      refreshTray()
    })
  }
  const secrets = (): Secrets => ({ version: 1, journal: core.journal, clips: core.clips, calendarUrl, passcode })
  const commit = (next: Core) => {
    const old = core
    core = next
    const { journal, clips, meetings: _m, ...state } = next
    store.save(state, journal !== old.journal || clips !== old.clips ? secrets() : undefined)
    if (next.settings !== old.settings) applySettings(old.settings)
    broadcast()
  }
  const act = (a: Action): Result => {
    const before = core
    if (a.type.startsWith('journal.') && !unlocked) return { ok: false, message: 'The journal is locked.' }
    const next = reduce(core, a, Date.now(), uid)
    if (next === core) return { ok: true }
    if (UNDOABLE.has(a.type)) history = [...history, { id: ++undoId, before, after: next }].slice(-20)
    commit(next)
    if (a.type === 'task.done' && a.done) react('happy')
    if (a.type === 'session.finish') react('happy')
    if (a.type === 'note.save') react('eat')
    if (a.type === 'shot.remove') { const shot = before.shots.find(s => s.id === a.id); if (shot) void rm(join(mediaDir('shots'), shot.file), { force: true }) }
    if (a.type === 'focus.start') { nudge = null; showNudge(null) }
    return UNDOABLE.has(a.type) ? { ok: true, undo: undoId } : { ok: true }
  }
  const undo = (id: number): Result => {
    const last = history.find(h => h.id === id)
    if (!last) return { ok: false, message: 'That can no longer be undone.' }
    history = history.filter(h => h !== last)
    // A restored backup is swapped back whole. Anything else reverses just that one change.
    const next = last.whole ? { ...last.before, meetings: core.meetings } : revert(core, last.before, last.after)
    commit(unlocked ? next : { ...next, journal: core.journal })
    return { ok: true, message: 'Undone.' }
  }
  // Words still being typed are saved before the journal locks or the app closes.
  let flushed: (() => void) | null = null
  const settle = (): Promise<void> => new Promise(done => {
    if (!main || main.isDestroyed() || main.webContents.isLoading()) return done()
    const t = setTimeout(() => flushed?.(), 700)
    flushed = () => { clearTimeout(t); flushed = null; done() }
    main.webContents.send('flush')
  })
  const lockUp = async () => { if (!passcode || !unlocked) return; await settle(); unlocked = false; broadcast() }
  const react = (r: 'happy' | 'eat') => mascot.win?.webContents.send('react', r)

  // ---------- Windows ----------
  const openMain = (page?: Page) => {
    if (!main || main.isDestroyed()) {
      firstPage = page ?? null
      main = makeMain(core.settings.theme)
      const w = main
      w.once('ready-to-show', () => w.show())
      w.on('close', e => { if (!quitting && (mac || mascot.out)) { e.preventDefault(); w.hide(); void lockUp() } })
      w.on('session-end', () => { ready = true; store.flush(true) })
      w.on('closed', () => { main = null; if (!mac && !mascot.out && !quitting) app.quit() })
      return
    }
    if (main.isMinimized()) main.restore()
    main.show(); main.focus()
    if (page) main.webContents.send('page', page)
  }
  const showing = () => ({ nudge, open: panelOpen, peek, anchor })
  const tell = () => { panel?.webContents.send('nudge', showing()); mascot.win?.webContents.send('nudge', showing()) }
  /** Moves the see-through stage with the mascot, and tells it where the mascot stands. */
  const placePanel = () => {
    if (!panel || panel.isDestroyed()) return
    const s = stageFor(mascot.area(), mascot.bounds()), b = panel.getBounds()
    if (s.bounds.x !== b.x || s.bounds.y !== b.y || s.bounds.width !== b.width || s.bounds.height !== b.height) panel.setBounds(s.bounds)
    if (JSON.stringify(s.anchor) !== JSON.stringify(anchor)) { anchor = s.anchor; tell() }
  }
  const solidPanel = (solid: boolean) => { if (panel && !panel.isDestroyed()) panel.setIgnoreMouseEvents(!solid, { forward: true }) }
  const showPanel = () => {
    if (!mascot.out) return
    if (!panel || panel.isDestroyed()) {
      panel = makePanel()
      const p = panel
      p.setContentProtection(core.settings.hideFromCapture)
      p.on('closed', () => { panel = null; panelOpen = false; peek = false })
      // Clicking anywhere else puts the actions away
      p.on('blur', () => { if (panelOpen && !capture.busy) { shutAt = Date.now(); closePanel() } })
      p.once('ready-to-show', () => showPanel())
      placePanel(); solidPanel(false)
      return
    }
    placePanel(); tell()
    if (panel.webContents.isLoading()) return
    if (panelOpen) { panel.show(); panel.focus() } else if (nudge || peek) { if (!panel.isVisible()) panel.showInactive() }
  }
  /** Hidden a moment late, so whatever was showing can leave gracefully. */
  const rest = () => { tell(); solidPanel(false); setTimeout(() => { if (!panelOpen && !nudge && !peek) panel?.hide() }, 220) }
  const closePanel = () => { panelOpen = false; if (nudge) { solidPanel(false); showPanel() } else rest() }
  const togglePanel = () => { if (panelOpen) closePanel(); else if (Date.now() - shutAt > 300) {
    panelOpen = true; peek = false
    // Reaching for the mascot answers whatever it was saying, except a meeting that is about to start
    if (nudge && nudge.kind !== 'meeting') showNudge(null)
    showPanel()
  } }
  /** Resting the pointer on the mascot shows the time, but only when something is running. */
  const hover = (on: boolean) => {
    if (peekTimer) clearTimeout(peekTimer)
    const running = core.focus !== null || core.tasks.some(t => t.startedAt !== null && !t.doneAt)
    if (on && (!running || panelOpen || nudge || mascot.held)) return
    if (on === peek) return
    peekTimer = setTimeout(() => { if (on && (panelOpen || nudge || mascot.held)) return; peek = on; if (on) showPanel(); else if (!panelOpen && !nudge) rest() }, on ? 140 : 180)
  }
  const showNudge = (n: Nudge | null) => {
    if (nudgeTimer) clearTimeout(nudgeTimer)
    nudgeTimer = null
    nudge = n
    if (!n) { if (panelOpen) tell(); else rest(); return }
    peek = false
    showPanel()
    nudgeTimer = setTimeout(() => showNudge(null), n.kind === 'meeting' || n.kind === 'focus' ? 120_000 : 45_000)
  }
  const callMascot = (out: boolean) => {
    if (out) mascot.show(core.settings.mascotSize, core.settings.hideFromCapture)
    else { panelOpen = false; peek = false; showNudge(null); panel?.hide(); mascot.hide() }
    if (!out && !mac && (!main || !main.isVisible())) openMain()
  }
  const toggleQuick = (seed?: string) => {
    if (quick?.isVisible() && seed === undefined) { quick.hide(); return }
    if (!quick || quick.isDestroyed()) { quick = makeQuick(); quick.on('blur', () => quick?.hide()); quick.on('closed', () => { quick = null }) }
    const q = quick
    const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
    const go = () => { q.setBounds({ x: Math.round(area.x + (area.width - 640) / 2), y: Math.round(area.y + area.height * 0.2), width: 640, height: q.getBounds().height }); q.show(); q.focus(); q.webContents.send('page', quickPage) }
    quickPage = seed === 'note' ? 'utilities' : 'today'
    if (q.webContents.isLoading()) q.once('ready-to-show', go); else go()
  }

  // ---------- Settings that reach outside the app ----------
  const applyShortcuts = () => {
    globalShortcut.unregisterAll()
    shortcutErrors = []
    const s = core.settings.shortcuts
    const bind = (name: string, keys: string, f: () => void) => {
      if (!keys) return
      try { if (!globalShortcut.register(keys, f)) shortcutErrors.push(name) } catch { shortcutErrors.push(name) }
    }
    // Test runs on a person's own computer must not take over their keys.
    if (!core.settings.onboarded || (!app.isPackaged && process.env.STOIC_TEST && !process.env.CI)) return
    bind('quick', s.quick, () => toggleQuick())
    bind('screenshot', s.screenshot, () => void takeShot('area'))
    bind('note', s.note, () => toggleQuick('note'))
    bind('focus', s.focus, () => act(core.focus ? { type: 'focus.stop' } : { type: 'focus.start', kind: 'focus', minutes: core.settings.focusMinutes, taskId: null }))
    bind('mascot', s.mascot, () => act({ type: 'settings.patch', patch: { mascotOut: !core.settings.mascotOut } }))
  }
  const applySettings = (old?: AppState['settings']) => {
    const s = core.settings
    if (!old || old.shortcuts !== s.shortcuts && JSON.stringify(old.shortcuts) !== JSON.stringify(s.shortcuts) || old.onboarded !== s.onboarded) applyShortcuts()
    if (!old || old.theme !== s.theme) {
      nativeTheme.themeSource = s.theme === 'larpers' ? 'dark' : 'light'
      if (main && !main.isDestroyed()) { main.setBackgroundColor(s.theme === 'larpers' ? '#0b0a0a' : '#f7f7f4'); if (!mac) main.setTitleBarOverlay(overlay(s.theme)) }
    }
    const shown = s.mascotOut && s.onboarded
    if (shown !== mascot.out) callMascot(shown)
    else if (shown && old && (old.mascotSize !== s.mascotSize)) { mascot.hide(); callMascot(true) }
    if (old && old.hideFromCapture !== s.hideFromCapture) for (const w of [mascot.win, panel]) w?.setContentProtection(s.hideFromCapture)
    if (app.isPackaged && (!old || old.launchAtLogin !== s.launchAtLogin)) app.setLoginItemSettings({ openAtLogin: s.launchAtLogin, args: ['--at-login'] })
    if (old && old.quiet !== s.quiet && s.quiet) showNudge(null)
    if (!old || old.clipboard.enabled !== s.clipboard.enabled) void safeRead().then(t => { lastClip = t })
  }

  // ---------- Tray ----------
  let tray: Tray | null = null
  let trayKey = ''
  const trayMenu = () => Menu.buildFromTemplate([
    { label: 'Open Stoic', click: () => openMain('today') },
    { label: core.settings.mascotOut ? `Call ${mascotName()} back` : `Send ${mascotName()} out`, enabled: core.settings.onboarded, click: () => act({ type: 'settings.patch', patch: { mascotOut: !core.settings.mascotOut } }) },
    { label: 'Quiet mode', type: 'checkbox', checked: core.settings.quiet, click: () => act({ type: 'settings.patch', patch: { quiet: !core.settings.quiet } }) },
    { type: 'separator' },
    { label: 'Ask or add', click: () => toggleQuick('ask') },
    { label: 'Take a screenshot', click: () => void takeShot('area') },
    { type: 'separator' },
    { label: 'Settings', click: () => openMain('settings') },
    { label: 'Quit Stoic', click: () => app.quit() }
  ])
  const mascotName = () => (core.settings.mascot === 'custom' ? core.settings.customFaceName || 'My hero' : character(core.settings.mascot).name)
  const refreshTray = () => {
    if (!tray) return
    const k = `${core.settings.mascotOut}${mascotName()}${core.settings.quiet}${core.settings.onboarded}`
    if (k === trayKey) return
    trayKey = k
    tray.setContextMenu(trayMenu())
  }
  const makeTray = () => {
    const path = join(app.getAppPath(), 'build', mac ? 'trayTemplate.png' : 'icon.png')
    let img = nativeImage.createFromPath(path)
    if (img.isEmpty()) return
    if (!mac) img = img.resize({ width: 32, height: 32, quality: 'best' })
    tray = new Tray(img)
    tray.setToolTip('Stoic')
    if (!mac) tray.on('click', () => openMain())
    refreshTray()
  }

  // ---------- Utilities ----------
  const takeShot = async (mode: 'screen' | 'area' | 'window'): Promise<Result> => {
    if (capture.busy) return { ok: false, message: 'A capture is already open.' }
    if (!await screenAllowed()) return { ok: false, message: 'Your Mac needs your permission first. In System Settings, open Privacy and Security, then Screen Recording, and switch on Stoic. Then open Stoic again.' }
    if (panelOpen) { panelOpen = false; tell(); panel?.hide() }
    quick?.hide()
    try {
      await new Promise(r => setTimeout(r, 120))
      const img = await capture.take(mode)
      if (!img) return { ok: true }
      const now = Date.now()
      const n = core.shots.length + 1
      const shot = await saveShot(img, `Screenshot ${n}`, now)
      const active = core.tasks.find(t => t.startedAt && !t.doneAt)
      commit({ ...core, shots: [{ ...shot, taskId: active?.id ?? null }, ...core.shots].slice(0, 5000) })
      await copyImage(img)
      react('eat')
      return { ok: true, message: active ? `Saved, copied and attached to "${active.title}".` : 'Saved and copied.' }
    } catch {
      return { ok: false, message: mac ? 'Your Mac did not allow a screenshot. Allow Stoic under Screen Recording in System Settings.' : 'The screen could not be captured. Try again.' }
    }
  }
  const copyImage = (img: Electron.NativeImage) => clipboard.write([new ClipboardItem({ 'image/png': new Blob([new Uint8Array(img.toPNG())], { type: 'image/png' }) })])
  const copyText = async (text: string) => { lastClip = text; await clipboard.writeText(text) }
  const safeRead = async (): Promise<string> => { try { return (await clipboard.readText()).slice(0, 50_001) } catch { return '' } }
  // Password managers mark what they copy. Anything marked is never read into the history.
  const isMarked = async (): Promise<boolean> => {
    const kinds = mac ? ['org.nspasteboard.ConcealedType', 'org.nspasteboard.TransientType'] : ['ExcludeClipboardContentFromMonitorProcessing', 'CanIncludeInClipboardHistory', 'Clipboard Viewer Ignore']
    for (const k of kinds) { try { if (await clipboard.has(`electron application/osclipboard;format="${k}"`)) return true } catch { /* format unknown on this system */ } }
    return false
  }
  let lastClip = ''
  let watching = false
  const watchClipboard = async () => {
    if (!core.settings.clipboard.enabled || watching) return
    watching = true
    try {
      const text = await safeRead()
      if (!text.trim() || text === lastClip) return
      lastClip = text
      if (await isMarked() || text.length > 50_000 || looksSecret(text) || !core.settings.clipboard.enabled) return
      commit({ ...core, clips: addClip(core.clips, text, Date.now(), uid, core.settings.clipboard.keepDays) })
    } finally { watching = false }
  }

  // ---------- Calendar ----------
  let loadingCalendar = false
  const refreshCalendar = async (): Promise<Result> => {
    if (!calendarUrl || loadingCalendar) return { ok: false }
    loadingCalendar = true
    const from = calendarUrl
    try {
      const meetings: Meeting[] = await fetchCalendar(from, readSafely)
      if (calendarUrl !== from) return { ok: false }
      calendar = { connected: true, host: hostOf(from), checkedAt: Date.now(), error: null }
      core = { ...core, meetings }
      return { ok: true, message: `Connected. ${meetings.length === 1 ? 'One event' : `${meetings.length} events`} in the next two weeks.` }
    } catch (e) {
      const m = e instanceof Error && !/fetch failed|aborted|timeout/i.test(e.message) ? e.message : 'Could not reach your calendar. It will be tried again.'
      calendar = { ...calendar, error: m }
      return { ok: false, message: m }
    } finally { loadingCalendar = false; broadcast() }
  }

  // ---------- Passcode ----------
  const hashOf = (code: string, salt: string) => scryptSync(code.normalize('NFKC'), Buffer.from(salt, 'base64'), 32, { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 })
  const matches = (code: string): boolean => {
    if (!passcode) return true
    const right = timingSafeEqual(hashOf(code, passcode.salt), Buffer.from(passcode.hash, 'base64'))
    tries = right ? 0 : tries + 1
    if (tries >= 5) blockedUntil = Date.now() + Math.min(15 * 60_000, 30_000 * 2 ** (tries - 5))
    return right
  }
  const wait = (): Result | null => (Date.now() < blockedUntil ? { ok: false, message: `Too many tries. Wait ${Math.ceil((blockedUntil - Date.now()) / 1000)} seconds.` } : null)

  // ---------- Commands ----------
  const run = async (c: Command, role: Role): Promise<Result> => {
    switch (c.type) {
      case 'open': panelOpen = false; if (!nudge) rest(); quick?.hide(); openMain(c.page); return { ok: true }
      case 'panel.toggle': togglePanel(); return { ok: true }
      case 'panel.close': closePanel(); return { ok: true }
      case 'panel.solid': if (panelOpen || nudge) solidPanel(c.solid); return { ok: true }
      case 'quick.close': quick?.hide(); return { ok: true }
      case 'quick.size': if (quick && role === 'quick') quick.setBounds({ ...quick.getBounds(), width: 640, height: Math.round(c.height) }); return { ok: true }
      case 'mascot.menu': trayMenu().popup(); return { ok: true }
      case 'mascot.solid': mascot.setSolid(c.solid); hover(c.solid); return { ok: true }
      case 'mascot.grab': mascot.grab(c.on); if (c.on) hover(false); return { ok: true }
      case 'nudge.press': {
        const n = nudge
        if (!n || n.key !== c.key) return { ok: false }
        const b = n.buttons[c.index]
        showNudge(null)
        if (!b) return { ok: true }
        for (const a of b.actions) act(a)
        if (b.open === 'link') { if (n.link) await openLink(n.link) }
        else if (b.open) openMain(b.open === 'today' ? 'today' : b.open)
        return { ok: true }
      }
      case 'capture': return takeShot(c.mode)
      case 'capture.area': capture.area(c); return { ok: true }
      case 'capture.window': await capture.window(c.id); return { ok: true }
      case 'capture.cancel': capture.cancel(); return { ok: true }
      case 'shot.copy': { const s = core.shots.find(x => x.id === c.id); if (!s) return { ok: false }; const img = nativeImage.createFromPath(join(mediaDir('shots'), s.file)); if (img.isEmpty()) return { ok: false, message: 'The picture file is missing.' }; await copyImage(img); return { ok: true, message: 'Copied.' } }
      case 'shot.export': {
        const s = core.shots.find(x => x.id === c.id)
        if (!s) return { ok: false }
        const r = await dialog.showSaveDialog(main!, { defaultPath: join(app.getPath('downloads'), `${s.name.replace(/[^\w .-]+/g, '-') || 'screenshot'}.png`), filters: [{ name: 'PNG image', extensions: ['png'] }] })
        if (r.canceled || !r.filePath) return { ok: true }
        await writeFile(r.filePath, await readFile(join(mediaDir('shots'), s.file)))
        return { ok: true, message: 'Saved.' }
      }
      case 'clip.copy': { const x = core.clips.find(y => y.id === c.id); if (!x) return { ok: false }; await copyText(x.text); return { ok: true, message: 'Copied.' } }
      case 'text.copy': await copyText(c.text); return { ok: true, message: 'Copied.' }
      case 'meeting.join': { const m = core.meetings.find(x => x.id === c.id); return { ok: !!m?.link && await openLink(m.link) } }
      case 'calendar.connect': {
        const u = cleanUrl(c.url)
        if (!u) return { ok: false, message: 'That does not look like a calendar link. It should start with https:// and end in .ics.' }
        const old = calendarUrl
        calendarUrl = u.href
        calendar = { connected: false, host: u.hostname, checkedAt: null, error: null }
        const r = await refreshCalendar()
        if (r.ok) { store.save(undefined, secrets()); return r }
        calendarUrl = old
        calendar = { connected: old !== '', host: hostOf(old), checkedAt: null, error: null }
        broadcast()
        return r
      }
      case 'calendar.disconnect': calendarUrl = ''; calendar = { connected: false, host: '', checkedAt: null, error: null }; core = { ...core, meetings: [] }; store.save(undefined, secrets()); broadcast(); return { ok: true, message: 'Disconnected.' }
      case 'calendar.refresh': return refreshCalendar()
      case 'journal.lock': await lockUp(); return { ok: true }
      case 'journal.unlock': {
        const w = wait()
        if (w) return w
        if (c.passcode === null) {
          if (!mac || !systemPreferences.canPromptTouchID()) return { ok: false, message: 'Touch ID is not available.' }
          try { await systemPreferences.promptTouchID('open your journal') } catch { return { ok: false, message: 'Touch ID did not match.' } }
        } else if (!matches(c.passcode)) return { ok: false, message: 'That passcode is not right.' }
        unlocked = true
        broadcast()
        return { ok: true }
      }
      case 'journal.passcode': {
        const w = wait()
        if (w) return w
        if (!matches(c.current)) return { ok: false, message: 'The current passcode is not right.' }
        if (c.next && c.next.length < 4) return { ok: false, message: 'Use at least 4 characters.' }
        if (c.next) { const salt = randomBytes(16).toString('base64'); passcode = { salt, hash: hashOf(c.next, salt).toString('base64') } } else passcode = null
        unlocked = true
        store.save(undefined, secrets())
        broadcast()
        return { ok: true, message: c.next ? 'Passcode set. There is no way to recover it, so keep it somewhere safe.' : 'Passcode removed.' }
      }
      case 'image.pick': {
        const r = await dialog.showOpenDialog(main!, { properties: ['openFile'], filters: [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }] })
        if (r.canceled || !r.filePaths[0]) return { ok: true }
        const img = await importImage(r.filePaths[0], c.use === 'cover' ? 2000 : 1000)
        if (!img) return { ok: false, message: 'That picture could not be read. Try a PNG or JPEG.' }
        if (c.use === 'cover') { await dropImage(core.settings.coverFile); act({ type: 'settings.patch', patch: { cover: 'custom', coverFile: img.file } }); return { ok: true } }
        picks.set(img.file, img.file)
        return { ok: true, token: img.file }
      }
      case 'face.save': {
        const file = picks.get(c.token)
        if (!file) return { ok: false, message: 'Choose a picture first.' }
        const img = nativeImage.createFromPath(join(mediaDir('images'), file))
        const { width, height } = img.getSize()
        const w = Math.max(8, Math.min(width, Math.round(c.size * width))), h = Math.max(9, Math.min(height, Math.round(w * 1.125)))
        const x = Math.min(width - w, Math.round(c.x * width)), y = Math.min(height - h, Math.round(c.y * height))
        const face = `${uid()}.png`
        await writeFile(join(mediaDir('images'), face), img.crop({ x: Math.max(0, x), y: Math.max(0, y), width: w, height: h }).resize({ width: 256, height: 288, quality: 'best' }).toPNG(), { mode: 0o600 })
        picks.delete(c.token)
        await dropImage(file); await dropImage(core.settings.customFace)
        act({ type: 'settings.patch', patch: { mascot: 'custom', customFace: face, customFaceName: c.name.trim() || 'My hero' } })
        return { ok: true, message: `${c.name.trim() || 'Your hero'} is ready.` }
      }
      case 'data.export': {
        if (!unlocked) return { ok: false, message: 'Unlock the journal first, because the backup includes it.' }
        const r = await dialog.showSaveDialog(main!, { defaultPath: join(app.getPath('documents'), 'stoic-backup.json'), filters: [{ name: 'Stoic backup', extensions: ['json'] }] })
        if (r.canceled || !r.filePath) return { ok: true }
        const { journal, clips: _c, meetings: _m, ...state } = core
        await writeFile(r.filePath, JSON.stringify({ app: 'stoic', state, journal }, null, 2), { mode: 0o600 })
        return { ok: true, message: 'Backup saved. It is not encrypted, so keep it somewhere private.' }
      }
      case 'data.import': {
        if (!unlocked) return { ok: false, message: 'Unlock the journal first.' }
        const r = await dialog.showOpenDialog(main!, { properties: ['openFile'], filters: [{ name: 'Stoic backup', extensions: ['json'] }] })
        if (r.canceled || !r.filePaths[0]) return { ok: true }
        try {
          const raw = JSON.parse(await readFile(r.filePaths[0], 'utf8')) as { app?: string; state?: unknown; journal?: unknown }
          if (raw.app !== 'stoic') throw new Error()
          const state = parseState(raw.state)
          const journal = Secrets.shape.journal.parse(raw.journal)
          const before = core
          // Pictures are not part of a backup, so only ones still on this computer are kept.
          const has = (kind: 'shots' | 'images', f: string | null) => f !== null && existsSync(join(mediaDir(kind), f))
          const s = state.settings
          commit({ ...core, ...state, journal, shots: state.shots.filter(x => has('shots', x.file)), settings: { ...s, customFace: has('images', s.customFace) ? s.customFace : null, mascot: s.mascot === 'custom' && !has('images', s.customFace) ? 'ronin' : s.mascot, coverFile: has('images', s.coverFile) ? s.coverFile : null, cover: s.cover === 'custom' && !has('images', s.coverFile) ? 'generated' : s.cover } })
          history = [{ id: ++undoId, before, after: core, whole: true }]
          return { ok: true, message: 'Backup restored.', undo: undoId }
        } catch { return { ok: false, message: 'That file is not a Stoic backup, so nothing was changed.' } }
      }
      case 'journal.export': {
        if (!unlocked) return { ok: false, message: 'Unlock the journal first.' }
        const r = await dialog.showSaveDialog(main!, { defaultPath: join(app.getPath('documents'), 'journal.md'), filters: [{ name: 'Text', extensions: ['md'] }] })
        if (r.canceled || !r.filePath) return { ok: true }
        await writeFile(r.filePath, [...core.journal].reverse().map(e => `# ${e.day}\n\n${e.mood ? `Mood: ${e.mood}\n\n` : ''}${e.text}\n${e.tags.length ? `\n${e.tags.map(t => `#${t}`).join(' ')}\n` : ''}`).join('\n'), { mode: 0o600 })
        return { ok: true, message: 'Journal saved as a text file. It is not encrypted.' }
      }
      case 'data.erase': {
        const r = await dialog.showMessageBox(main!, { type: 'warning', buttons: ['Cancel', 'Erase everything'], defaultId: 0, cancelId: 0, message: 'Erase everything in Stoic?', detail: 'This deletes your plans, journal, workouts, notes, screenshots and backups from this computer. It cannot be undone.' })
        if (r.response !== 1) return { ok: true }
        store.erase(); history = []; calendarUrl = ''; passcode = null; unlocked = true
        calendar = { connected: false, host: '', checkedAt: null, error: null }
        const old = core.settings
        core = { ...emptyState(Date.now()), ...pickSecrets(), meetings: [] }
        applySettings(old); broadcast()
        return { ok: true }
      }
      case 'screen.permission': if (mac) await openScreenSettings(); return { ok: true }
      case 'update.check': {
        try {
          const res = await fetch('https://api.github.com/repos/Swastik221/stoic-releases/releases/latest', { signal: AbortSignal.timeout(10_000), headers: { accept: 'application/vnd.github+json' } })
          if (!res.ok) throw new Error()
          const { tag_name: tag } = z.object({ tag_name: z.string().regex(/^v\d+\.\d+\.\d+$/) }).parse(await res.json())
          const [a, b] = [tag.slice(1), app.getVersion()].map(v => v.split('.').map(Number)) as [number[], number[]]
          const newer = a.some((n, i) => n > b[i]! && a.slice(0, i).every((m, j) => m === b[j]))
          if (newer) await openLink(`${RELEASES}/latest`)
          return { ok: true, message: newer ? `Version ${tag.slice(1)} is out. The download page is open.` : 'You have the latest version.', update: newer }
        } catch { return { ok: false, message: 'Could not check for updates. Try again later.' } }
      }
      case 'notice.close': notice = null; broadcast(); return { ok: true }
      case 'undo': return undo(c.id)
      case 'flushed': flushed?.(); return { ok: true }
      case 'image.drop': { const f = picks.get(c.token); picks.delete(c.token); if (f) await dropImage(f); return { ok: true } }
    }
  }
  const pickSecrets = () => { const { journal, clips } = emptySecrets(); return { journal, clips } }
  const dropImage = async (f: string | null) => { if (f && /^[a-z0-9-]{1,64}\.png$/.test(f)) await rm(join(mediaDir('images'), f), { force: true }) }

  // ---------- Who may ask for what ----------
  const ALLOWED: Record<Role, (t: Command['type']) => boolean> = {
    main: t => !/^(?:capture\.|quick\.|panel\.solid|mascot\.(?:solid|grab))/.test(t),
    mascot: t => ['panel.toggle', 'mascot.menu', 'mascot.solid', 'mascot.grab'].includes(t),
    panel: t => ['open', 'panel.close', 'panel.solid', 'nudge.press', 'capture', 'clip.copy', 'shot.copy', 'text.copy', 'meeting.join', 'screen.permission', 'undo'].includes(t),
    quick: t => ['open', 'quick.close', 'quick.size', 'capture', 'text.copy', 'clip.copy'].includes(t),
    capture: t => ['capture.area', 'capture.window', 'capture.cancel'].includes(t)
  }
  const guard = (e: IpcMainInvokeEvent): Role => {
    const role = roleOf(e.sender)
    if (!role || !e.senderFrame || e.senderFrame !== e.sender.mainFrame || !trusted(e.senderFrame.url)) throw new Error('refused')
    return role
  }
  ipcMain.handle('state', e => viewFor(guard(e)))
  ipcMain.handle('act', (e, raw): Result => {
    const role = guard(e)
    if (role === 'mascot' || role === 'capture') return { ok: false }
    const a = Action.safeParse(raw)
    if (!a.success) return { ok: false, message: 'That could not be saved. Check what you typed.' }
    // The small windows may switch quiet mode and call the mascot home, and nothing else in settings.
    const small = a.data.type === 'settings.patch' && Object.keys(a.data.patch).every(k => k === 'quiet' || k === 'mascotOut')
    if (role !== 'main' && !small && /^(?:journal|routine|settings|shot\.remove|onboard)/.test(a.data.type)) return { ok: false }
    return act(a.data)
  })
  ipcMain.handle('command', async (e, raw): Promise<Result> => {
    const role = guard(e)
    const c = Command.safeParse(raw)
    if (!c.success || !ALLOWED[role](c.data.type)) return { ok: false }
    try { return await run(c.data, role) } catch (err) { console.error(c.data.type, err); return { ok: false, message: 'Something went wrong. Please try again.' } }
  })
  ipcMain.handle('say', (e, raw) => {
    guard(e)
    const text = z.string().max(500).parse(raw)
    const r = answer(text, core, Date.now(), uid)
    for (const a of r.actions) act(Action.parse(a))
    return { text: r.text }
  })
  ipcMain.handle('begin', e => {
    const role = guard(e)
    const near = role === 'mascot' || role === 'panel'
    return { ...(near ? showing() : { nudge: null, open: false, peek: false, anchor: null }), page: role === 'main' ? firstPage : role === 'quick' ? quickPage : null }
  })
  ipcMain.handle('capture', e => (guard(e) === 'capture' ? capture.current() : null))

  // ---------- Clockwork ----------
  const tick = () => {
    const now = Date.now()
    const f = core.focus
    if (f && !f.pausedAt && focusLeft(f, now) <= 0) {
      const n = focusEnded(core)
      act({ type: 'focus.stop' })
      if (n && mascot.out) showNudge(n)
      return
    }
    if (!mascot.out || nudge || capture.busy) return
    const n = nextNudge(core, now, powerMonitor.getSystemIdleTime())
    // With the card open only a meeting may interrupt. Anything else waits until it is closed.
    if (n && (!panelOpen || n.kind === 'meeting')) { act({ type: 'care.seen', key: n.key, nudge: true }); showNudge(n) }
  }
  let away = 0
  setInterval(tick, 1000)
  setInterval(() => void watchClipboard(), 900)
  setInterval(() => {
    // Real time away from the computer counts as a break.
    const idle = powerMonitor.getSystemIdleTime()
    if (idle >= 300) away = Date.now()
    else if (away) { away = 0; act({ type: 'care.break' }) }
    const kept = pruneClips(core.clips, Date.now(), core.settings.clipboard.keepDays)
    if (kept.length !== core.clips.length) commit({ ...core, clips: kept })
  }, 30_000)
  setInterval(() => void refreshCalendar(), 10 * 60_000)
  powerMonitor.on('lock-screen', () => void lockUp())
  powerMonitor.on('suspend', () => void lockUp().then(() => store.flush()))
  // The system is going down: save now and do not hold it up.
  powerMonitor.on('shutdown', () => { ready = true; store.flush(true) })
  powerMonitor.on('resume', () => { act({ type: 'care.break' }); void refreshCalendar() })
  screen.on('display-removed', () => mascot.rescue())
  screen.on('display-metrics-changed', () => mascot.rescue())

  // ---------- Life of the app ----------
  Menu.setApplicationMenu(mac ? Menu.buildFromTemplate([
    { label: 'Stoic', submenu: [{ role: 'about' }, { type: 'separator' }, { label: 'Settings', accelerator: 'Cmd+,', click: () => openMain('settings') }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] },
    { role: 'editMenu' },
    { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'close' }, { role: 'togglefullscreen' }] }
  ]) : null)
  // Lets the test run open the quick bar without pressing real keys. Does nothing in the packaged app.
  if (!app.isPackaged && process.env.STOIC_TEST) (app as NodeJS.EventEmitter).on('test:quick', () => toggleQuick('ask'))
  app.on('second-instance', () => openMain())
  app.on('activate', () => { if (!main?.isVisible()) openMain() })
  app.on('window-all-closed', () => { if (!mac) app.quit() })
  app.on('before-quit', e => {
    quitting = true
    if (ready) return store.flush(true)
    e.preventDefault()
    void settle().then(() => { ready = true; app.quit() })
  })
  app.on('will-quit', () => { globalShortcut.unregisterAll(); store.flush(true) })
  makeTray()
  applySettings()
  // Opened by the system at sign-in: only the mascot appears, if it was out.
  const hidden = (process.argv.includes('--at-login') || app.getLoginItemSettings().wasOpenedAtLogin) && mascot.out
  if (!loaded.warning) store.sweep([core.settings.customFace, core.settings.coverFile])
  if (!hidden) openMain()
  void refreshCalendar()
}

function hostOf(url: string): string { try { return url ? new URL(url).hostname : '' } catch { return '' } }
function systemReduced(): boolean { return systemPreferences.getAnimationSettings().prefersReducedMotion }
