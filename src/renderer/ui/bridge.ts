import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Action } from '@shared/actions'
import type { Bridge, Command, Result } from '@shared/ipc'
import type { AppState } from '@shared/schema'

declare global { interface Window { mascot: Bridge } }
export const bridge = window.mascot

let state: AppState | null = null
const subs = new Set<() => void>()
const emit = () => subs.forEach(f => f())
bridge.onState(s => { state = s; paint(s); emit() })
void bridge.state().then(s => { state ??= s; paint(state); emit() })

/** Theme and motion live on the root element so plain CSS can follow them. */
const paint = (s: AppState) => {
  document.documentElement.dataset.theme = s.settings.theme
  document.documentElement.dataset.motion = s.settings.motion
  document.documentElement.dataset.platform = s.platform
}
export const useApp = (): AppState | null => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => state)
export const useState$ = (): AppState => { const s = useApp(); if (!s) throw new Error('not ready'); return s }

export interface Toast { id: number; text: string; undo: number | undefined; bad: boolean }
let toasts: Toast[] = []
const toastSubs = new Set<() => void>()
let n = 0
export const toast = (text: string, undo?: number, bad = false) => {
  const id = ++n
  toasts = [...toasts.slice(-2), { id, text, undo, bad }]
  toastSubs.forEach(f => f())
  setTimeout(() => closeToast(id), undo || bad ? 8000 : 4000)
}
export const closeToast = (id: number) => { toasts = toasts.filter(t => t.id !== id); toastSubs.forEach(f => f()) }
export const useToasts = (): Toast[] => useSyncExternalStore(f => { toastSubs.add(f); return () => toastSubs.delete(f) }, () => toasts)

/** Sends a change. `said` is shown with an Undo button when the change can be undone. */
export const act = async (a: Action, said?: string): Promise<Result> => {
  const sent = bridge.act(a)
  saving = [...saving.slice(-20), sent]
  const r = await sent
  if (!r.ok) toast(r.message ?? 'That could not be saved.', undefined, true)
  else if (said) toast(said, r.undo)
  return r
}
export const command = async (c: Command, quiet = false): Promise<Result> => {
  const r = await bridge.command(c)
  if (!quiet && r.message) toast(r.message, r.undo, !r.ok)
  return r
}
export const uid = () => crypto.randomUUID()
/** On a phone, putting the cursor somewhere by itself would throw the keyboard over the page. */
export const eager = document.documentElement.dataset.platform !== 'android'

/** Re-renders on a beat, lined up with the clock so minutes change on time. */
export const useNow = (ms = 1000): number => {
  const [now, set] = useState(Date.now())
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    const go = () => { set(Date.now()); t = setTimeout(go, ms - (Date.now() % ms)) }
    t = setTimeout(go, ms - (Date.now() % ms))
    return () => clearTimeout(t)
  }, [ms])
  return now
}

const drafts = new Set<() => void>()
let saving: Promise<unknown>[] = []
bridge.onFlush(() => { drafts.forEach(f => f()); void Promise.allSettled(saving).then(() => { saving = []; void bridge.command({ type: 'flushed' }) }) })

/** Keeps typing instant and saves a moment after the last key, and always on leaving. The third value drops an unsaved draft, for use before deleting. */
export const useDraft = <T,>(value: T, save: (v: T) => void, ms = 500): [T, (v: T) => void, () => void] => {
  const [draft, setDraft] = useState(value)
  const pending = useRef<{ v: T } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const since = useRef(0)
  const saver = useRef(save)
  saver.current = save
  const flush = useCallback(() => { clearTimeout(timer.current); if (pending.current) { const { v } = pending.current; pending.current = null; saver.current(v) } }, [])
  useEffect(() => { if (!pending.current) setDraft(value) }, [value])
  useEffect(() => { drafts.add(flush); window.addEventListener('blur', flush); window.addEventListener('pagehide', flush); return () => { drafts.delete(flush); window.removeEventListener('blur', flush); window.removeEventListener('pagehide', flush); flush() } }, [flush])
  return [draft, useCallback((v: T) => {
    // Never wait longer than two seconds, even if the typing does not pause.
    if (!pending.current) since.current = Date.now()
    setDraft(v); pending.current = { v }; clearTimeout(timer.current); timer.current = setTimeout(flush, Math.max(0, Math.min(ms, since.current + 2000 - Date.now())))
  }, [flush, ms]), useCallback(() => { clearTimeout(timer.current); pending.current = null }, [])]
}
export const useReduced = (): boolean => {
  const s = useApp()
  const [sys, set] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => { const m = matchMedia('(prefers-reduced-motion: reduce)'); const f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  return sys || s?.settings.motion === 'reduced'
}
