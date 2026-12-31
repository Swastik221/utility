import { emptyState, type Block, type Meeting } from '@shared/schema'
import type { Core } from '@shared/actions'

export const at = (h: number, m = 0, day = 5) => new Date(2026, 0, day, h, m).getTime() // Jan 5 2026 is a Monday
let n = 0
export const uid = () => `id-${++n}`
export const core = (now = at(9)): Core => ({ ...emptyState(now), journal: [], clips: [], meetings: [] })
export const block = (o: Partial<Block> & { id: string; start: number }): Block => ({ title: o.id, kind: 'work', length: 60, flexible: true, ...o })
export const meeting = (o: Partial<Meeting> & { start: number; end: number }): Meeting => ({ id: 'm1', title: 'Standup', allDay: false, link: null, ...o })
