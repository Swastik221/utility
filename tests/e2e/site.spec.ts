import { test } from '@playwright/test'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { newTask, reduce, type Core } from '../../src/shared/actions'
import { emptyState } from '../../src/shared/schema'
import { addDays, dayKey, weekday } from '../../src/shared/time'
import { act, launch, nav } from './app'

// Pictures for the landing page: a believable week, seen at ten in the morning. Run with SITE_SHOTS=1.
test.skip(!process.env.SITE_SHOTS, 'only for making pictures')
for (const theme of ['larpers', 'nerds'] as const) test(`site pictures ${theme}`, async () => {
  const out = 'site/public/shots'; mkdirSync(out, { recursive: true })
  let n = 0; const uid = () => `s${++n}`
  // The most recent Tuesday to Thursday, so the week around it looks alive
  let day = dayKey(Date.now()); while (![2, 3, 4].includes(weekday(day))) day = addDays(day, -1)
  const at = (h: number, m = 0) => { const d = new Date(`${day}T00:00`); d.setHours(h, m); return d.getTime() }, now = at(10, 4)
  let s: Core = { ...emptyState(now), journal: [], clips: [], meetings: [] }
  s = reduce(s, { type: 'onboard', name: 'Sam', theme, mascot: theme === 'larpers' ? 'ronin' : 'inky', starter: 'developer', wake: 400, sleep: 1370, gym: true }, now, uid)
  const add = (t: Parameters<typeof newTask>[0]) => { s = { ...s, tasks: [...s.tasks, newTask({ day, ...t }, now, uid)] } }
  add({ title: 'Ship the search page', minutes: 90, top: true, startedAt: at(9, 20), firstStep: 'Open the failing test', priority: 'high' })
  add({ title: 'Reply to Maya about the contract', minutes: 20, top: true }); add({ title: 'Read 20 pages of Meditations', minutes: 40, start: 1235 }); add({ title: 'Book dentist', minutes: 10 }); add({ title: 'Plan the week', minutes: 25, doneAt: at(8, 5) })
  for (let w = 7; w >= 1; w--) for (const x of s.workouts) for (const d of x.days) {
    const k = addDays(day, -7 * w + ((d - weekday(day) + 7) % 7)); if (k >= day || (w === 4 && d > 3)) continue
    s = { ...s, sessions: [{ id: uid(), workoutId: x.id, name: x.name, day: k, startedAt: at(18) - w * 604_800_000, finishedAt: at(19) - w * 604_800_000, entries: x.exercises.map(e => ({ exercise: e.name, sets: Array.from({ length: e.sets }, () => ({ reps: e.reps, weight: ({ 'Bench press': 60, 'Squat': 80, 'Overhead press': 36, 'Barbell row': 52, 'Romanian deadlift': 70, 'Leg press': 120, 'Lat pulldown': 48, 'Incline dumbbell press': 20 } as Record<string, number>)[e.name] === undefined ? 0 : ({ 'Bench press': 60, 'Squat': 80, 'Overhead press': 36, 'Barbell row': 52, 'Romanian deadlift': 70, 'Leg press': 120, 'Lat pulldown': 48, 'Incline dumbbell press': 20 } as Record<string, number>)[e.name]! + Math.round((7 - w) * 0.9) * 2.5, done: true })) })) }, ...s.sessions] }
  }
  s = { ...s, settings: { ...s.settings, coverSeed: 5, coverPinned: true } }
  const dir = mkdtempSync(join(tmpdir(), 'stokewick-test-')), { journal: _j, clips: _c, meetings: _m, ...state } = s
  writeFileSync(join(dir, 'state.json'), JSON.stringify(state))
  const r = await launch(dir), p = r.main
  await p.clock.setFixedTime(now); await p.reload(); await p.getByRole('navigation').waitFor()
  const snap = async (name: string) => { await p.mouse.move(700, 5); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${theme}-${name}.png`, scale: 'css' }) }
  await snap('today'); await nav(p, 'Planner'); await snap('planner')
  await nav(p, 'Workout'); await p.getByRole('button', { name: 'Progress' }).click(); await snap('workout')
  await act(p, { type: 'journal.save', entry: { id: 'j', day, text: 'Woke up not wanting to start. Did the two minute thing anyway and looked up an hour later.\n\nWhat did I learn?\nThe dread is always bigger than the task. Write that on the wall.', mood: 'good', tags: ['focus', 'work'], favorite: true, updatedAt: 0 } })
  await nav(p, 'Journal'); await snap('journal')
  await r.close()
})
