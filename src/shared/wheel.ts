import type { Point, Rect } from './roam'

/** The see-through area around the mascot where its words and actions appear. */
export const STAGE = { width: 500, height: 460 }
/** Where the mascot stands inside that area, and which way is inward from the screen edge. */
export interface Anchor { x: number; y: number; size: number; dx: -1 | 0 | 1; dy: -1 | 0 | 1 }

export const stageFor = (area: Rect, m: Rect): { bounds: Rect; anchor: Anchor } => {
  const width = Math.min(STAGE.width, area.width), height = Math.min(STAGE.height, area.height)
  const cx = m.x + m.width / 2, cy = m.y + m.height * 0.54
  const near = m.width * 0.5 + 96
  const x = Math.round(Math.min(Math.max(cx - width / 2, area.x), area.x + area.width - width))
  const y = Math.round(Math.min(Math.max(cy - height / 2, area.y), area.y + area.height - height))
  const dx = ((cx - area.x < near ? 1 : 0) - (area.x + area.width - cx < near ? 1 : 0)) as Anchor['dx']
  const dy = ((cy - area.y < near ? 1 : 0) - (area.y + area.height - cy < near ? 1 : 0)) as Anchor['dy']
  return { bounds: { x, y, width, height }, anchor: { x: Math.round(cx - x), y: Math.round(cy - y), size: m.width, dx, dy: dx || dy ? dy : -1 } }
}

const RAD = Math.PI / 180
export interface Spoke extends Point { show: boolean; far: number }
export const ringRadius = (a: Anchor): number => Math.round(a.size / 2 + (a.dx && a.dy ? 88 : 66))
/**
 * Lays actions around the mascot. The first sits straight inward, the rest alternate to either side,
 * and `spin` turns the whole ring by that many places. What does not fit on screen waits its turn.
 */
export const spokes = (a: Anchor, count: number, spin: number): Spoke[] => {
  const corner = a.dx !== 0 && a.dy !== 0
  const r = ringRadius(a), step = corner ? 24 : 30, half = corner ? 2.2 : 3.2
  const base = Math.atan2(a.dy, a.dx) / RAD
  return Array.from({ length: count }, (_, i) => {
    const home = i % 2 ? (i + 1) / 2 : -i / 2
    let s = home + spin
    s = ((((s + count / 2) % count) + count) % count) - count / 2
    const t = (base + s * step) * RAD
    return { x: a.x + Math.cos(t) * r, y: a.y + Math.sin(t) * r, far: Math.abs(s), show: Math.abs(s) <= half }
  })
}
/** Words go beyond the ring, on the side with the most room. */
export const wordsAt = (a: Anchor, stage: { width: number; height: number }, reach: number): { left: number; width: number; y: number; align: 'left' | 'right' | 'center'; from: 'middle' | 'above' | 'below' } => {
  if (a.dx) {
    const edge = a.x + a.dx * reach
    const width = Math.max(120, Math.min(310, a.dx < 0 ? edge - 8 : stage.width - edge - 8))
    return { left: a.dx < 0 ? edge - width : edge, width, y: a.y + a.dy * 34, align: a.dx < 0 ? 'right' : 'left', from: 'middle' }
  }
  const width = Math.min(320, stage.width - 16)
  return { left: Math.min(Math.max(a.x - width / 2, 8), stage.width - width - 8), width, y: a.y + a.dy * reach, align: 'center', from: a.dy < 0 ? 'above' : 'below' }
}
