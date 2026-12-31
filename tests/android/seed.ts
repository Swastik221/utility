import type { Page } from '@playwright/test'
import { newTask, reduce, type Core } from '../../src/shared/actions'
import { emptyState, type Settings } from '../../src/shared/schema'
import { addDays, dayKey, weekday } from '../../src/shared/time'

export const PHONE = { width: 412, height: 892 }, TABLET = { width: 1280, height: 800 }, SMALL = { width: 360, height: 640 }
export const morning = () => { const d = new Date(); d.setHours(10, 4, 0, 0); return d.getTime() }
export const week = (theme: Settings['theme'], now = morning()): Core => {
  let n = 0; const uid = () => `s${++n}`, day = dayKey(now), at = (h: number, m = 0) => { const d = new Date(now); d.setHours(h, m, 0, 0); return d.getTime() }
  let s: Core = { ...emptyState(now), journal: [], clips: [], meetings: [] }
  s = reduce(s, { type: 'onboard', name: 'Sam', theme, mascot: theme === 'larpers' ? 'ronin' : 'inky', starter: 'developer', wake: 400, sleep: 1370, gym: true }, now, uid)
  const add = (t: Parameters<typeof newTask>[0]) => { s = { ...s, tasks: [...s.tasks, newTask({ day, ...t }, now, uid)] } }
  add({ title: 'Ship the search page', minutes: 90, top: true, startedAt: at(9, 20), priority: 'high' }); add({ title: 'Reply to Maya about the contract', minutes: 20, top: true }); add({ title: 'Read 20 pages of Meditations', minutes: 40, start: 1235 }); add({ title: 'Book dentist', minutes: 10 }); add({ title: 'Plan the week', minutes: 25, doneAt: at(8, 5) })
  const x = s.workouts[0]
  if (x) for (let w = 5; w >= 1; w--) s = { ...s, sessions: [{ id: uid(), workoutId: x.id, name: x.name, day: addDays(day, -7 * w + ((x.days[0]! - weekday(day) + 7) % 7) - 7), startedAt: now - w * 604_800_000, finishedAt: now - w * 604_800_000 + 3_600_000, entries: x.exercises.map(e => ({ exercise: e.name, sets: Array.from({ length: e.sets }, () => ({ reps: e.reps, weight: 60 - w * 2.5, done: true })) })) }, ...s.sessions] }
  return { ...s, settings: { ...s.settings, coverSeed: theme === 'larpers' ? 5 : 12, coverPinned: true }, focusLog: [50, 75, 25, 110, 90, 60, 45].map((minutes, i) => ({ day: addDays(day, i - 6), minutes, taskId: null, at: now - (6 - i) * 86_400_000 })) }
}
export const open = async (p: Page, s: Core | null, now?: number) => {
  if (now) await p.clock.install({ time: now })
  await p.addInitScript(v => { if (v && !localStorage.getItem('state')) localStorage.setItem('state', v) }, s && (() => { const { journal: _j, clips: _c, meetings: _m, ...plain } = s; return JSON.stringify(plain) })())
  await p.goto('/')
}
