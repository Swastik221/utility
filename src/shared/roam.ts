export interface Rect { x: number; y: number; width: number; height: number }
export interface Point { x: number; y: number }

/** Resting places run up both sides and along the bottom, and are visited neighbour to neighbour so paths hug the edge. */
export const spots = (area: Rect, w: number, h: number): Point[] => {
  const left = area.x + 4, right = area.x + area.width - w - 4
  const top = area.y + 8, bottom = area.y + area.height - h
  const at = (f: number) => Math.round(top + (bottom - top) * f)
  const along = (f: number) => Math.round(left + (right - left) * f)
  return [
    { x: left, y: at(0.05) }, { x: left, y: at(0.5) }, { x: left, y: bottom }, { x: along(0.22), y: bottom },
    { x: along(0.78), y: bottom }, { x: right, y: bottom }, { x: right, y: at(0.5) }, { x: right, y: at(0.05) }
  ]
}
export const nearestSpot = (list: Point[], p: Point): number =>
  list.reduce((best, s, i) => (Math.hypot(s.x - p.x, s.y - p.y) < Math.hypot(list[best]!.x - p.x, list[best]!.y - p.y) ? i : best), 0)
export const nextSpot = (i: number, count: number, roll: number): number => (i <= 0 ? 1 : i >= count - 1 ? count - 2 : roll < 0.5 ? i - 1 : i + 1)

export const clampTo = (area: Rect, p: Point, w: number, h: number): Point => ({
  x: Math.round(Math.min(Math.max(p.x, area.x), Math.max(area.x, area.x + area.width - w))),
  y: Math.round(Math.min(Math.max(p.y, area.y), Math.max(area.y, area.y + area.height - h)))
})
/** Eases out of a stop and into the next one, at most `max` pixels per step. */
export const stepTo = (from: Point, to: Point, speed: number, max: number): { p: Point; speed: number; done: boolean } => {
  const dx = to.x - from.x, dy = to.y - from.y
  const d = Math.hypot(dx, dy)
  if (d < 1) return { p: to, speed: 0, done: true }
  const v = Math.min(max, speed + max / 24, Math.max(0.6, d * 0.08))
  const k = Math.min(1, v / d)
  return { p: { x: from.x + dx * k, y: from.y + dy * k }, speed: v, done: false }
}
/** Places a card beside the mascot, on whichever side has room, fully on screen. */
export const beside = (area: Rect, m: Rect, w: number, h: number): Point => {
  const onRight = m.x + m.width / 2 > area.x + area.width / 2
  const x = onRight ? m.x - w + 10 : m.x + m.width - 10
  const y = m.y + m.height / 2 > area.y + area.height / 2 ? m.y + m.height - h - 8 : m.y + 8
  return clampTo({ x: area.x + 6, y: area.y + 6, width: area.width - 12, height: area.height - 12 }, { x, y }, w, h)
}
