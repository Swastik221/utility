import { describe, expect, it } from 'vitest'
import { newTask, reduce, type Core } from '../../src/shared/actions'
import { emptyState } from '../../src/shared/schema'
import { dayKey, minutesOf } from '../../src/shared/time'
import { upcoming } from '../../src/android/upcoming'

const at = (h: number, m = 0) => new Date(2026, 2, 3, h, m).getTime()
let n = 0; const uid = () => `u${++n}`
const base = (now: number): Core => reduce({ ...emptyState(now), journal: [], clips: [], meetings: [] }, { type: 'onboard', name: '', theme: 'nerds', mascot: 'inky', starter: 'student', wake: 420, sleep: 1380, gym: true }, now, uid)

describe('what the phone will say while the app is closed', () => {
  it('says nothing before setup or in quiet mode', () => {
    expect(upcoming({ ...emptyState(at(9)), journal: [], clips: [], meetings: [] }, at(9))).toEqual([])
    const s = base(at(9)); expect(upcoming({ ...s, settings: { ...s.settings, quiet: true } }, at(9))).toEqual([])
  })
  it('is in order, in the future, and never repeats itself', () => {
    const now = at(9), l = upcoming(base(now), now)
    expect(l.length).toBeGreaterThan(5)
    expect(l.every((x, i) => x.at > now && (i === 0 || x.at >= l[i - 1]!.at))).toBe(true)
    expect(new Set(l.map(x => x.nudge.key)).size).toBe(l.length)
  })
  it('lets people sleep', () => {
    const now = at(21), night = upcoming(base(now), now).filter(x => { const m = minutesOf(x.at); return m >= 1390 || m < 415 })
    expect(night.filter(x => x.nudge.kind !== 'bedtime')).toEqual([])
  })
  it('keeps soft messages at least half an hour apart', () => {
    const now = at(9), soft = upcoming(base(now), now).filter(x => ['water', 'break', 'start', 'morning'].includes(x.nudge.kind))
    for (let i = 1; i < soft.length; i++) expect(soft[i]!.at - soft[i - 1]!.at).toBeGreaterThanOrEqual(30 * 60_000)
  })
  it('announces the end of a timer to the second, even in quiet mode', () => {
    const now = at(9, 3) + 17_000; let s = base(now)
    s = { ...s, settings: { ...s.settings, quiet: true } }
    s = reduce(s, { type: 'focus.start', kind: 'focus', minutes: 50, taskId: null }, now, uid)
    const f = upcoming(s, now).find(x => x.nudge.kind === 'focus')
    expect(f?.at).toBe(now + 50 * 60_000)
    s = reduce(s, { type: 'focus.pause' }, now + 60_000, uid)
    expect(upcoming(s, now + 60_000).some(x => x.nudge.kind === 'focus')).toBe(false)
  })
  it('warns five minutes before a meeting', () => {
    const now = at(9), s = { ...base(now), meetings: [{ id: 'm', title: 'Standup', start: at(11, 7), end: at(11, 30), allDay: false, link: 'https://meet.google.com/abc' }] }
    const m = upcoming(s, now).find(x => x.nudge.kind === 'meeting')
    expect(m?.at).toBe(at(11, 2)); expect(m?.nudge.text).toBe('Standup in 5 min.')
  })
  it('knows which task a message is about, and copes with a very full plan quickly', () => {
    const now = at(9); let s = base(now)
    s = { ...s, tasks: Array.from({ length: 3000 }, (_, i) => newTask({ title: `Task ${i}`, day: dayKey(now + (i % 9) * 86_400_000) }, now, uid)) }
    s = reduce(s, { type: 'task.start', id: s.tasks[0]!.id }, now, uid)
    const t0 = performance.now(), l = upcoming(s, now); expect(performance.now() - t0).toBeLessThan(2500)
    expect(l.find(x => x.nudge.kind === 'overrun' || x.nudge.kind === 'checkin')?.about).toBe(s.tasks[0]!.id)
  })
})
