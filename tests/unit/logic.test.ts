import { describe, expect, it } from 'vitest'
import { Action, addClip, newTask, reduce, revert, type Core } from '@shared/actions'
import { answer, findTask, parseTask } from '@shared/assistant'
import { calculate } from '@shared/calc'
import { focusEnded, nextNudge } from '@shared/nudges'
import { QUOTES, quoteOfDay } from '@shared/quotes'
import { blocksFor, clashes, focusLeft, forecast, reflow, timeline } from '@shared/schedule'
import { Persisted } from '@shared/schema'
import { STARTERS, starterRoutine } from '@shared/starters'
import { addDays, atMinute, clock, dayKey, daysBetween, duration, parseClock, toInputTime, weekday } from '@shared/time'
import { CHARACTERS } from '@shared/voice'
import { history, oneRepMax, records, summary, volume, weeks } from '@shared/workout'
import { at, block, core, meeting, uid } from './_state'

const TODAY = '2026-01-05'
const run = (s: Core, now: number, ...actions: Action[]) => actions.reduce((x, a) => reduce(x, Action.parse(a), now, uid), s)
const withTask = (o = {}, now = at(9)) => { const s = core(now); return { ...s, tasks: [newTask({ title: 'Write report', minutes: 60, ...o }, now, uid)] } }

describe('time', () => {
  it('steps across months, leap years and daylight saving', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    for (let k = '2026-01-01', i = 0; i < 400; i++, k = addDays(k, 1)) expect(daysBetween('2026-01-01', k)).toBe(i)
  })
  it('formats clocks and durations', () => {
    expect([clock(0), clock(720), clock(785), clock(1439), clock(1440)]).toEqual(['12:00 am', '12:00 pm', '1:05 pm', '11:59 pm', '12:00 am'])
    expect(clock(785, false)).toBe('13:05')
    expect([duration(0), duration(59), duration(60), duration(95), duration(-4)]).toEqual(['0 min', '59 min', '1 h', '1 h 35 min', '0 min'])
    expect([parseClock('24:00'), parseClock('9:61'), parseClock('09:30')]).toEqual([null, null, 570])
    expect(toInputTime(570)).toBe('09:30')
    expect(dayKey(atMinute(TODAY, 1450))).toBe('2026-01-06')
  })
})

describe('typed tasks', () => {
  const now = at(9)
  it.each([
    ['gym at 6 for an hour', { title: 'Gym', start: 1080, minutes: 60 }],
    ['Gym at 6 for one hour.', { title: 'Gym', start: 1080, minutes: 60 }],
    ['call Rahul at 4:30pm for 20 min', { title: 'Call Rahul', start: 990, minutes: 20 }],
    ['read 20 pages tomorrow at 9', { title: 'Read 20 pages', start: 540, day: '2026-01-06' }],
    ['deep work for 1h 30m', { title: 'Deep work', minutes: 90 }],
    ['deep work 1.5 hours !high', { title: 'Deep work', minutes: 90, priority: 'high' }],
    ['stretch every day for 10 minutes', { title: 'Stretch', minutes: 10, repeat: 'daily' }],
    ['review PR on friday', { title: 'Review PR', day: '2026-01-09' }],
    ['plan week next monday', { title: 'Plan week', day: '2026-01-12' }],
    ['lunch at noon', { title: 'Lunch', start: 720 }],
    ['standup at 10', { title: 'Standup', start: 600 }],
    ['flight at 00:15', { title: 'Flight', start: 15 }],
    ['buy 2 m cable', { title: 'Buy cable' }]
  ])('reads %s', (text, want) => expect(parseTask(text, now)).toMatchObject(want))
  it('never produces an invalid task, whatever is typed', () => {
    const bits = ['at', '99', '25:99', 'for', '0', 'min', '!high', '💥', 'tomorrow', '-5', '1e9', 'hours', '<script>', '"', '\\', 'every day', 'am', ' ']
    for (let i = 0; i < 3000; i++) {
      const text = Array.from({ length: 1 + (i % 9) }, (_, j) => bits[(i * 7 + j * (i % 13)) % bits.length]).join(' ')
      const r = answer(text, core(now), now, uid)
      expect(r.text.length).toBeGreaterThan(0)
      for (const a of r.actions) expect(() => Persisted.parse(strip(reduce(core(now), Action.parse(a), now, uid)))).not.toThrow()
    }
  })
  it('finds a task from loose words, but not from nothing', () => {
    const tasks = withTask().tasks
    expect(findTask(tasks, 'the report')?.title).toBe('Write report')
    expect(findTask(tasks, 'banana split')).toBeNull()
    expect(findTask(tasks, '  ')).toBeNull()
  })
})
const strip = ({ journal: _j, clips: _c, meetings: _m, ...rest }: Core) => rest

describe('talking to the planner', () => {
  const now = at(9)
  const ask = (q: string, s: Core = withTask(), t = now) => { const r = answer(q, s, t, uid); return { ...r, state: run(s, t, ...r.actions) } }
  it('answers from the real plan', () => {
    expect(ask("What's left today?").text).toContain('Write report')
    expect(ask('when will I be free').text).toContain('10:00 am')
    const going = run(withTask(), now, { type: 'task.start', id: withTask().tasks[0]!.id })
    expect(ask('what am I doing now?', going).text).toContain('Write report')
  })
  it('gives the finish time of the running task', () => {
    const s = withTask()
    const on = run(s, now, { type: 'task.start', id: s.tasks[0]!.id })
    expect(ask('when should this be finished', on, at(9, 20)).text).toContain('10:00 am')
  })
  it('adds, extends, moves, completes and notes', () => {
    expect(ask('Remind me to call Rahul').state.tasks.at(-1)!.title).toBe('Call Rahul')
    const s = withTask(); const id = s.tasks[0]!.id
    const on = run(s, now, { type: 'task.start', id })
    expect(ask('Give me another 20 minutes', on).state.tasks[0]!.minutes).toBe(80)
    expect(ask('move the report to tomorrow').state.tasks[0]!.day).toBe('2026-01-06')
    expect(ask('move everything to tomorrow').state.tasks.every(t => t.day === '2026-01-06')).toBe(true)
    expect(ask('done', on).state.tasks[0]!.doneAt).toBe(now)
    expect(ask("I'm done with the report").state.tasks[0]!.doneAt).toBe(now)
    expect(ask('note: use the new sales numbers', on).state.tasks[0]!.notes).toBe('use the new sales numbers')
    expect(ask('note: buy milk').state.notes[0]!.text).toBe('buy milk')
    expect(ask('add note to report: cite the source').state.tasks[0]!.notes).toBe('cite the source')
  })
  it('turns procrastination into a two minute start', () => {
    for (const q of ["I'm stuck", 'I keep procrastinating', "I can't focus", "I don't feel like it", 'feeling lazy']) {
      const { state } = ask(q)
      expect(state.focus).toMatchObject({ kind: 'tiny', minutes: 2 })
      expect(state.tasks[0]!.startedAt).toBe(now)
    }
  })
  it('is gentle when someone is low, in both themes', () => {
    for (const theme of ['larpers', 'nerds'] as const) {
      const s = withTask(); s.settings = { ...s.settings, theme }
      const r = ask('I feel sad and alone', s)
      expect(r.actions).toHaveLength(0)
      expect(r.text).toContain('do not have to be productive')
    }
  })
  it('says so when it does not understand', () => expect(ask('purple monkey dishwasher').text).toContain('did not catch'))
  it('does sums and conversions', () => {
    expect(ask('what is 15% of 80').text).toBe('12')
    expect(ask('10 km to mi').text).toBe('6.213712')
  })
})

describe('calculator', () => {
  it.each([['2+3*4', 14], ['(2+3)*4', 20], ['2^3^2', 512], ['-2^2', -4], ['100+10%', 110], ['200-25%', 150], ['15% of 80', 12], ['1,200/4', 300], ['0.1+0.2', 0.3], ['5 ft to cm', 152.4], ['32 f to c', 0], ['.5*4', 2]])('%s', (q, want) => expect(calculate(q)).toBe(want))
  it.each(['', '1/0', '2+', '(1', 'alert(1)', 'process.exit()', '1 kg to km', '('.repeat(150), '1..2', '9'.repeat(400)])('refuses %s', q => expect(calculate(q)).toBeNull())
})

describe('schedule', () => {
  it('uses the routine until a day is edited, and leaves the routine alone', () => {
    let s = core()
    s = run(s, at(9), { type: 'routine.save', block: { ...block({ id: 'a', start: 540 }), days: [1, 2, 3, 4, 5] } })
    expect(blocksFor(s, TODAY)).toHaveLength(1)
    expect(blocksFor(s, '2026-01-04')).toHaveLength(0)
    s = run(s, at(9), { type: 'block.save', day: TODAY, block: block({ id: 'a', start: 600 }) })
    expect(blocksFor(s, TODAY)[0]!.start).toBe(600)
    expect(blocksFor(s, '2026-01-06')[0]!.start).toBe(540)
    s = run(s, at(9), { type: 'day.reset', day: TODAY })
    expect(blocksFor(s, TODAY)[0]!.start).toBe(540)
  })
  it('moves flexible blocks and never fixed ones', () => {
    const { blocks } = reflow([block({ id: 'a', start: 540, length: 120 }), block({ id: 'b', start: 600 }), block({ id: 'lunch', start: 720, length: 45, flexible: false }), block({ id: 'c', start: 700 })], 0)
    const by = Object.fromEntries(blocks.map(b => [b.id, b.start]))
    expect(by).toEqual({ a: 540, b: 660, lunch: 720, c: 765 })
  })
  it('keeps every flexible block clear of fixed ones, for thousands of random days', () => {
    let seed = 7; const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    for (let i = 0; i < 2000; i++) {
      const list = Array.from({ length: 1 + rnd(9) }, (_, j) => block({ id: `b${j}`, start: rnd(1300), length: 5 + rnd(120), flexible: rnd(3) > 0 }))
      const { blocks, overflow } = reflow(list, 0)
      expect(blocks).toHaveLength(list.length)
      const lost = new Set(overflow.map(b => b.id))
      const fixed = blocks.filter(b => !b.flexible)
      for (const f of fixed) expect(list.find(b => b.id === f.id)!.start).toBe(f.start)
      const moved = blocks.filter(b => b.flexible && !lost.has(b.id))
      for (const m of moved) for (const o of [...fixed, ...moved]) if (o !== m) expect(m.start < o.start + o.length && m.start + m.length > o.start).toBe(false)
    }
  })
  it('plans tasks around meetings and meals and flags what will not fit', () => {
    const s: Core = { ...withTask({ minutes: 90 }), meetings: [meeting({ start: at(9, 30), end: at(10) })], days: { [TODAY]: [block({ id: 'l', kind: 'meal', start: 660, length: 60, flexible: false }), block({ id: 'z', kind: 'sleep', start: 1380, length: 60, flexible: false })] } }
    expect(forecast(s, at(9)).slots[0]).toMatchObject({ start: 720, end: 810 })
    expect(forecast(s, at(22, 30)).overflow).toHaveLength(1)
  })
  it('puts a short task into a gap that a long one does not fit', () => {
    const base = withTask({ minutes: 120, top: true })
    const s: Core = { ...base, tasks: [...base.tasks, newTask({ title: 'Short', minutes: 20 }, at(9), uid)], days: { [TODAY]: [block({ id: 'l', kind: 'meal', start: 570, length: 60, flexible: false }), block({ id: 'z', kind: 'sleep', start: 1380, length: 60, flexible: false })] } }
    const f = forecast(s, at(9))
    expect(f.slots.map(x => [x.start, x.end])).toEqual([[630, 750], [540, 560]])
    expect(f.finish).toBe(750)
  })
  it('never double-books, for hundreds of random days', () => {
    let seed = 11; const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    for (let i = 0; i < 400; i++) {
      const s: Core = { ...core(), tasks: Array.from({ length: 1 + rnd(8) }, () => newTask({ title: 'T', minutes: 5 + rnd(150) }, at(9), uid)), days: { [TODAY]: Array.from({ length: rnd(5) }, (_, j) => block({ id: `m${j}`, kind: 'meal', start: rnd(1300), length: 5 + rnd(90), flexible: false })) } }
      const { slots } = forecast(s, at(9))
      const all = [...slots, ...s.days[TODAY]!.map(b => ({ start: b.start, end: b.start + b.length }))]
      for (const a of slots) for (const b of all) if (a !== b) expect(a.start < b.end && a.end > b.start).toBe(false)
    }
  })
  it('spots a task that clashes with a meeting', () => {
    const s: Core = { ...withTask({ start: 570 }), meetings: [meeting({ start: at(10), end: at(10, 30) })] }
    expect(clashes(timeline(s, TODAY))).toHaveLength(1)
  })
  it('replans missed tasks from now', () => {
    const s = withTask({ start: 540 }, at(8))
    const t = run(s, at(14, 3), { type: 'day.replan' }).tasks[0]!
    expect(t.start).toBe(845)
  })
})

describe('tasks', () => {
  const now = at(9)
  it('runs one task at a time and keeps progress when switching', () => {
    let s = withTask()
    s = run(s, now, { type: 'task.add', task: { title: 'Second' } })
    const [a, b] = s.tasks
    s = run(s, now, { type: 'task.start', id: a!.id })
    s = run(s, at(9, 20), { type: 'task.start', id: b!.id })
    expect(s.tasks.filter(t => t.startedAt)).toHaveLength(1)
    expect(s.tasks[0]!.minutes).toBe(40)
  })
  it('never grows past what a saved file can hold, and drops the oldest finished tasks first', () => {
    const many = Array.from({ length: 20_000 }, (_, i) => newTask({ title: `t${i}`, doneAt: i < 10 ? 1000 - i : null }, now, uid))
    const s = run({ ...core(), tasks: many }, now, { type: 'task.add', task: { title: 'New' } })
    expect(s.tasks).toHaveLength(20_000)
    expect(s.tasks.some(t => t.title === 'New')).toBe(true)
    expect(s.tasks.some(t => t.title === 't9')).toBe(false)
    expect(() => Persisted.parse(strip(s))).not.toThrow()
  })
  it('repeats without duplicating', () => {
    let s = withTask({ repeat: 'weekdays', day: '2026-01-09' }, at(9, 0, 9))
    const id = s.tasks[0]!.id
    s = run(s, at(10, 0, 9), { type: 'task.done', id, done: true })
    expect(s.tasks.map(t => t.day)).toEqual(['2026-01-09', '2026-01-12'])
    s = run(s, at(10, 1, 9), { type: 'task.done', id, done: false }, { type: 'task.done', id, done: true })
    expect(s.tasks).toHaveLength(2)
  })
  it('carries old tasks forward only when asked', () => {
    const s = withTask({ day: '2026-01-02' })
    expect(run(s, now, { type: 'day.carry', ids: null }).tasks[0]!.day).toBe(TODAY)
  })
  it('refuses to smuggle fields past validation', () => {
    expect(Action.safeParse({ type: 'task.patch', id: 'x', patch: { doneAt: 1 } }).success).toBe(false)
    expect(Action.safeParse({ type: 'task.patch', id: 'x', patch: { evil: 1 } }).success).toBe(false)
    expect(Action.safeParse({ type: 'settings.patch', patch: { onboarded: true } }).success).toBe(false)
    expect(Action.safeParse({ type: 'settings.patch', patch: { customFace: '../../etc/passwd' } }).success).toBe(false)
    expect(Action.safeParse({ type: 'shot.add' }).success).toBe(false)
  })
})

describe('undo', () => {
  const now = at(9)
  it('reverses one change and keeps everything done since', () => {
    let s = withTask()
    s = run(s, now, { type: 'task.add', task: { title: 'Second' } }, { type: 'note.save', note: { id: 'n', text: 'hi', pinned: false, taskId: s.tasks[0]!.id, createdAt: 1, updatedAt: 1 } })
    const before = s, first = s.tasks[0]!.id
    const after = run(s, now, { type: 'task.remove', id: first })
    const later = run(after, now, { type: 'task.add', task: { title: 'Third' } }, { type: 'task.patch', id: s.tasks[1]!.id, patch: { title: 'Second, edited' } })
    const u = revert(later, before, after)
    expect(u.tasks.map(t => t.title)).toEqual(['Write report', 'Second, edited', 'Third'])
    expect(u.notes[0]!.taskId).toBe(first)
  })
  it('removes the copy a repeating task made, and resets days', () => {
    const s = withTask({ repeat: 'daily' })
    const done = run(s, now, { type: 'task.done', id: s.tasks[0]!.id, done: true })
    expect(done.tasks).toHaveLength(2)
    expect(revert(done, s, done).tasks).toEqual(s.tasks)
    const d = run(s, now, { type: 'block.save', day: TODAY, block: block({ id: 'a', start: 60 }) }), gone = run(d, now, { type: 'day.reset', day: TODAY })
    expect(revert(gone, d, gone).days).toEqual(d.days)
  })
  it('never leaves two tasks running', () => {
    const s = run(withTask(), now, { type: 'task.add', task: { title: 'B' } }), on = run(s, now, { type: 'task.start', id: s.tasks[0]!.id })
    const done = run(on, now, { type: 'task.done', id: s.tasks[0]!.id, done: true }), later = run(done, now, { type: 'task.start', id: s.tasks[1]!.id })
    const u = revert(later, on, done)
    expect(u.tasks.filter(t => t.startedAt).map(t => t.title)).toEqual(['B'])
    expect(u.tasks[0]!.doneAt).toBeNull()
  })
})

describe('focus', () => {
  it('pauses, resumes and logs only real minutes', () => {
    const s0 = withTask(); const id = s0.tasks[0]!.id
    let s = run(s0, at(9), { type: 'focus.start', kind: 'focus', minutes: 25, taskId: id })
    expect(s.tasks[0]!.startedAt).toBe(at(9))
    s = run(s, at(9, 10), { type: 'focus.pause' })
    expect(focusLeft(s.focus!, at(12))).toBe(15 * 60_000)
    s = run(s, at(12), { type: 'focus.resume' })
    expect(focusLeft(s.focus!, at(12, 5))).toBe(10 * 60_000)
    s = run(s, at(12, 5), { type: 'focus.stop' })
    expect(s.focusLog.at(-1)!.minutes).toBe(15)
  })
  it('can be set to any length by typing, and stretched or cut while it runs', () => {
    const s0 = withTask()
    for (const [q, n] of [['focus', 25], ['focus 50', 50], ['focus for 1 hour', 60], ['start a 90 minute focus', 90], ['timer 10 min', 10], ['focus for 1h 15m', 75], ['set a timer for 3 minutes', 3]] as const) {
      const r = answer(q, s0, at(9), uid)
      expect(r.actions[0], q).toMatchObject({ type: 'focus.start', kind: 'focus', minutes: n })
    }
    let s = run(s0, at(9), { type: 'focus.start', kind: 'focus', minutes: 25, taskId: null })
    s = run(s, at(9, 10), { type: 'focus.adjust', minutes: 5 }); expect(s.focus!.minutes).toBe(30)
    s = run(s, at(9, 10), { type: 'focus.adjust', minutes: -60 }); expect(focusLeft(s.focus!, at(9, 10))).toBe(60_000)
    s = run(s, at(9, 10), { type: 'focus.adjust', minutes: 240 }, { type: 'focus.adjust', minutes: 240 }, { type: 'focus.adjust', minutes: 240 }); expect(s.focus!.minutes).toBe(480)
    expect(() => Persisted.parse(strip(s))).not.toThrow()
  })
  it('survives the clock moving backwards while paused', () => {
    let s = run(core(), at(9), { type: 'focus.start', kind: 'focus', minutes: 25, taskId: null }, { type: 'focus.pause' })
    s = run(s, at(8), { type: 'focus.resume' })
    expect(() => Persisted.parse(strip(s))).not.toThrow()
  })
  it('never logs more than the timer length after the computer sleeps', () => {
    let s = run(core(), at(9), { type: 'focus.start', kind: 'focus', minutes: 25, taskId: null })
    s = run(s, at(18), { type: 'focus.stop' })
    expect(s.focusLog.at(-1)!.minutes).toBe(25)
  })
})

describe('reminders', () => {
  const ready = (o: Partial<Core['settings']> = {}, now = at(9)): Core => { const s = withTask({}, now); return { ...s, settings: { ...s.settings, onboarded: true, ...o }, care: { ...s.care, seen: [`morning:${TODAY}`] } } }
  it('stays silent when quiet, away, in a meeting or focusing', () => {
    const s = ready({}, at(6))
    expect(nextNudge(s, at(9), 0)).not.toBeNull()
    expect(nextNudge({ ...s, settings: { ...s.settings, quiet: true } }, at(9), 0)).toBeNull()
    expect(nextNudge(s, at(9), 600)).toBeNull()
    expect(nextNudge({ ...s, meetings: [meeting({ start: at(8, 50), end: at(9, 30) })] }, at(9), 0)).toBeNull()
    expect(nextNudge(run(s, at(8, 59), { type: 'focus.start', kind: 'focus', minutes: 25, taskId: null }), at(9), 0)).toBeNull()
  })
  it('warns once before a meeting, with its link', () => {
    const s: Core = { ...ready(), meetings: [meeting({ start: at(10), end: at(11), link: 'https://meet.google.com/abc' })] }
    expect(nextNudge(s, at(9, 50), 0)).toBeNull()
    const n = nextNudge(s, at(9, 56), 0)!
    expect(n).toMatchObject({ kind: 'meeting', link: 'https://meet.google.com/abc' })
    expect(nextNudge(run(s, at(9, 56), { type: 'care.seen', key: n.key, nudge: true }), at(9, 57), 0)).toBeNull()
  })
  it('never sends soft reminders less than 30 minutes apart over a whole day', () => {
    let s = ready({ strictness: 'normal' }, at(8))
    let last = -Infinity
    const soft: number[] = []
    for (let t = at(8); t < at(18); t += 60_000) {
      const n = nextNudge(s, t, 0)
      if (!n) continue
      s = run(s, t, { type: 'care.seen', key: n.key, nudge: true })
      if (['water', 'break', 'checkin', 'start', 'morning'].includes(n.kind)) { expect(t - last).toBeGreaterThanOrEqual(30 * 60_000); last = t; soft.push(t) }
      s = run(s, t, ...n.buttons[0]!.actions.filter(a => a.type.startsWith('care')))
    }
    expect(soft.length).toBeGreaterThan(2)
    expect(soft.length).toBeLessThan(16)
  })
  it('does not repeat an ignored break reminder until another full interval has passed', () => {
    let s = ready({ remind: { ...core().settings.remind, water: false, checkins: false } }, at(8))
    const times: number[] = []
    for (let t = at(8); t < at(13); t += 60_000) { const n = nextNudge(s, t, 0); if (n?.kind === 'break') { times.push((t - at(8)) / 60_000); s = run(s, t, { type: 'care.seen', key: n.key, nudge: true }) } }
    expect(times).toEqual([90, 180, 270])
  })
  it('backs off when someone keeps pressing Later', () => {
    let s = ready()
    const waits: number[] = []
    for (let i = 0; i < 4; i++) { s = run(s, at(9), { type: 'care.snooze', kind: 'water', minutes: 15 }); waits.push((s.care.snoozed.water!.until - at(9)) / 60_000) }
    expect(waits).toEqual([15, 30, 60, 120])
  })
  it('checks in halfway, and never in gentle mode', () => {
    const base = ready({}, at(9))
    const on = run(base, at(9), { type: 'task.start', id: base.tasks[0]!.id })
    expect(nextNudge(on, at(9, 31), 0)?.kind).toBe('checkin')
    expect(nextNudge({ ...on, settings: { ...on.settings, strictness: 'gentle' } }, at(9, 31), 0)).toBeNull()
  })
  it('strict mode asks again every 15 minutes, normal asks once', () => {
    for (const [strictness, want] of [['normal', 1], ['strict', 4]] as const) {
      const base = ready({ strictness, remind: { ...core().settings.remind, water: false, breaks: false, checkins: false } }, at(9))
      let s = run(base, at(9), { type: 'task.start', id: base.tasks[0]!.id }); let n = 0
      for (let t = at(10, 1); t < at(11); t += 60_000) { const x = nextNudge(s, t, 0); if (x?.kind === 'overrun') { n++; s = run(s, t, { type: 'care.seen', key: x.key, nudge: true }) } }
      expect(n).toBe(want)
    }
  })
  it('offers to continue after the two minute start', () => {
    const s = run(ready(), at(9), { type: 'focus.start', kind: 'tiny', minutes: 2, taskId: null })
    expect(focusEnded(s)!.buttons[0]!.label).toContain('Keep going')
  })
  it('does not say good morning just after midnight', () => {
    const s = { ...ready({}, at(0)), care: { ...core().care, lastBreak: at(0), lastWater: at(0), seen: [] } }
    expect(nextNudge(s, at(0, 5), 0)?.kind).not.toBe('morning')
    expect(nextNudge(s, at(7), 0)?.kind).toBe('morning')
  })
  it('speaks without shame in either voice', () => {
    const banned = /\b(lazy|pathetic|weak|loser|failure|useless|shame|stupid)\b/i
    for (const c of CHARACTERS) for (const l of [c.line, ...c.idle]) expect(l).not.toMatch(banned)
  })
})

describe('workouts', () => {
  const now = at(18)
  const w = { id: 'w', name: 'Push', muscles: ['Chest' as const], days: [1], exercises: [{ id: 'e', name: 'Bench press', sets: 2, reps: 10, weight: 40, rest: 90, notes: '' }] }
  const did = (weight: number, reps: number, day: number) => {
    let s = run(core(at(18, 0, day)), at(18, 0, day), { type: 'workout.save', workout: w }, { type: 'session.start', workoutId: 'w' })
    const x = s.sessions[0]!
    s = run(s, at(18, 30, day), { type: 'session.save', session: { ...x, entries: x.entries.map(e => ({ ...e, sets: e.sets.map(y => ({ ...y, weight, reps, done: true })) })) } }, { type: 'session.finish', id: x.id })
    return s.sessions[0]!
  }
  it('starts from last time and finds records', () => {
    const sessions = [did(50, 8, 6), did(45, 10, 5)]
    let s: Core = { ...core(at(18, 0, 7)), workouts: [w], sessions }
    s = run(s, at(18, 0, 7), { type: 'session.start', workoutId: 'w' })
    expect(s.sessions[0]!.entries[0]!.sets[0]).toEqual({ reps: 8, weight: 50, done: false })
    expect(records(sessions)[0]).toMatchObject({ weight: 50, reps: 8 })
    expect(history(sessions, 'Bench press').map(h => h.top)).toEqual([45, 50])
    expect(volume(sessions[0]!)).toBe(800)
    expect(summary(sessions, '2026-01-07')).toMatchObject({ week: 2, month: 2, weekVolume: 1700 })
    expect(weeks(sessions, '2026-01-07').at(-1)).toMatchObject({ workouts: 2 })
  })
  it('does not count unfinished sets or open sessions', () => {
    const s = run(core(now), now, { type: 'workout.save', workout: w }, { type: 'session.start', workoutId: 'w' })
    expect(volume(s.sessions[0]!)).toBe(0)
    expect(records(s.sessions)).toEqual([])
    expect(run(s, now, { type: 'session.start', workoutId: 'w' }).sessions).toHaveLength(1)
  })
  it('gives each weekday one workout', () => {
    const s = run(core(), now, { type: 'workout.save', workout: w }, { type: 'workout.save', workout: { ...w, id: 'x' } })
    expect(s.workouts.filter(q => q.days.includes(1)).map(q => q.id)).toEqual(['x'])
  })
  it('estimates one rep max sensibly', () => { expect(oneRepMax(100, 1)).toBe(100); expect(Math.round(oneRepMax(100, 10))).toBe(133); expect(oneRepMax(50, 100)).toBe(oneRepMax(50, 12)) })
})

describe('content', () => {
  it('shows a different quote every day until all have appeared', () => {
    const seen = new Set<string>()
    for (let i = 0; i < QUOTES.length; i++) seen.add(quoteOfDay(addDays(TODAY, i)).id)
    expect(seen.size).toBe(QUOTES.length)
    expect(quoteOfDay('2020-02-02').text).toBeTruthy()
  })
  it('gives every quote a person and a source', () => { for (const q of QUOTES) expect(q.by && q.source && q.field && q.text.length < 200).toBeTruthy() })
  it('builds valid starter days for early birds and night owls', () => {
    for (const starter of STARTERS) for (const [wake, sleep] of [[420, 1380], [300, 1260], [660, 120], [0, 1439], [720, 720]] as const) for (const gym of [true, false]) {
      const s = run(core(), at(9), { type: 'onboard', name: ' Sam ', theme: 'nerds', mascot: 'inky', starter, wake, sleep, gym })
      expect(() => Persisted.parse(strip(s))).not.toThrow()
      expect(s.settings).toMatchObject({ name: 'Sam', onboarded: true })
      expect(starterRoutine(starter, wake, sleep, gym, uid).routine.length).toBeGreaterThan(0)
    }
  })
  it('keeps pinned clips and drops old ones', () => {
    let c = addClip([], 'a', at(9), uid, 7)
    c = addClip(c, 'b', at(9, 1), uid, 7)
    c = addClip(c, 'a', at(9, 2), uid, 7)
    expect(c.map(x => x.text)).toEqual(['a', 'b'])
    c = c.map(x => ({ ...x, pinned: x.text === 'b' }))
    expect(addClip(c, 'z', at(9, 0, 20), uid, 7).map(x => x.text)).toEqual(['z', 'b'])
  })
  it('keeps one journal entry per day', () => {
    const e = { id: 'j1', day: TODAY, text: 'a', mood: null, tags: [], favorite: false, updatedAt: 0 }
    const s = run(core(), at(9), { type: 'journal.save', entry: e }, { type: 'journal.save', entry: { ...e, id: 'j2', text: 'b' } })
    expect(s.journal.map(x => x.text)).toEqual(['b'])
    expect(weekday(TODAY)).toBe(1)
  })
})
