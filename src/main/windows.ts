import { app, BrowserWindow, protocol, screen, session, shell, type BrowserWindowConstructorOptions, type WebContents } from 'electron'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import type { Role } from '@shared/ipc'
import { STAGE } from '@shared/wheel'
import { mediaDir } from './store'

const mac = process.platform === 'darwin'
/** Automated tests run in windows that cannot be seen or clicked. Ignored in the packaged app. */
const ghost = !app.isPackaged && process.env.STOIC_TEST === '1'
const devUrl = !app.isPackaged ? process.env.ELECTRON_RENDERER_URL : undefined
const ORIGIN = devUrl ? new URL(devUrl).origin : 'app://stoic'
const roles = new Map<number, Role>()
export const roleOf = (wc: WebContents): Role | null => roles.get(wc.id) ?? null

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.svg': 'image/svg+xml' }
export const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; media-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"

/** Must run before the app is ready. */
export const registerScheme = (): void => protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }])

/** Serves only our own built files and the person's own saved pictures. Nothing else on disk is reachable. */
export const lockDown = (): void => {
  const root = join(import.meta.dirname, '../renderer')
  const respond = (body: Buffer, type: string) => new Response(new Uint8Array(body), { headers: { 'content-type': type, 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store' } })
  const gone = () => new Response('Not found', { status: 404 })
  protocol.handle('app', async req => {
    try {
      const url = new URL(req.url)
      if (req.method !== 'GET' || url.host !== 'stoic') return gone()
      const path = decodeURIComponent(url.pathname)
      const media = /^\/media\/(shots|images)\/([a-z0-9-]{1,64}\.png)$/.exec(path)
      if (media) return respond(await readFile(join(mediaDir(media[1] as 'shots' | 'images'), media[2]!)), 'image/png')
      const target = normalize(join(root, path))
      const type = TYPES[extname(target)]
      if (!target.startsWith(root + sep) || !type) return gone()
      return respond(await readFile(target), type)
    } catch { return gone() }
  })
  const s = session.defaultSession
  s.setPermissionRequestHandler((_w, _p, done) => done(false))
  s.setPermissionCheckHandler(() => false)
  s.setDevicePermissionHandler(() => false)
  s.on('will-download', e => e.preventDefault())
  // Windows of this app never need the network. The calendar is read by the main process.
  s.webRequest.onBeforeRequest((d, done) => done({ cancel: !/^(?:app:|devtools:|data:|blob:)/.test(d.url) && !(devUrl && (d.url.startsWith(ORIGIN) || d.url.startsWith(ORIGIN.replace(/^http/, 'ws')))) }))
  app.on('web-contents-created', (_e, wc) => {
    wc.setWindowOpenHandler(() => ({ action: 'deny' }))
    wc.on('will-navigate', e => e.preventDefault())
    wc.on('will-redirect', e => e.preventDefault())
    wc.on('will-attach-webview', e => e.preventDefault())
  })
}

export const trusted = (url: string): boolean => { try { return new URL(url).origin === new URL(ORIGIN).origin && (url.startsWith(`${ORIGIN}/`)) } catch { return false } }
export const openLink = async (raw: string): Promise<boolean> => {
  try { const u = new URL(raw); if (u.protocol !== 'https:') return false; await shell.openExternal(u.href); return true } catch { return false }
}

export const create = (role: Role, o: BrowserWindowConstructorOptions): BrowserWindow => {
  const w = new BrowserWindow({
    show: false, ...o,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'), additionalArguments: [`--role=${role}`],
      contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, webviewTag: false, spellcheck: role === 'main',
      navigateOnDragDrop: false, devTools: !app.isPackaged, backgroundThrottling: !ghost && role !== 'mascot'
    }
  })
  if (ghost) { w.setOpacity(0); w.setIgnoreMouseEvents(true); w.setIgnoreMouseEvents = () => undefined; w.show = () => w.showInactive(); w.focus = () => undefined }
  const id = w.webContents.id
  roles.set(id, role)
  w.on('closed', () => roles.delete(id))
  w.removeMenu?.()
  void w.loadURL(`${devUrl ?? ORIGIN}/${role}.html`)
  return w
}

const floating: BrowserWindowConstructorOptions = {
  frame: false, transparent: true, hasShadow: false, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false,
  skipTaskbar: true, alwaysOnTop: true, roundedCorners: false, acceptFirstMouse: true, backgroundColor: '#00000000', ...(mac && { type: 'panel' as const })
}
const float = (w: BrowserWindow, level: 'floating' | 'pop-up-menu') => {
  w.setAlwaysOnTop(true, level)
  // On a Mac the mascot follows you between desktops but stays out of full-screen video and games.
  if (mac) w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false, skipTransformProcessType: true })
  return w
}

export const SIZES = { small: 104, medium: 136, large: 176 } as const
export const makeMascot = (size: number): BrowserWindow => float(create('mascot', { ...floating, width: size, height: Math.round(size * 1.125), focusable: false }), 'floating')
export const makePanel = (): BrowserWindow => float(create('panel', { ...floating, width: STAGE.width, height: STAGE.height }), 'floating')
export const makeQuick = (): BrowserWindow => float(create('quick', { ...floating, width: 640, height: 76 }), 'pop-up-menu')
export const makeMain = (theme: 'larpers' | 'nerds'): BrowserWindow => {
  const area = screen.getPrimaryDisplay().workAreaSize
  const dark = theme === 'larpers'
  return create('main', {
    width: Math.min(1240, area.width - 40), height: Math.min(820, area.height - 40), minWidth: 820, minHeight: 560, title: 'Stoic',
    backgroundColor: dark ? '#0b0a0a' : '#f7f7f4', titleBarStyle: 'hidden', trafficLightPosition: { x: 18, y: 18 },
    ...(!mac && { titleBarOverlay: overlay(theme) })
  })
}
export const overlay = (theme: 'larpers' | 'nerds') => ({ color: theme === 'larpers' ? '#0b0a0a' : '#f7f7f4', symbolColor: theme === 'larpers' ? '#d9d4ca' : '#1f2328', height: 36 })
