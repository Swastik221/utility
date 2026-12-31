import type { Action } from './actions'
import type { AppState, Persisted } from './schema'
import { activeTask, blocksFor, forecast, inMeeting, leftovers, meetingsFor, overrun, spent, tasksFor, workoutFor } from './schedule'
import { clock, dayKey, duration, minutesOf } from './time'
import { pick } from './voice'

export interface NudgeButton { label: string; actions: Action[]; open?: 'journal' | 'workout' | 'today' | 'close' | 'link' }
export interface Nudge {
  kind: 'meeting' | 'block' | 'overrun' | 'checkin' | 'water' | 'break' | 'evening' | 'bedtime' | 'focus' | 'morning' | 'start'
  key: string
  text: string
  mood: 'normal' | 'water' | 'rest' | 'happy' | 'alert'
  buttons: NudgeButton[]
  link?: string
}

export const AWAY_SECONDS = 5 * 60
const GAP = 30 * 60_000

/**
 * Picks at most one thing worth saying. Time-critical messages come first; everything softer
 * shares one 30 minute allowance, so the companion can never turn into a stream of alerts.
 */
export const nextNudge = (s: Persisted & Pick<AppState, 'meetings'>, now: number, idleSeconds: number): Nudge | null => {
  const { settings: set, care } = s
  if (!set.onboarded || set.quiet || idleSeconds > AWAY_SECONDS) return null
  const v = set.theme
  const today = dayKey(now)
  const minute = minutesOf(now)
  const at = (m: number) => clock(m, set.hour12)
  const seen = (k: string) => care.seen.includes(k)
  const awake = (kind: string) => (care.snoozed[kind]?.until ?? 0) <= now
  const later = (kind: Nudge['kind'], label = 'Later', minutes = 15): NudgeButton => ({ label, actions: [{ type: 'care.snooze', kind, minutes }] })
  const active = activeTask(s)

  if (set.remind.meetings) {
    const m = meetingsFor(s.meetings, today).find(x => x.start > now && x.start - now <= 5 * 60_000 && !seen(`meeting:${x.id}:${x.start}`))
    if (m) return { kind: 'meeting', key: `meeting:${m.id}:${m.start}`, mood: 'alert', text: `${m.title} in ${Math.max(1, Math.round((m.start - now) / 60_000))} min.`, buttons: [...(m.link ? [{ label: 'Join', actions: [], open: 'link' as const }] : []), { label: 'Okay', actions: [] }], ...(m.link && { link: m.link }) }
  }
  if (inMeeting(s, now)) return null
  const focusing = s.focus !== null && s.focus.kind !== 'break' && !s.focus.pausedAt

  if (set.remind.blocks && !focusing) {
    const b = blocksFor(s, today).find(x => !['sleep', 'break', 'work', 'study', 'personal'].includes(x.kind) && x.start - minute <= (x.kind === 'workout' ? 15 : 0) && minute - x.start < 5 && !seen(`block:${today}:${x.id}`))
    if (b) {
      const w = b.kind === 'workout' ? workoutFor(s, today) : null
      const soon = b.start - minute
      const text = b.kind === 'workout'
        ? pick(v, `${w ? w.name : b.title} ${soon > 0 ? `in ${soon} min` : 'now'}. Pack the bag.`, `${w ? w.name : b.title} ${soon > 0 ? `starts in ${soon} min` : 'starts now'}.`)
        : b.kind === 'journal' ? pick(v, 'Write it down. What did today teach you?', 'A few lines about today?')
          : pick(v, `${b.title}. Step away from the desk.`, `${b.title} time. The work will keep.`)
      return { kind: 'block', key: `block:${today}:${b.id}`, mood: b.kind === 'meal' ? 'rest' : 'normal', text, buttons: [...(b.kind === 'workout' ? [{ label: 'Open workout', actions: [], open: 'workout' as const }] : b.kind === 'journal' ? [{ label: 'Write', actions: [], open: 'journal' as const }] : []), { label: 'Okay', actions: [] }] }
    }
  }

  if (active && awake('overrun') && set.strictness !== 'gentle') {
    const over = overrun(active, now)
    const slot = set.strictness === 'strict' ? Math.floor(over / 15) : 0
    const k = `over:${active.id}:${active.startedAt}:${active.minutes}:${slot}`
    if (over >= 1 && !seen(k)) return {
      kind: 'overrun', key: k, mood: 'normal', text: `"${active.title}" was meant to end at ${at(minutesOf(active.startedAt! + active.minutes * 60_000))}. How is it going?`,
      buttons: [{ label: "It's done", actions: [{ type: 'task.done', id: active.id, done: true }] }, { label: '15 more min', actions: [{ type: 'task.extend', id: active.id, minutes: 15 }] }, { label: 'Switch', actions: [{ type: 'task.stop' }], open: 'today' }]
    }
  }
  if (active && set.remind.checkins && set.strictness !== 'gentle') {
    const used = spent(active, now)
    const long = active.minutes >= (set.strictness === 'strict' ? 20 : 40)
    const k = `half:${active.id}:${active.startedAt}`
    if (long && used >= active.minutes / 2 && used < active.minutes && !seen(k) && (set.strictness === 'strict' || now - care.lastNudge >= GAP)) return {
      kind: 'checkin', key: k, mood: 'normal', text: pick(v, `Halfway. Still on "${active.title}"?`, `Halfway through "${active.title}". Still on it?`),
      buttons: [{ label: 'Yes', actions: [] }, { label: 'Got distracted', actions: [{ type: 'focus.start', kind: 'tiny', minutes: 2, taskId: active.id }] }, { label: 'Switch', actions: [{ type: 'task.stop' }], open: 'today' }]
    }
  }
  if (focusing) return null

  const bed = blocksFor(s, today).find(b => b.kind === 'sleep' && b.start > 720)
  if (set.remind.bedtime && bed && minute >= bed.start && !seen(`bed:${today}`)) return { kind: 'bedtime', key: `bed:${today}`, mood: 'rest', text: pick(v, 'It is late. Sleep is training too.', 'It is past your bedtime. Tomorrow will thank you.'), buttons: [{ label: 'Good night', actions: [{ type: 'task.stop' }] }] }

  const open = tasksFor(s, today).filter(t => !t.doneAt)
  const lastWork = blocksFor(s, today).filter(b => b.kind === 'work' || b.kind === 'study').at(-1)
  if (set.remind.evening && lastWork && minute >= lastWork.start + lastWork.length && open.length && !active && awake('evening') && !seen(`evening:${today}`)) return {
    kind: 'evening', key: `evening:${today}`, mood: 'rest', text: `${open.length === 1 ? 'One task is' : `${open.length} tasks are`} still open. ${pick(v, 'Finish one, or move them with a clear head.', 'Tomorrow is fine.')}`,
    buttons: [{ label: 'Move to tomorrow', actions: open.map(t => ({ type: 'task.patch' as const, id: t.id, patch: { day: dayKey(now + 86_400_000) } })) }, { label: 'Close the day', actions: [], open: 'close' }, later('evening', 'Not yet', 60)]
  }

  if (now - care.lastNudge < GAP) return null

  if (minute >= 300 && minute < 720 && !seen(`morning:${today}`)) {
    const old = leftovers(s, today).length
    return { kind: 'morning', key: `morning:${today}`, mood: 'happy', text: open.length ? pick(v, `${open.length === 1 ? 'One thing' : `${open.length} things`} today. Free by ${at(forecast(s, now).finish)} if you start now.`, `Good morning${set.name ? `, ${set.name}` : ''}. ${open.length === 1 ? 'One thing' : `${open.length} things`} today, done around ${at(forecast(s, now).finish)}.`) : pick(v, 'Blank day. Decide what it is for.', `Good morning${set.name ? `, ${set.name}` : ''}. What matters most today?`), buttons: [...(old ? [{ label: `Bring ${old} from before`, actions: [{ type: 'day.carry' as const, ids: null }] }] : []), { label: 'Plan it', actions: [], open: 'today' as const }] }
  }
  // An ignored reminder waits a whole interval before it comes back.
  const round = (since: number, every: number) => Math.floor((now - since) / (every * 60_000))
  const breakKey = `break:${care.lastBreak}:${round(care.lastBreak, set.breakEvery)}`
  const waterKey = `water:${care.lastWater}:${round(care.lastWater, set.waterEvery)}`
  if (set.remind.breaks && awake('break') && now - care.lastBreak >= set.breakEvery * 60_000 && !seen(breakKey)) return {
    kind: 'break', key: breakKey, mood: 'rest', text: pick(v, `${duration((now - care.lastBreak) / 60_000)} straight. Stand up. ${set.breakMinutes} minutes.`, `You have been going for ${duration((now - care.lastBreak) / 60_000)}. A ${set.breakMinutes} minute stretch?`),
    buttons: [{ label: 'Take a break', actions: [{ type: 'focus.start', kind: 'break', minutes: set.breakMinutes, taskId: null }] }, later('break')]
  }
  if (set.remind.water && awake('water') && now - care.lastWater >= set.waterEvery * 60_000 && !seen(waterKey)) return {
    kind: 'water', key: waterKey, mood: 'water', text: pick(v, 'Water. Now.', 'Water time. Cheers!'), buttons: [{ label: 'Drank some', actions: [{ type: 'care.water' }] }, later('water')]
  }
  // A stalled morning or afternoon: work time, tasks waiting, nothing running.
  const inWork = blocksFor(s, today).find(b => (b.kind === 'work' || b.kind === 'study') && minute >= b.start + 15 && minute < b.start + b.length)
  if (inWork && !active && open.length && set.remind.checkins && awake('start') && !seen(`start:${today}:${inWork.id}`)) {
    const t = [...open].sort((a, b) => Number(b.top) - Number(a.top))[0]!
    return { kind: 'start', key: `start:${today}:${inWork.id}`, mood: 'normal', text: pick(v, `"${t.title}" has not started itself. Two minutes. That is all.`, `Shall we do just two minutes of "${t.title}"?`), buttons: [{ label: 'Two minutes', actions: [{ type: 'focus.start', kind: 'tiny', minutes: 2, taskId: t.id }] }, later('start', 'Later', 30)] }
  }
  return null
}

/** Shown the moment a timer runs out. */
export const focusEnded = (s: Persisted & Pick<AppState, 'meetings'>): Nudge | null => {
  const f = s.focus
  if (!f) return null
  const v = s.settings.theme
  const key = `focus:${f.startedAt}`
  const t = f.taskId ? s.tasks.find(x => x.id === f.taskId && !x.doneAt) : null
  if (f.kind === 'break') return { kind: 'focus', key, mood: 'alert', text: pick(v, 'Break is over. Up.', 'Break is over. Ready when you are.'), buttons: [{ label: `Focus ${s.settings.focusMinutes} min`, actions: [{ type: 'focus.start', kind: 'focus', minutes: s.settings.focusMinutes, taskId: activeTask(s)?.id ?? null }] }, { label: 'Okay', actions: [] }] }
  if (f.kind === 'tiny') return { kind: 'focus', key, mood: 'happy', text: pick(v, 'Two minutes. That was the hard part. Keep going?', 'You started! That is the hardest part. Keep going?'), buttons: [{ label: `Keep going, ${s.settings.focusMinutes} min`, actions: [{ type: 'focus.start', kind: 'focus', minutes: s.settings.focusMinutes, taskId: t?.id ?? null }] }, { label: 'Stop here', actions: [{ type: 'task.stop' }] }] }
  return { kind: 'focus', key, mood: 'happy', text: pick(v, `${duration(f.minutes)} done. Breathe.`, `${duration(f.minutes)} of focus. Nicely done.`), buttons: [{ label: `Break, ${s.settings.breakMinutes} min`, actions: [{ type: 'focus.start', kind: 'break', minutes: s.settings.breakMinutes, taskId: null }] }, ...(t ? [{ label: 'Task is done', actions: [{ type: 'task.done' as const, id: t.id, done: true }] }] : []), { label: 'Again', actions: [{ type: 'focus.start', kind: 'focus', minutes: f.minutes, taskId: t?.id ?? null }] }] }
}
