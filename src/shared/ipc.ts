import { z } from 'zod'
import type { AppState } from './schema'
import type { Nudge } from './nudges'
import type { Anchor } from './wheel'

export type Role = 'main' | 'mascot' | 'panel' | 'quick' | 'capture'
export const PAGES = ['today', 'planner', 'tasks', 'workout', 'journal', 'utilities', 'mascot', 'settings', 'close'] as const
export type Page = (typeof PAGES)[number]

/** Commands that are not state changes. Each is limited to the windows that need it. */
export const Command = z.discriminatedUnion('type', [
  z.object({ type: z.literal('open'), page: z.enum(PAGES) }),
  z.object({ type: z.literal('panel.toggle') }),
  z.object({ type: z.literal('panel.close') }),
  z.object({ type: z.literal('panel.solid'), solid: z.boolean() }),
  z.object({ type: z.literal('quick.close') }),
  z.object({ type: z.literal('quick.size'), height: z.number().min(40).max(700) }),
  z.object({ type: z.literal('mascot.menu') }),
  z.object({ type: z.literal('mascot.solid'), solid: z.boolean() }),
  z.object({ type: z.literal('mascot.grab'), on: z.boolean() }),
  z.object({ type: z.literal('nudge.press'), key: z.string().max(500), index: z.number().int().min(-1).max(5) }),
  z.object({ type: z.literal('capture'), mode: z.enum(['screen', 'area', 'window']) }),
  z.object({ type: z.literal('capture.area'), x: z.number(), y: z.number(), width: z.number().min(1), height: z.number().min(1) }),
  z.object({ type: z.literal('capture.window'), id: z.string().max(200) }),
  z.object({ type: z.literal('capture.cancel') }),
  z.object({ type: z.literal('shot.copy'), id: z.string().max(64) }),
  z.object({ type: z.literal('shot.export'), id: z.string().max(64) }),
  z.object({ type: z.literal('clip.copy'), id: z.string().max(64) }),
  z.object({ type: z.literal('text.copy'), text: z.string().max(50_000) }),
  z.object({ type: z.literal('meeting.join'), id: z.string().max(400) }),
  z.object({ type: z.literal('calendar.connect'), url: z.string().max(2000) }),
  z.object({ type: z.literal('calendar.disconnect') }),
  z.object({ type: z.literal('calendar.refresh') }),
  z.object({ type: z.literal('journal.unlock'), passcode: z.string().max(200).nullable() }),
  z.object({ type: z.literal('journal.lock') }),
  z.object({ type: z.literal('journal.passcode'), current: z.string().max(200), next: z.string().max(200) }),
  z.object({ type: z.literal('image.pick'), use: z.enum(['face', 'cover']) }),
  z.object({ type: z.literal('face.save'), token: z.string().max(64), name: z.string().max(40), x: z.number().min(0).max(1), y: z.number().min(0).max(1), size: z.number().min(0.05).max(1) }),
  z.object({ type: z.literal('data.export') }),
  z.object({ type: z.literal('data.import') }),
  z.object({ type: z.literal('data.erase') }),
  z.object({ type: z.literal('journal.export') }),
  z.object({ type: z.literal('update.check') }),
  z.object({ type: z.literal('screen.permission') }),
  z.object({ type: z.literal('notice.close') }),
  z.object({ type: z.literal('image.drop'), token: z.string().max(64) }),
  z.object({ type: z.literal('flushed') }),
  z.object({ type: z.literal('undo'), id: z.number().int() })
])
export type Command = z.infer<typeof Command>
export interface Result { ok: boolean; message?: string; token?: string; undo?: number; update?: boolean }

export interface CaptureInfo { mode: 'area' | 'window'; image?: string; windows?: Array<{ id: string; name: string; image: string }> }
export interface Look { yaw: number; pitch: number; moving: number; side: 'left' | 'right'; held: boolean; asleep: boolean }

/** What appears around the mascot: a message, its actions, or a peek at the timer. */
export interface Showing { nudge: Nudge | null; open: boolean; peek: boolean; anchor: Anchor | null }

export interface Bridge {
  role: Role
  state(): Promise<AppState>
  act(action: unknown): Promise<Result>
  command(command: Command): Promise<Result>
  say(text: string): Promise<{ text: string }>
  capture(): Promise<CaptureInfo | null>
  /** What a window missed while it was still loading. */
  begin(): Promise<Showing & { page: Page | null }>
  onState(f: (s: AppState) => void): () => void
  onNudge(f: (n: Showing) => void): () => void
  /** Asks a window to save whatever is still being typed. */
  onFlush(f: () => void): () => void
  onLook(f: (l: Look) => void): () => void
  onPage(f: (p: Page) => void): () => void
  onReact(f: (r: 'happy' | 'eat') => void): () => void
}
