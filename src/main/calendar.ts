import ICAL from 'ical.js'
import type { LookupAddress } from 'node:dns'
import { lookup } from 'node:dns/promises'
import type { IncomingMessage } from 'node:http'
import { request } from 'node:https'
import { BlockList, isIP, type LookupFunction } from 'node:net'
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
for (const [net, bits] of [['::', 127], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) PRIVATE.addSubnet(net, bits, 'ipv6')
/** A public name can still point inside the home or office network, so the address itself is checked too. */
export const isPrivate = (address: string): boolean => {
  // Some networks wrap ordinary addresses in IPv6. The address inside is the one that counts.
  const nat = /^64:ff9b::([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(address)
  if (nat) { const [h, l] = [parseInt(nat[1]!, 16), parseInt(nat[2]!, 16)]; return isPrivate([h >> 8, h & 255, l >> 8, l & 255].join('.')) }
  const a = address.replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, '')
  const kind = isIP(a)
  return kind === 0 || /^::ffff:/i.test(a) || PRIVATE.check(a, kind === 6 ? 'ipv6' : 'ipv4')
}
const publicAddress = async (host: string): Promise<LookupAddress> => {
  const found = await lookup(host, { all: true }).catch(() => { throw new Error('Could not reach that address. Check the link and your connection.') })
  if (!found.length || found.some(a => isPrivate(a.address))) throw new Error('That link points inside a private network, so it was refused.')
  return found[0]!
}
/** Connects to the exact address that was checked, so the name cannot point somewhere else a moment later. */
const get = (url: URL, to: LookupAddress, signal: AbortSignal): Promise<IncomingMessage> => new Promise((done, fail) => {
  const pinned: LookupFunction = (_h, o, cb) => (o.all ? cb(null, [to]) : cb(null, to.address, to.family))
  request(url, { signal, lookup: pinned, headers: { accept: 'text/calendar', 'user-agent': 'Stokewick' } }, done).on('error', fail).end()
})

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

type Reader = (text: string, from: number, to: number) => Meeting[] | Promise<Meeting[]>
export const fetchCalendar = async (raw: string, read: Reader): Promise<Meeting[]> => {
  let url = cleanUrl(raw)
  if (!url) throw new Error('That does not look like a calendar link. It should start with https://')
  const stop = AbortSignal.timeout(20_000)
  for (let hop = 0; hop < 5; hop++) {
    const res = await get(url, await publicAddress(url.hostname), stop), status = res.statusCode ?? 0
    if (status >= 300 && status < 400) {
      res.destroy()
      url = cleanUrl(new URL(res.headers.location ?? '', url).href)
      if (!url) throw new Error('The calendar link leads somewhere unsafe.')
      continue
    }
    if (status !== 200) { res.destroy(); throw new Error(status === 404 ? 'That calendar link no longer works. Copy it again from your calendar.' : `The calendar answered with error ${status}.`) }
    const chunks: Buffer[] = []
    let size = 0
    for await (const c of res as AsyncIterable<Buffer>) { size += c.length; if (size > LIMIT) throw new Error('That calendar is too large.'); chunks.push(c) }
    const text = Buffer.concat(chunks).toString('utf8')
    if (!/BEGIN:VCALENDAR/i.test(text.slice(0, 2000))) throw new Error('That link opened a web page, not a calendar. Use the secret address in iCal format.')
    const now = Date.now()
    return read(text, now - DAY, now + 14 * DAY)
  }
  throw new Error('The calendar link redirects too many times.')
}
