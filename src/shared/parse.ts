import type { z } from 'zod'
import { defaultSettings, emptyState, Persisted, type Settings } from './schema'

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
