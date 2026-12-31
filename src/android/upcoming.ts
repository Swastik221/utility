import type { Core } from '@shared/actions'
import { reduce } from '@shared/actions'
import { focusEnded, nextNudge, type Nudge } from '@shared/nudges'
import { activeTask, blocksFor, focusLeft, meetingsFor } from '@shared/schedule'
import { addDays, atMinute, dayKey, minutesOf } from '@shared/time'

/**
 * A phone puts apps to sleep, so nobody is home to decide when to speak. This plays the coming hours
 * forward with the same rules the computer uses, and returns every message with the moment it is due.
 */
export interface Due { at: number; nudge: Nudge; about: string | null }

const inside = (s: Core, now: number, kinds: readonly string[]): boolean => {
  const today = dayKey(now)
  return [addDays(today, -1), today].some(d => blocksFor(s, d).some(b => { const from = atMinute(d, b.start); return kinds.includes(b.kind) && now >= from && now < from + b.length * 60_000 }))
}
/** Night lasts from the evening's sleep block until the first thing on the next morning's timetable. */
const night = (s: Core, now: number): boolean => {
  const m = minutesOf(now), l = blocksFor(s, dayKey(now)), up = l.find(b => b.kind !== 'sleep')?.start ?? 420
  return m < up || inside(s, now, ['sleep']) || l.some(b => b.kind === 'sleep' && b.start > 720 && m >= b.start)
}
const STEP = 5 * 60_000

export const upcoming = (core: Core, now: number, hours = 48, limit = 60): Due[] => {
  if (!core.settings.onboarded) return []
  const out: Due[] = [], end = now + hours * 3_600_000
  let s = core
  const say = (at: number, nudge: Nudge) => out.push({ at, nudge, about: s.tasks.find(t => nudge.key.includes(t.id) || t.id === s.focus?.taskId)?.id ?? null })

  // Moments that matter to the minute, and a look every five minutes for everything softer
  const times = new Set<number>()
  for (let t = Math.ceil((now + 1000) / STEP) * STEP; t < end; t += STEP) times.add(t)
  for (let d = dayKey(now), i = 0; i <= Math.ceil(hours / 24); i++, d = addDays(d, 1)) {
    for (const b of blocksFor(core, d)) for (const m of [b.start, b.start - 15, b.start + b.length]) times.add(atMinute(d, m))
    for (const m of meetingsFor(core.meetings, d)) times.add(m.start - 5 * 60_000)
  }
  const a = activeTask(core)
  if (a) times.add(a.startedAt! + (a.minutes + 1) * 60_000)
  const f = core.focus, over = f && !f.pausedAt ? now + focusLeft(f, now) : null
  if (over !== null) times.add(over)

  for (const t of [...times].filter(t => t > now && t < end).sort((x, y) => x - y)) {
    if (out.length >= limit) break
    if (over !== null && t === over) {
      // The end of a timer is announced even in quiet mode, because it was asked for
      const n = focusEnded(s)
      if (n) say(t, n)
      s = reduce(s, { type: 'focus.stop' }, t, () => 'x')
      continue
    }
    const set = s.settings, asleep = night(s, t)
    // Nobody is woken for a glass of water, and nobody on a sofa is told to stand up from a desk
    const calm = { ...set.remind, water: set.remind.water && !asleep, breaks: set.remind.breaks && (activeTask(s) !== null || inside(s, t, ['work', 'study'])), checkins: set.remind.checkins && !asleep }
    const n = nextNudge({ ...s, settings: { ...set, remind: calm } }, t, 0)
    if (!n || (asleep && n.kind !== 'meeting' && n.kind !== 'bedtime' && n.kind !== 'block' && n.kind !== 'overrun')) continue
    say(t, n)
    s = reduce(s, { type: 'care.seen', key: n.key, nudge: true }, t, () => 'x')
  }
  return out
}
