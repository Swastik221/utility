import type { Session } from './schema'
import { addDays, daysBetween, fromKey, weekday, type DayKey } from './time'

const done = (s: Session) => s.finishedAt !== null
export const volume = (s: Session): number => s.entries.reduce((n, e) => n + e.sets.reduce((m, x) => m + (x.done ? x.reps * x.weight : 0), 0), 0)
export const setsDone = (s: Session): number => s.entries.reduce((n, e) => n + e.sets.filter(x => x.done).length, 0)
export const setsPlanned = (s: Session): number => s.entries.reduce((n, e) => n + e.sets.length, 0)

/** Epley estimate, capped at 12 reps where it stops being meaningful. */
export const oneRepMax = (weight: number, reps: number): number => (reps < 1 ? 0 : reps === 1 ? weight : weight * (1 + Math.min(reps, 12) / 30))

export interface Best { exercise: string; weight: number; reps: number; day: DayKey }
export const records = (sessions: Session[]): Best[] => {
  const best = new Map<string, Best>()
  for (const s of [...sessions].filter(done).sort((a, b) => a.startedAt - b.startedAt)) for (const e of s.entries) for (const x of e.sets) {
    if (!x.done || x.weight <= 0) continue
    const old = best.get(e.exercise)
    if (!old || x.weight > old.weight || (x.weight === old.weight && x.reps > old.reps)) best.set(e.exercise, { exercise: e.exercise, weight: x.weight, reps: x.reps, day: s.day })
  }
  return [...best.values()].sort((a, b) => b.weight - a.weight)
}

export const history = (sessions: Session[], exercise: string): Array<{ day: DayKey; top: number; reps: number; max: number }> =>
  sessions.filter(done).flatMap(s => {
    const sets = s.entries.filter(e => e.exercise === exercise).flatMap(e => e.sets).filter(x => x.done && x.weight > 0)
    const top = sets.sort((a, b) => b.weight - a.weight || b.reps - a.reps)[0]
    return top ? [{ day: s.day, top: top.weight, reps: top.reps, max: Math.round(oneRepMax(top.weight, top.reps) * 10) / 10 }] : []
  }).sort((a, b) => a.day.localeCompare(b.day))

export const weekStart = (key: DayKey): DayKey => addDays(key, -((weekday(key) + 6) % 7))
export const summary = (sessions: Session[], today: DayKey) => {
  const from = weekStart(today)
  const month = today.slice(0, 7)
  const all = sessions.filter(done)
  const week = all.filter(s => s.day >= from && s.day <= today)
  return { week: week.length, month: all.filter(s => s.day.startsWith(month)).length, weekVolume: week.reduce((n, s) => n + volume(s), 0), total: all.length }
}
export const weeks = (sessions: Session[], today: DayKey, count = 8): Array<{ start: DayKey; workouts: number; volume: number }> => {
  const first = addDays(weekStart(today), -7 * (count - 1))
  const out = Array.from({ length: count }, (_, i) => ({ start: addDays(first, i * 7), workouts: 0, volume: 0 }))
  for (const s of sessions.filter(done)) {
    const slot = out[Math.floor(daysBetween(first, s.day) / 7)]
    if (slot && s.day >= first) { slot.workouts++; slot.volume += volume(s) }
  }
  return out
}
export { fromKey }
