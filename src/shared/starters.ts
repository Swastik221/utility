import type { BlockKind, RoutineBlock, Workout } from './schema'

export const STARTERS = ['student', 'developer', 'freelancer', 'blank'] as const
export type Starter = (typeof STARTERS)[number]
export const STARTER_INFO: Record<Starter, { title: string; about: string }> = {
  student: { title: 'Student', about: 'Two study blocks, class time, reading at night' },
  developer: { title: 'Maker', about: 'Long mornings for deep work, meetings after lunch' },
  freelancer: { title: 'Freelancer', about: 'Client work first, admin in one block' },
  blank: { title: 'My own', about: 'Only wake, meals and sleep. Add the rest yourself' }
}

const WEEK = [1, 2, 3, 4, 5]
const ALL = [0, 1, 2, 3, 4, 5, 6]

const PLAN: Record<Starter, Array<[string, BlockKind, number, number, boolean]>> = {
  student: [['Deep study', 'study', 120, 120, true], ['Short break', 'break', 240, 15, true], ['Classes', 'study', 255, 120, false], ['Assignments', 'study', 435, 120, true], ['Reading', 'personal', 840, 45, true]],
  developer: [['Deep work', 'work', 120, 150, true], ['Short break', 'break', 270, 15, true], ['Reviews and messages', 'work', 285, 75, true], ['Build', 'work', 435, 150, true], ['Learn something', 'study', 840, 45, true]],
  freelancer: [['Client work', 'work', 120, 180, true], ['Short break', 'break', 300, 15, true], ['Calls', 'work', 435, 60, false], ['Client work', 'work', 495, 120, true], ['Admin and invoices', 'work', 615, 45, true]],
  blank: []
}

/** Offsets are minutes after waking, so the whole day follows the person's own clock. */
export const starterRoutine = (starter: Starter, wake: number, sleep: number, gym: boolean, uid: () => string): { routine: RoutineBlock[]; workouts: Workout[] } => {
  const bed = sleep <= wake ? sleep + 1440 : sleep
  const make = (title: string, kind: BlockKind, offset: number, length: number, flexible: boolean, days: number[]): RoutineBlock | null => {
    const start = wake + offset
    return start + length > Math.min(bed, 1440) ? null : { id: uid(), title, kind, start, length, flexible, days }
  }
  const list = [
    make('Wake up and get ready', 'personal', 0, 45, false, ALL),
    make('Breakfast', 'meal', 60, 30, false, ALL),
    ...PLAN[starter].map(([t, k, o, l, f]) => make(t, k, o, l, f, WEEK)),
    make('Lunch', 'meal', 375, 45, false, ALL),
    gym ? make('Workout', 'workout', 675, 75, false, [1, 2, 4, 5]) : null,
    make('Dinner', 'meal', 765, 45, false, ALL),
    make('Journal', 'journal', bed - wake - 45, 15, true, ALL)
  ].filter((b): b is RoutineBlock => b !== null)
  if (bed < 1440) list.push({ id: uid(), title: 'Sleep', kind: 'sleep', start: bed, length: Math.max(5, 1440 - bed), flexible: false, days: ALL })

  const ex = (name: string, sets: number, reps: number, rest = 90) => ({ id: uid(), name, sets, reps, weight: 0, rest, notes: '' })
  const workouts: Workout[] = gym ? [
    { id: uid(), name: 'Chest and triceps', muscles: ['Chest', 'Arms'], days: [1], exercises: [ex('Bench press', 3, 10, 120), ex('Incline dumbbell press', 3, 12), ex('Cable fly', 3, 12, 60), ex('Triceps pushdown', 3, 12, 60), ex('Overhead extension', 3, 10, 60)] },
    { id: uid(), name: 'Back and biceps', muscles: ['Back', 'Arms'], days: [2], exercises: [ex('Pull-up', 3, 8, 120), ex('Barbell row', 3, 10, 120), ex('Lat pulldown', 3, 12), ex('Face pull', 3, 15, 60), ex('Dumbbell curl', 3, 12, 60)] },
    { id: uid(), name: 'Legs', muscles: ['Legs'], days: [4], exercises: [ex('Squat', 3, 8, 150), ex('Romanian deadlift', 3, 10, 120), ex('Leg press', 3, 12), ex('Leg curl', 3, 12, 60), ex('Calf raise', 4, 15, 45)] },
    { id: uid(), name: 'Shoulders and abs', muscles: ['Shoulders', 'Abs'], days: [5], exercises: [ex('Overhead press', 3, 8, 120), ex('Lateral raise', 3, 15, 60), ex('Rear delt fly', 3, 15, 60), ex('Hanging knee raise', 3, 12, 60), ex('Plank seconds', 3, 45, 45)] }
  ] : []
  return { routine: list.sort((a, b) => a.start - b.start), workouts }
}
