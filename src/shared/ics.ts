import ICAL from 'ical.js'
import type { Meeting } from './schema'

const DAY = 86_400_000

const LINK = /https:\/\/(?:meet\.google\.com\/[a-z0-9-]+|(?:[a-z0-9-]+\.)?zoom\.us\/(?:j|my|w|s)\/[^\s<>"')]+|teams\.(?:microsoft|live)\.com\/[^\s<>"')]+|(?:[a-z0-9-]+\.)?webex\.com\/[^\s<>"')]+|whereby\.com\/[^\s<>"')]+|meet\.jit\.si\/[^\s<>"')]+)/i
export const findLink = (...parts: Array<string | null | undefined>): string | null => {
  for (const p of parts) { const m = p && LINK.exec(p.replace(/&amp;/g, '&')); if (m) return m[0].slice(0, 2000) }
  return null
}

/** Turns a calendar file into meetings between two moments, including repeating ones and moved or cancelled copies. */
export const readCalendar = (text: string, from: number, to: number): Meeting[] => {
  const root = new ICAL.Component(ICAL.parse(text))
  const zones = root.getAllSubcomponents('vtimezone')
  for (const z of zones) { const id = z.getFirstPropertyValue('tzid'); if (typeof id === 'string' && !ICAL.TimezoneService.has(id)) ICAL.TimezoneService.register(z) }
  // Exceptions are matched to their series by hand. The library would rescan the whole file for every event.
  const parts = root.getAllSubcomponents('vevent')
  const uidOf = (c: ICAL.Component) => String(c.getFirstPropertyValue('uid') ?? '')
  const moved = new Map<string, ICAL.Component[]>()
  for (const c of parts) if (c.hasProperty('recurrence-id')) moved.set(uidOf(c), [...(moved.get(uidOf(c)) ?? []), c])
  const out: Meeting[] = []
  const push = (e: ICAL.Event, start: ICAL.Time, end: ICAL.Time) => {
    if (e.component.getFirstPropertyValue('status') === 'CANCELLED') return
    const a = start.toJSDate().getTime(), b = Math.max(a, end.toJSDate().getTime())
    if (b < from || a > to || out.length >= 500) return
    const conf = e.component.getFirstPropertyValue('x-google-conference')
    out.push({ id: `${e.uid ?? 'event'}@${a}`.slice(0, 400), title: (e.summary || 'Meeting').slice(0, 300), start: a, end: b, allDay: start.isDate, link: findLink(typeof conf === 'string' ? conf : null, e.location, e.description) })
  }
  // A calendar file is untrusted, so reading it has a time limit as well as a size limit.
  const stop = performance.now() + 1500
  const main = parts.filter(c => !c.hasProperty('recurrence-id')).map(c => { const mine = moved.get(uidOf(c)) ?? []; moved.delete(uidOf(c)); return new ICAL.Event(c, { exceptions: mine, strictExceptions: false }) })
  // An invitation to one date of someone else's series arrives without the series itself
  for (const list of moved.values()) for (const c of list) main.push(new ICAL.Event(c, { exceptions: [], strictExceptions: false }))
  for (const e of main) {
    if (!e.startDate) continue
    if (performance.now() > stop) break
    try {
      if (!e.isRecurring()) { push(e, e.startDate, e.endDate); continue }
      const rules = e.component.getAllProperties('rrule').map(p => String(p.getFirstValue()))
      if (rules.some(r => /FREQ=(?:SECONDLY|MINUTELY|HOURLY)/i.test(r))) continue
      const it = e.iterator()
      for (let n = 0, next = it.next(); next && n < 20_000; n++, next = it.next()) {
        if (next.toJSDate().getTime() > to + DAY || (n % 64 === 0 && performance.now() > stop)) break
        const o = e.getOccurrenceDetails(next)
        push(o.item, o.startDate, o.endDate)
      }
    } catch { /* one broken event must not hide the rest */ }
  }
  return out.sort((a, b) => a.start - b.start)
}
