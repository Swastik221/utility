import { contextBridge, ipcRenderer } from 'electron'
import type { Bridge, Role } from '@shared/ipc'

const role = (process.argv.find(a => a.startsWith('--role='))?.slice(7) ?? 'main') as Role
const on = (channel: string) => (f: (v: unknown) => void) => {
  const h = (_e: unknown, v: unknown) => f(v)
  ipcRenderer.on(channel, h)
  return () => { ipcRenderer.removeListener(channel, h) }
}
// Named calls only. Pages never see ipcRenderer or any Node feature.
const bridge = {
  role,
  state: () => ipcRenderer.invoke('state'),
  act: (a: unknown) => ipcRenderer.invoke('act', a),
  command: (c: unknown) => ipcRenderer.invoke('command', c),
  say: (t: string) => ipcRenderer.invoke('say', t),
  capture: () => ipcRenderer.invoke('capture'),
  begin: () => ipcRenderer.invoke('begin'),
  onState: on('state'), onNudge: on('nudge'), onLook: on('look'), onPage: on('page'), onReact: on('react'), onFlush: on('flush')
} as unknown as Bridge
contextBridge.exposeInMainWorld('mascot', bridge)
