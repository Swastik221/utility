import { z } from 'zod'
import {
  Block, Exercise, JournalEntry, MUSCLES, Note, Quote, RoutineBlock, Session, Settings, Shot, Task, Workout,
  type AppState, type Clip, type Persisted
} from './schema'
import { STARTERS, starterRoutine } from './starters'
import { activeTask, blocksFor, forecast, leftovers, reflow, tasksFor } from './schedule'
import { addDays, dayKey, minutesOf, weekday, type DayKey } from './time'

const id = z.string().min(1).max(64)
const key = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const TaskPatch = Task.omit({ id: true, createdAt: true }).partial().strict()
const SettingsPatch = Settings.omit({ onboarded: true }).partial().strict()

/** Everything a window may ask for. Anything else is refused before it reaches the state. */
export const Action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('onboard'), name: z.string().max(60), theme: Settings.shape.theme, mascot: Settings.shape.mascot, starter: z.enum(STARTERS), wake: z.number().int().min(0).max(1439), sleep: z.number().int().min(0).max(1439), gym: z.boolean() }),
  z.object({ type: z.literal('settings.patch'), patch: SettingsPatch }),
  z.object({ type: z.literal('routine.save'), block: RoutineBlock }),
  z.object({ type: z.literal('routine.remove'), id }),
  z.object({ type: z.literal('block.save'), day: key, block: Block }),
  z.object({ type: z.literal('block.remove'), day: key, id }),
  z.object({ type: z.literal('day.reset'), day: key }),
  z.object({ type: z.literal('day.replan') }),
  z.object({ type: z.literal('day.carry'), ids: z.array(id).max(500).nullable() }),
  z.object({ type: z.literal('task.add'), task: TaskPatch.extend({ title: Task.shape.title }), start: z.boolean().optional() }),
  z.object({ type: z.literal('task.patch'), id, patch: TaskPatch.omit({ startedAt: true, doneAt: true }) }),
  z.object({ type: z.literal('task.start'), id }),
  z.object({ type: z.literal('task.stop') }),
  z.object({ type: z.literal('task.done'), id, done: z.boolean() }),
  z.object({ type: z.literal('task.extend'), id, minutes: z.number().int().min(1).max(480) }),
  z.object({ type: z.literal('task.remove'), id }),
  z.object({ type: z.literal('workout.save'), workout: Workout }),
  z.object({ type: z.literal('workout.remove'), id }),
  z.object({ type: z.literal('session.start'), workoutId: id }),
  z.object({ type: z.literal('session.save'), session: Session }),
  z.object({ type: z.literal('session.finish'), id }),
  z.object({ type: z.literal('session.remove'), id }),
  z.object({ type: z.literal('journal.save'), entry: JournalEntry }),
  z.object({ type: z.literal('journal.remove'), id }),
  z.object({ type: z.literal('note.save'), note: Note }),
  z.object({ type: z.literal('note.remove'), id }),
  z.object({ type: z.literal('shot.patch'), id, patch: Shot.pick({ name: true, tags: true, note: true, taskId: true, pinned: true }).partial().strict() }),
  z.object({ type: z.literal('shot.remove'), id }),
  z.object({ type: z.literal('clip.pin'), id, pinned: z.boolean() }),
  z.object({ type: z.literal('clip.remove'), id }),
  z.object({ type: z.literal('clip.clear') }),
  z.object({ type: z.literal('quote.add'), text: Quote.shape.text, by: Quote.shape.by }),
  z.object({ type: z.literal('quote.remove'), id }),
  z.object({ type: z.literal('focus.start'), kind: z.enum(['focus', 'tiny', 'break']), minutes: z.number().min(0.05).max(240), taskId: id.nullable() }),
  z.object({ type: z.literal('focus.adjust'), minutes: z.number().int().min(-240).max(240) }),
  z.object({ type: z.literal('focus.pause') }),
  z.object({ type: z.literal('focus.resume') }),
  z.object({ type: z.literal('focus.stop') }),
  z.object({ type: z.literal('care.water') }),
  z.object({ type: z.literal('care.break') }),
  z.object({ type: z.literal('care.snooze'), kind: z.string().max(40), minutes: z.number().int().min(1).max(600) }),
  z.object({ type: z.literal('care.seen'), key: z.string().max(500), nudge: z.boolean() })
])
export type Action = z.infer<typeof Action>
export { Exercise, MUSCLES }

/** Actions worth an Undo button. */
export const UNDOABLE = new Set<Action['type']>(['routine.remove', 'block.remove', 'day.reset', 'day.replan', 'day.carry', 'task.remove', 'task.done', 'workout.remove', 'session.remove', 'note.remove', 'quote.remove', 'journal.remove'])

export type Core = Persisted & Pick<AppState, 'journal' | 'clips' | 'meetings'>

const upsert = <T extends { id: string }>(list: T[], item: T): T[] =>
  list.some(x => x.id === item.id) ? list.map(x => (x.id === item.id ? item : x)) : [item, ...list]
const drop = <T extends { id: string }>(list: T[], gone: string): T[] => list.filter(x => x.id !== gone)

export const newTask = (over: Partial<Task> & { title: string }, now: number, uid: () => string): Task => ({
  id: uid(), minutes: 30, priority: 'normal', day: dayKey(now), due: null, start: null, startedAt: null, doneAt: null,
  notes: '', firstStep: '', checklist: [], repeat: 'none', top: false, createdAt: now, ...over
})

const nextRepeat = (repeat: Task['repeat'], from: DayKey): DayKey => {
  if (repeat === 'weekly') return addDays(from, 7)
  let k = addDays(from, 1)
  if (repeat === 'weekdays') while ([0, 6].includes(weekday(k))) k = addDays(k, 1)
  return k
}

const logFocus = (s: Core, now: number): Core => {
  const f = s.focus
  if (!f) return s
  const minutes = Math.min(f.minutes, Math.max(0, ((f.pausedAt ?? now) - f.startedAt - f.pausedFor) / 60_000))
  const log = f.kind !== 'break' && minutes >= 1 ? [...s.focusLog, { day: dayKey(now), minutes: Math.round(minutes), taskId: f.taskId, at: now }].slice(-20_000) : s.focusLog
  const care = f.kind === 'break' ? { ...s.care, lastBreak: now } : s.care
  return { ...s, focus: null, focusLog: log, care }
}

/** The only way state changes. Pure, so every rule here can be tested without opening a window. */
export const reduce = (s: Core, a: Action, now: number, uid: () => string): Core => bounded(s, change(s, a, now, uid))

/** Lists can never outgrow what the file format accepts, so a saved plan always opens again. Old finished tasks go first. */
const bounded = (old: Core, s: Core): Core => {
  if (s.tasks.length > 20_000 && s.tasks !== old.tasks) {
    const spare = new Set([...s.tasks].filter(t => t.doneAt).sort((a, b) => a.doneAt! - b.doneAt!).slice(0, s.tasks.length - 20_000).map(t => t.id))
    s = { ...s, tasks: s.tasks.filter(t => !spare.has(t.id)).slice(-50_000) }
  }
  const cut = <T,>(l: T[], n: number): T[] => (l.length > n ? l.slice(0, n) : l)
  const next = { routine: cut(s.routine, 1000), workouts: cut(s.workouts, 500), sessions: cut(s.sessions, 50_000), notes: cut(s.notes, 50_000), shots: cut(s.shots, 50_000), journal: cut(s.journal, 50_000) }
  return (Object.keys(next) as Array<keyof typeof next>).some(k => next[k] !== s[k]) ? { ...s, ...next } : s
}

const change = (s: Core, a: Action, now: number, uid: () => string): Core => {
  const today = dayKey(now)
  const patchTask = (tid: string, f: (t: Task) => Task): Core => ({ ...s, tasks: s.tasks.map(t => (t.id === tid ? f(t) : t)) })

  switch (a.type) {
    case 'onboard': {
      const gym = a.gym && !s.workouts.length
      const start = starterRoutine(a.starter, a.wake, a.sleep, a.gym, uid)
      return {
        ...s,
        settings: { ...s.settings, name: a.name.trim(), theme: a.theme, mascot: a.mascot, onboarded: true },
        routine: start.routine,
        workouts: gym ? start.workouts : s.workouts,
        care: { ...s.care, lastBreak: now, lastWater: now }
      }
    }
    case 'settings.patch': return { ...s, settings: Settings.parse({ ...s.settings, ...a.patch }) }

    case 'routine.save': return { ...s, routine: upsert(s.routine, a.block) }
    case 'routine.remove': return { ...s, routine: drop(s.routine, a.id) }
    case 'block.save': {
      const others = drop(blocksFor(s, a.day), a.block.id)
      const placed = reflow([...others, { ...a.block, flexible: false }], 0).blocks
      return { ...s, days: { ...s.days, [a.day]: placed.map(b => (b.id === a.block.id ? a.block : b)) } }
    }
    case 'block.remove': return { ...s, days: { ...s.days, [a.day]: drop(blocksFor(s, a.day), a.id) } }
    case 'day.reset': {
      const { [a.day]: _gone, ...days } = s.days
      return { ...s, days }
    }
    case 'day.replan': {
      const plan = forecast({ ...s, tasks: s.tasks.map(t => (t.day === today && !t.doneAt && !t.startedAt && t.start !== null && t.start < minutesOf(now) ? { ...t, start: null } : t)) }, now)
      const at = new Map(plan.slots.map(x => [x.id, x]))
      return { ...s, tasks: s.tasks.map(t => {
        const slot = at.get(t.id)
        return slot && !t.startedAt && !plan.overflow.includes(t.id) && slot.start < 1440 ? { ...t, start: Math.min(1439, Math.ceil(slot.start / 5) * 5) } : t
      }) }
    }
    case 'day.carry': {
      const old = new Set((a.ids ?? leftovers(s, today).map(t => t.id)))
      return { ...s, tasks: s.tasks.map(t => (old.has(t.id) && !t.doneAt ? { ...t, day: today, start: null, startedAt: null } : t)) }
    }

    case 'task.add': {
      const { start, task } = a
      const t = newTask(task, now, uid)
      const added: Core = { ...s, tasks: [...s.tasks, { ...t, startedAt: null, doneAt: null }] }
      return start ? reduce(added, { type: 'task.start', id: t.id }, now, uid) : added
    }
    case 'task.patch': return patchTask(a.id, t => {
      const next = { ...t, ...a.patch }
      return a.patch.day !== undefined && a.patch.day !== t.day ? { ...next, startedAt: null, start: a.patch.start ?? null } : next
    })
    case 'task.start': {
      if (!s.tasks.some(t => t.id === a.id && !t.doneAt)) return s
      const base = bank(s, now)
      return { ...base, tasks: base.tasks.map(t => (t.id === a.id ? { ...t, startedAt: now, day: today } : t)) }
    }
    case 'task.stop': return bank(s, now)
    case 'task.done': {
      const t = s.tasks.find(x => x.id === a.id)
      if (!t || !!t.doneAt === a.done) return s
      let next = patchTask(a.id, x => ({ ...x, doneAt: a.done ? now : null, startedAt: null }))
      if (a.done && t.repeat !== 'none') {
        const day = nextRepeat(t.repeat, t.day && t.day > today ? t.day : today)
        const twin = s.tasks.some(x => x.title === t.title && x.day === day && !x.doneAt)
        if (!twin) next = { ...next, tasks: [...next.tasks, { ...t, id: uid(), day, doneAt: null, startedAt: null, createdAt: now, checklist: t.checklist.map(c => ({ ...c, done: false })) }] }
      }
      if (a.done && next.focus?.taskId === a.id) next = logFocus(next, now)
      return next
    }
    case 'task.extend': return patchTask(a.id, t => {
      const used = t.startedAt ? (now - t.startedAt) / 60_000 : 0
      return { ...t, minutes: Math.min(1440, Math.ceil(Math.max(t.minutes, used)) + a.minutes) }
    })
    case 'task.remove': return { ...s, tasks: drop(s.tasks, a.id), notes: s.notes.map(n => (n.taskId === a.id ? { ...n, taskId: null } : n)), shots: s.shots.map(x => (x.taskId === a.id ? { ...x, taskId: null } : x)), focus: s.focus?.taskId === a.id ? { ...s.focus, taskId: null } : s.focus }

    case 'workout.save': {
      const days = new Set(a.workout.days)
      const others = s.workouts.map(w => (w.id === a.workout.id ? w : { ...w, days: w.days.filter(d => !days.has(d)) }))
      return { ...s, workouts: upsert(others, a.workout) }
    }
    case 'workout.remove': return { ...s, workouts: drop(s.workouts, a.id) }
    case 'session.start': {
      const w = s.workouts.find(x => x.id === a.workoutId)
      if (!w || s.sessions.some(x => !x.finishedAt)) return s
      const last = (name: string) => s.sessions.find(x => x.finishedAt && x.entries.some(e => e.exercise === name))?.entries.find(e => e.exercise === name)
      const entries = w.exercises.map(e => {
        const prev = last(e.name)?.sets.filter(x => x.done)
        return { exercise: e.name, sets: Array.from({ length: e.sets }, (_, i) => ({ reps: prev?.[i]?.reps ?? prev?.at(-1)?.reps ?? e.reps, weight: prev?.[i]?.weight ?? prev?.at(-1)?.weight ?? e.weight, done: false })) }
      })
      return { ...s, sessions: [{ id: uid(), workoutId: w.id, name: w.name, day: today, startedAt: now, finishedAt: null, entries }, ...s.sessions] }
    }
    case 'session.save': {
      // A late auto-save must never reopen a finished workout.
      const old = s.sessions.find(x => x.id === a.session.id)
      return old ? { ...s, sessions: upsert(s.sessions, { ...a.session, day: old.day, startedAt: old.startedAt, finishedAt: old.finishedAt }) } : s
    }
    case 'session.finish': return { ...s, sessions: s.sessions.map(x => (x.id === a.id ? { ...x, finishedAt: now } : x)), care: { ...s.care, lastBreak: now } }
    case 'session.remove': return { ...s, sessions: drop(s.sessions, a.id) }

    case 'journal.save': {
      const same = s.journal.find(e => e.day === a.entry.day && e.id !== a.entry.id)
      return { ...s, journal: upsert(same ? drop(s.journal, same.id) : s.journal, { ...a.entry, updatedAt: now }).sort((x, y) => y.day.localeCompare(x.day)) }
    }
    case 'journal.remove': return { ...s, journal: drop(s.journal, a.id) }
    case 'note.save': return { ...s, notes: upsert(s.notes, { ...a.note, updatedAt: now }) }
    case 'note.remove': return { ...s, notes: drop(s.notes, a.id) }
    case 'shot.patch': return { ...s, shots: s.shots.map(x => (x.id === a.id ? { ...x, ...a.patch } : x)) }
    case 'shot.remove': return { ...s, shots: drop(s.shots, a.id) }
    case 'clip.pin': return { ...s, clips: s.clips.map(c => (c.id === a.id ? { ...c, pinned: a.pinned } : c)) }
    case 'clip.remove': return { ...s, clips: drop(s.clips, a.id) }
    case 'clip.clear': return { ...s, clips: s.clips.filter(c => c.pinned) }
    case 'quote.add': return { ...s, quotes: [...s.quotes, { id: uid(), text: a.text.trim(), by: a.by.trim() || 'You', field: 'Yours', source: 'Added by you' }].slice(0, 500) }
    case 'quote.remove': return { ...s, quotes: drop(s.quotes, a.id) }

    case 'focus.start': {
      const base = logFocus(s, now)
      const task = a.taskId && base.tasks.some(t => t.id === a.taskId && !t.doneAt) ? a.taskId : null
      const running = activeTask(base)?.id === task
      const started = task && a.kind !== 'break' && !running ? reduce(base, { type: 'task.start', id: task }, now, uid) : base
      return { ...started, focus: { kind: a.kind, startedAt: now, minutes: a.minutes, pausedAt: null, pausedFor: 0, taskId: task }, care: a.kind === 'break' ? { ...started.care, lastBreak: now } : started.care }
    }
    case 'focus.adjust': {
      if (!s.focus) return s
      // Always leaves at least a minute, so taking time off never ends the timer by surprise
      const gone = ((s.focus.pausedAt ?? now) - s.focus.startedAt - s.focus.pausedFor) / 60_000
      return { ...s, focus: { ...s.focus, minutes: Math.min(480, Math.max(gone + 1, s.focus.minutes + a.minutes)) } }
    }
    case 'focus.pause': return s.focus && !s.focus.pausedAt ? { ...s, focus: { ...s.focus, pausedAt: now } } : s
    case 'focus.resume': return s.focus?.pausedAt ? { ...s, focus: { ...s.focus, pausedFor: s.focus.pausedFor + Math.max(0, now - s.focus.pausedAt), pausedAt: null } } : s
    case 'focus.stop': return logFocus(s, now)

    case 'care.water': return { ...s, care: { ...s.care, lastWater: now, snoozed: omit(s.care.snoozed, 'water') } }
    case 'care.break': return { ...s, care: { ...s.care, lastBreak: now, snoozed: omit(s.care.snoozed, 'break') } }
    case 'care.snooze': {
      const times = (s.care.snoozed[a.kind]?.times ?? 0) + 1
      const backoff = times >= 2 ? a.minutes * 2 ** Math.min(3, times - 1) : a.minutes
      return { ...s, care: { ...s.care, snoozed: { ...s.care.snoozed, [a.kind]: { until: now + backoff * 60_000, times } } } }
    }
    case 'care.seen': return { ...s, care: { ...s.care, lastNudge: a.nudge ? now : s.care.lastNudge, seen: [...s.care.seen.filter(k => k !== a.key), a.key].slice(-400) } }
  }
}

const omit = <T,>(o: Record<string, T>, k: string): Record<string, T> => {
  const { [k]: _gone, ...rest } = o
  return rest
}

/** Pausing a task keeps the time already spent by shrinking what is left. */
const bank = (s: Core, now: number): Core => ({
  ...s,
  tasks: s.tasks.map(t => (t.startedAt !== null && !t.doneAt ? { ...t, startedAt: null, minutes: Math.min(1440, Math.max(5, Math.round(t.minutes - Math.max(0, now - t.startedAt) / 60_000))) } : t))
})

/** Copied text joins the history; a repeat moves to the top instead of appearing twice. */
export const addClip = (clips: Clip[], text: string, now: number, uid: () => string, keepDays: number): Clip[] => {
  const old = clips.find(c => c.text === text)
  const fresh: Clip = { id: old?.id ?? uid(), text, pinned: old?.pinned ?? false, at: now }
  return pruneClips([fresh, ...clips.filter(c => c !== old)], now, keepDays)
}
export const pruneClips = (clips: Clip[], now: number, keepDays: number): Clip[] => {
  const cut = now - keepDays * 86_400_000
  let loose = 0
  return clips.filter(c => c.pinned || (c.at >= cut && ++loose <= 200)).slice(0, 500)
}

export { tasksFor }

const LISTS = ['routine', 'tasks', 'workouts', 'sessions', 'notes', 'quotes', 'journal'] as const
/** Reverses one past change and leaves everything done since then alone. */
export const revert = (now: Core, before: Core, after: Core): Core => {
  let out: Core = now
  for (const k of LISTS) {
    const a = before[k] as Array<{ id: string }>, b = after[k] as Array<{ id: string }>
    if (a === b) continue
    const was = new Map(a.map(x => [x.id, x])), then = new Map(b.map(x => [x.id, x]))
    const back = a.filter(x => then.get(x.id) !== x), added = new Set(b.filter(x => !was.has(x.id)).map(x => x.id))
    const list = (now[k] as Array<{ id: string }>).filter(x => !added.has(x.id)).map(x => back.find(y => y.id === x.id) ?? x)
    const have = new Set(list.map(x => x.id))
    // Removed items return to where they were, as closely as the current list allows
    for (const x of back) if (!have.has(x.id)) { const next = a.slice(a.indexOf(x) + 1).find(y => have.has(y.id)); const at = next ? list.findIndex(y => y.id === next.id) : list.length; list.splice(at, 0, x); have.add(x.id) }
    out = { ...out, [k]: list } as Core
  }
  if (before.days !== after.days) {
    const days = { ...out.days }
    for (const d of new Set([...Object.keys(before.days), ...Object.keys(after.days)])) if (before.days[d] !== after.days[d]) { if (before.days[d]) days[d] = before.days[d]; else delete days[d] }
    out = { ...out, days }
  }
  // Only one task can run at a time, whatever was restored
  const running = out.tasks.filter(t => t.startedAt !== null && !t.doneAt)
  if (running.length > 1) { const keep = activeTask(now)?.id ?? running[0]!.id; out = { ...out, tasks: out.tasks.map(t => (t.startedAt !== null && t.id !== keep ? { ...t, startedAt: null } : t)) } }
  return out
}
