import type { AppState, Block, Focus, Meeting, Persisted, Task } from './schema'
import { atMinute, dayKey, minutesOf, weekday, type DayKey } from './time'

export interface Item {
  id: string
  type: 'block' | 'task' | 'meeting'
  kind: Block['kind'] | 'task' | 'meeting'
  title: string
  start: number
  end: number
  fixed: boolean
  done: boolean
  link?: string | null
}

type Core = Pick<Persisted, 'routine' | 'days' | 'tasks'>

export const byStart = (a: { start: number }, b: { start: number }) => a.start - b.start

/** The blocks for a day: that day's own copy if it was edited, otherwise the routine for its weekday. */
export const blocksFor = (s: Core, key: DayKey): Block[] => {
  const own = s.days[key]
  if (own) return [...own].sort(byStart)
  const wd = weekday(key)
  return s.routine.filter(b => b.days.includes(wd)).map(({ days: _days, ...b }) => b).sort(byStart)
}

export const tasksFor = (s: Core, key: DayKey): Task[] => s.tasks.filter(t => t.day === key)

export const leftovers = (s: Core, today: DayKey): Task[] => s.tasks.filter(t => !t.doneAt && t.day !== null && t.day < today)

export const activeTask = (s: Pick<Persisted, 'tasks'>): Task | null => s.tasks.find(t => t.startedAt !== null && !t.doneAt) ?? null

export const meetingsFor = (meetings: Meeting[], key: DayKey): Meeting[] =>
  meetings.filter(m => !m.allDay && dayKey(m.start) === key).sort((a, b) => a.start - b.start)

export const timeline = (s: Core & { meetings: Meeting[] }, key: DayKey): Item[] => {
  const items: Item[] = blocksFor(s, key).map(b => ({
    id: b.id, type: 'block', kind: b.kind, title: b.title, start: b.start, end: b.start + b.length, fixed: !b.flexible, done: false
  }))
  for (const t of tasksFor(s, key)) {
    if (t.start !== null) items.push({ id: t.id, type: 'task', kind: 'task', title: t.title, start: t.start, end: t.start + t.minutes, fixed: false, done: !!t.doneAt })
  }
  for (const m of meetingsFor(s.meetings, key)) {
    const start = minutesOf(m.start)
    items.push({ id: m.id, type: 'meeting', kind: 'meeting', title: m.title, start, end: start + Math.max(5, Math.round((m.end - m.start) / 60_000)), fixed: true, done: false, link: m.link })
  }
  return items.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start))
}

/** Minutes already spent on a running task. */
export const spent = (t: Task, now: number): number => (t.startedAt === null ? 0 : Math.max(0, (now - t.startedAt) / 60_000))
export const overrun = (t: Task, now: number): number => Math.max(0, spent(t, now) - t.minutes)
export const remaining = (t: Task, now: number): number => {
  if (t.doneAt) return 0
  const left = t.minutes - spent(t, now)
  return left > 0 ? left : 15
}

const RANK = { high: 0, normal: 1, low: 2 }
export const inOrder = (tasks: Task[]): Task[] =>
  [...tasks].sort((a, b) =>
    Number(b.startedAt !== null) - Number(a.startedAt !== null) ||
    (a.start ?? 9999) - (b.start ?? 9999) ||
    Number(b.top) - Number(a.top) ||
    RANK[a.priority] - RANK[b.priority] ||
    a.createdAt - b.createdAt)

export interface Slot { id: string; start: number; end: number }
export interface Forecast { slots: Slot[]; finish: number; workLeft: number; overflow: string[] }

/** Places what is left of today around meals, workouts, meetings and sleep, and says when it will be finished. */
export const forecast = (s: Core & { meetings: Meeting[] }, now: number): Forecast => {
  const key = dayKey(now)
  const open = inOrder(tasksFor(s, key).filter(t => !t.doneAt))
  const items = timeline(s, key)
  const busy = items
    .filter(i => i.type === 'meeting' || (i.type === 'block' && !['work', 'study'].includes(i.kind)))
    .sort(byStart)
  const bed = items.find(i => i.kind === 'sleep' && i.start > 720)?.start ?? 1440
  const from = minutesOf(now)
  const taken = busy.map(b => ({ start: b.start, end: b.end }))
  const slots: Slot[] = []
  const overflow: string[] = []
  let workLeft = 0
  for (const t of open) {
    const need = Math.round(remaining(t, now))
    workLeft += need
    // What is running keeps running. Everything else takes the first gap it fits in, so a short task can go before dinner.
    let start = t.startedAt !== null ? from : Math.max(from, t.start ?? 0)
    if (t.startedAt === null) for (const b of [...taken].sort(byStart)) if (start < b.end && start + need > b.start) start = b.end
    const slot = { id: t.id, start, end: start + need }
    slots.push(slot); taken.push(slot)
    if (slot.end > bed) overflow.push(t.id)
  }
  const fits = slots.filter(x => !overflow.includes(x.id))
  return { slots, finish: Math.max(from, ...(fits.length ? fits : slots).map(x => x.end)), workLeft, overflow }
}

/** Keeps fixed blocks still and moves flexible ones out of the way, in order, starting at `from`. */
export const reflow = (blocks: Block[], from: number): { blocks: Block[]; overflow: Block[] } => {
  const sorted = [...blocks].sort(byStart)
  const fixed = sorted.filter(b => !b.flexible)
  const overflow: Block[] = []
  let cursor = 0
  const out = sorted.map(b => {
    if (!b.flexible || b.start + b.length <= from) return b
    let start = Math.max(b.start, cursor)
    for (const f of fixed) if (start < f.start + f.length && start + b.length > f.start) start = f.start + f.length
    cursor = start + b.length
    if (start > 1439 || cursor > 1440) {
      overflow.push(b)
      return b
    }
    return start === b.start ? b : { ...b, start }
  })
  return { blocks: out.sort(byStart), overflow }
}

export const clashes = (items: Item[]): Array<[Item, Item]> => {
  const out: Array<[Item, Item]> = []
  const meetings = items.filter(i => i.type === 'meeting')
  for (const m of meetings) for (const i of items) if (i.type === 'task' && !i.done && i.start < m.end && i.end > m.start) out.push([m, i])
  return out
}

export const currentItem = (items: Item[], minute: number): Item | null =>
  items.filter(i => !i.done && i.start <= minute && i.end > minute).sort((a, b) => b.start - a.start)[0] ?? null
export const nextItem = (items: Item[], minute: number): Item | null => items.find(i => !i.done && i.start > minute) ?? null

export const focusLeft = (f: Focus, now: number): number => {
  const until = f.pausedAt ?? now
  return Math.max(0, f.minutes * 60_000 - (until - f.startedAt - f.pausedFor))
}

export const workoutFor = (s: Pick<Persisted, 'workouts'>, key: DayKey) => s.workouts.find(w => w.days.includes(weekday(key))) ?? null

export const inMeeting = (s: Pick<AppState, 'meetings'>, now: number): boolean => s.meetings.some(m => !m.allDay && m.start <= now && m.end > now)

export { atMinute }
