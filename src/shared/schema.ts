import { z } from 'zod'

/** Every value that crosses a process boundary or comes off disk is parsed by one of these. */
const id = z.string().min(1).max(64)
const key = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const minute = z.number().int().min(0).max(1439)
const text = (max: number) => z.string().max(max)
const stamp = z.number().int().nonnegative()

export const BLOCK_KINDS = ['work', 'study', 'meal', 'workout', 'break', 'personal', 'journal', 'sleep'] as const
export const MASCOTS = ['inky', 'cat', 'bunny', 'hamster', 'emperor', 'ronin', 'countess', 'inventor', 'orator', 'runner', 'custom'] as const
export const MUSCLES = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Abs', 'Cardio', 'Full body', 'Custom'] as const
export const MOODS = ['low', 'flat', 'okay', 'good', 'great'] as const
export const SECTIONS = ['overview', 'tasks', 'fitness', 'personal', 'utilities'] as const

export const Block = z.object({
  id, title: text(120).min(1), kind: z.enum(BLOCK_KINDS), start: minute,
  length: z.number().int().min(5).max(1440), flexible: z.boolean()
})
export const RoutineBlock = Block.extend({ days: z.array(z.number().int().min(0).max(6)).max(7) })

export const Task = z.object({
  id, title: text(200).min(1), minutes: z.number().int().min(1).max(1440),
  priority: z.enum(['low', 'normal', 'high']),
  day: key.nullable(), due: key.nullable(), start: minute.nullable(),
  startedAt: stamp.nullable(), doneAt: stamp.nullable(),
  notes: text(20_000), firstStep: text(200),
  checklist: z.array(z.object({ id, text: text(200), done: z.boolean() })).max(100),
  repeat: z.enum(['none', 'daily', 'weekdays', 'weekly']),
  top: z.boolean(), createdAt: stamp
})

export const Exercise = z.object({
  id, name: text(80).min(1), sets: z.number().int().min(1).max(20), reps: z.number().int().min(1).max(999),
  weight: z.number().min(0).max(2000), rest: z.number().int().min(0).max(1800), notes: text(400)
})
export const Workout = z.object({
  id, name: text(80).min(1), muscles: z.array(z.enum(MUSCLES)).max(9),
  exercises: z.array(Exercise).max(40), days: z.array(z.number().int().min(0).max(6)).max(7)
})
export const SetLog = z.object({ reps: z.number().int().min(0).max(999), weight: z.number().min(0).max(2000), done: z.boolean() })
export const Session = z.object({
  id, workoutId: id.nullable(), name: text(80), day: key, startedAt: stamp, finishedAt: stamp.nullable(),
  entries: z.array(z.object({ exercise: text(80), sets: z.array(SetLog).max(20) })).max(40)
})

export const JournalEntry = z.object({
  id, day: key, text: text(100_000), mood: z.enum(MOODS).nullable(),
  tags: z.array(text(40).min(1)).max(20), favorite: z.boolean(), updatedAt: stamp
})
export const Note = z.object({ id, text: text(20_000), pinned: z.boolean(), taskId: id.nullable(), createdAt: stamp, updatedAt: stamp })
export const Shot = z.object({
  id, file: z.string().regex(/^[a-z0-9-]{1,64}\.png$/), name: text(120), tags: z.array(text(40).min(1)).max(20),
  note: text(2000), taskId: id.nullable(), createdAt: stamp, width: z.number().int().min(1), height: z.number().int().min(1), pinned: z.boolean()
})
export const Clip = z.object({ id, text: text(50_000), pinned: z.boolean(), at: stamp })
export const Quote = z.object({ id, text: text(500).min(1), by: text(80), field: text(40), source: text(200) })
export const Meeting = z.object({
  id: text(400), title: text(300), start: stamp, end: stamp, allDay: z.boolean(), link: z.string().max(2000).nullable()
})

export const Focus = z.object({
  kind: z.enum(['focus', 'tiny', 'break']), startedAt: stamp, minutes: z.number().min(0.05).max(480),
  pausedAt: stamp.nullable(), pausedFor: z.number().min(0), taskId: id.nullable()
})
export const FocusLog = z.object({ day: key, minutes: z.number().min(0), taskId: id.nullable(), at: stamp })

const shortcut = z.string().max(60)
export const Settings = z.object({
  name: text(60), theme: z.enum(['larpers', 'nerds']), onboarded: z.boolean(),
  mascot: z.enum(MASCOTS), mascotOut: z.boolean(), wander: z.boolean(), mascotSize: z.enum(['small', 'medium', 'large']),
  customFace: z.string().regex(/^[a-z0-9-]{1,64}\.png$/).nullable(), customFaceName: text(40),
  quiet: z.boolean(), hideFromCapture: z.boolean(), strictness: z.enum(['gentle', 'normal', 'strict']),
  remind: z.object({ water: z.boolean(), breaks: z.boolean(), checkins: z.boolean(), blocks: z.boolean(), meetings: z.boolean(), evening: z.boolean(), bedtime: z.boolean() }),
  waterEvery: z.number().int().min(20).max(240), breakEvery: z.number().int().min(25).max(240),
  cover: z.enum(['generated', 'custom', 'off']), coverSeed: z.number().int().min(0).max(1_000_000), coverPinned: z.boolean(),
  coverFile: z.string().regex(/^[a-z0-9-]{1,64}\.png$/).nullable(),
  quotes: z.boolean(), motion: z.enum(['system', 'reduced']), units: z.enum(['kg', 'lb']), hour12: z.boolean(),
  clipboard: z.object({ enabled: z.boolean(), keepDays: z.number().int().min(1).max(90) }),
  focusMinutes: z.number().int().min(1).max(240), breakMinutes: z.number().int().min(1).max(120),
  launchAtLogin: z.boolean(), hidden: z.array(z.enum(SECTIONS)).max(SECTIONS.length), order: z.array(z.enum(SECTIONS)).max(SECTIONS.length),
  shortcuts: z.object({ quick: shortcut, screenshot: shortcut, note: shortcut, focus: shortcut, mascot: shortcut })
})

export const Care = z.object({
  lastBreak: stamp, lastWater: stamp, lastNudge: stamp,
  snoozed: z.record(z.string(), z.object({ until: stamp, times: z.number().int().min(0) })),
  seen: z.array(text(500)).max(400)
})

export const Persisted = z.object({
  version: z.literal(1), settings: Settings,
  routine: z.array(RoutineBlock).max(1000), days: z.record(key, z.array(Block).max(1000)),
  tasks: z.array(Task).max(50_000), workouts: z.array(Workout).max(500), sessions: z.array(Session).max(50_000),
  notes: z.array(Note).max(50_000), shots: z.array(Shot).max(50_000), quotes: z.array(Quote).max(1000),
  focus: Focus.nullable(), focusLog: z.array(FocusLog).max(20_000), care: Care
})
/** Kept in separately encrypted files, never in the main one. */
export const Secrets = z.object({ version: z.literal(1), journal: z.array(JournalEntry).max(50_000), clips: z.array(Clip).max(500), calendarUrl: z.string().max(2000),
  passcode: z.object({ salt: z.string().max(100), hash: z.string().max(200) }).nullable()
})

export type Block = z.infer<typeof Block>
export type RoutineBlock = z.infer<typeof RoutineBlock>
export type Task = z.infer<typeof Task>
export type Exercise = z.infer<typeof Exercise>
export type Workout = z.infer<typeof Workout>
export type Session = z.infer<typeof Session>
export type JournalEntry = z.infer<typeof JournalEntry>
export type Note = z.infer<typeof Note>
export type Shot = z.infer<typeof Shot>
export type Clip = z.infer<typeof Clip>
export type Quote = z.infer<typeof Quote>
export type Meeting = z.infer<typeof Meeting>
export type Focus = z.infer<typeof Focus>
export type Settings = z.infer<typeof Settings>
export type Care = z.infer<typeof Care>
export type Persisted = z.infer<typeof Persisted>
export type Secrets = z.infer<typeof Secrets>
export type MascotId = (typeof MASCOTS)[number]
export type BlockKind = (typeof BLOCK_KINDS)[number]
export type Mood = (typeof MOODS)[number]
export type Section = (typeof SECTIONS)[number]

export interface CalendarStatus { connected: boolean; host: string; checkedAt: number | null; error: string | null }
/** What windows see. The calendar address and encrypted files never leave the main process as such. */
export interface AppState extends Persisted {
  journal: JournalEntry[]
  clips: Clip[]
  meetings: Meeting[]
  calendar: CalendarStatus
  journalLocked: boolean
  hasPasscode: boolean
  canTouchId: boolean
  platform: 'mac' | 'windows' | 'android' | 'other'
  appVersion: string
  shortcutErrors: string[]
  notice: string | null
}

export const defaultSettings = (): Settings => ({
  name: '', theme: 'larpers', onboarded: false, mascot: 'ronin', mascotOut: false, wander: true, mascotSize: 'medium',
  customFace: null, customFaceName: 'My hero', quiet: false, hideFromCapture: true, strictness: 'normal',
  remind: { water: true, breaks: true, checkins: true, blocks: true, meetings: true, evening: true, bedtime: true },
  waterEvery: 60, breakEvery: 90, cover: 'generated', coverSeed: 3, coverPinned: false, coverFile: null,
  quotes: true, motion: 'system', units: 'kg', hour12: true, clipboard: { enabled: false, keepDays: 7 },
  focusMinutes: 25, breakMinutes: 5, launchAtLogin: false, hidden: [], order: [...SECTIONS],
  shortcuts: { quick: 'CommandOrControl+Shift+Space', screenshot: 'CommandOrControl+Shift+1', note: 'CommandOrControl+Shift+2', focus: 'CommandOrControl+Shift+7', mascot: 'CommandOrControl+Shift+8' }
})

export const emptyState = (now: number): Persisted => ({
  version: 1, settings: defaultSettings(), routine: [], days: {}, tasks: [], workouts: [], sessions: [], notes: [], shots: [],
  quotes: [], focus: null, focusLog: [], care: { lastBreak: now, lastWater: now, lastNudge: 0, snoozed: {}, seen: [] }
})
export const emptySecrets = (): Secrets => ({ version: 1, journal: [], clips: [], calendarUrl: '', passcode: null })
