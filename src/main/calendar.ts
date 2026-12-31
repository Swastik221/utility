import ICAL from 'ical.js'
import { lookup } from 'node:dns/promises'
import { BlockList, isIP } from 'node:net'
import type { Meeting } from '@shared/schema'

const LIMIT = 8 * 1024 * 1024
const DAY = 86_400_000

/** Accepts only public https calendar addresses. */
export const cleanUrl = (raw: string): URL | null => {
  try {
    const u = new URL(raw.trim().replace(/^webcals?:\/\//i, 'https://'))
    const host = u.hostname.toLowerCase()
    if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return null
    if (isIP(host.replace(/^\[|\]$/g, '')) || !host.includes('.') || /(?:^|\.)(?:localhost|local|internal|lan|home|arpa)$/.test(host)) return null
    return u
  } catch { return null }
}

const PRIVATE = new BlockList()
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4]] as const) PRIVATE.addSubnet(net, bits, 'ipv4')
for (const [net, bits] of [['::', 127], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['64:ff9b::', 96]] as const) PRIVATE.addSubnet(net, bits, 'ipv6')
/** A public name can still point inside the home or office network, so the address itself is checked too. */
export const isPrivate = (address: string): boolean => {
  const a = address.replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, '')
  const kind = isIP(a)
  return kind === 0 || /^::ffff:/i.test(a) || PRIVATE.check(a, kind === 6 ? 'ipv6' : 'ipv4')
}
const assertPublic = async (host: string): Promise<void> => {
  const found = await lookup(host, { all: true }).catch(() => { throw new Error('Could not reach that address. Check the link and your connection.') })
  if (!found.length || found.some(a => isPrivate(a.address))) throw new Error('That link points inside a private network, so it was refused.')
}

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
  const events = root.getAllSubcomponents('vevent').map(v => new ICAL.Event(v))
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
  const main = events.filter(e => !e.isRecurrenceException())
  for (const e of events) if (e.isRecurrenceException()) main.find(m => m.uid === e.uid)?.relateException(e)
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

type Reader = (text: string, from: number, to: number) => Meeting[] | Promise<Meeting[]>
export const fetchCalendar = async (raw: string, read: Reader): Promise<Meeting[]> => {
  let url = cleanUrl(raw)
  if (!url) throw new Error('That does not look like a calendar link. It should start with https://')
  const stop = AbortSignal.timeout(20_000)
  for (let hop = 0; hop < 5; hop++) {
    await assertPublic(url.hostname)
    const res: Response = await fetch(url, { signal: stop, redirect: 'manual' })
    if (res.status >= 300 && res.status < 400) {
      url = cleanUrl(new URL(res.headers.get('location') ?? '', url).href)
      if (!url) throw new Error('The calendar link leads somewhere unsafe.')
      continue
    }
    if (!res.ok || !res.body) throw new Error(res.status === 404 ? 'That calendar link no longer works. Copy it again from your calendar.' : `The calendar answered with error ${res.status}.`)
    const chunks: Buffer[] = []
    let size = 0
    for await (const c of res.body as unknown as AsyncIterable<Uint8Array>) { size += c.length; if (size > LIMIT) throw new Error('That calendar is too large.'); chunks.push(Buffer.from(c)) }
    const text = Buffer.concat(chunks).toString('utf8')
    if (!/BEGIN:VCALENDAR/i.test(text.slice(0, 2000))) throw new Error('That link opened a web page, not a calendar. Use the secret address in iCal format.')
    const now = Date.now()
    return read(text, now - DAY, now + 14 * DAY)
  }
  throw new Error('The calendar link redirects too many times.')
}
