import { describe, expect, it } from 'vitest'
import { cleanUrl, findLink, isPrivate, readCalendar } from '../../src/main/calendar'
import { beside, clampTo, nearestSpot, nextSpot, spots, stepTo } from '@shared/roam'
import { looksSecret } from '@shared/secrets'

const ics = (body: string) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:x\r\n${body}\r\nEND:VCALENDAR\r\n`
const ev = (l: string[]) => ['BEGIN:VEVENT', ...l, 'END:VEVENT'].join('\r\n')
const from = Date.UTC(2026, 0, 5), to = Date.UTC(2026, 0, 19)

describe('calendar', () => {
  it('reads single, repeating, moved, skipped, cancelled and all-day events', () => {
    const list = readCalendar(ics([
      ev(['UID:a', 'DTSTART:20260106T100000Z', 'DTEND:20260106T103000Z', 'SUMMARY:One', 'DESCRIPTION:Join https://meet.google.com/abc-defg-hij now']),
      ev(['UID:b', 'DTSTART:20250106T090000Z', 'DTEND:20250106T091500Z', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE', 'EXDATE:20260107T090000Z', 'SUMMARY:Standup']),
      ev(['UID:b', 'RECURRENCE-ID:20260112T090000Z', 'DTSTART:20260112T140000Z', 'DTEND:20260112T141500Z', 'SUMMARY:Standup moved']),
      ev(['UID:c', 'DTSTART:20260108T100000Z', 'DTEND:20260108T110000Z', 'STATUS:CANCELLED', 'SUMMARY:Gone']),
      ev(['UID:d', 'DTSTART;VALUE=DATE:20260109', 'DTEND;VALUE=DATE:20260110', 'SUMMARY:Holiday']),
      ev(['UID:e', 'DTSTART:20200101T100000Z', 'DTEND:20200101T110000Z', 'SUMMARY:Old'])
    ].join('\r\n')), from, to)
    expect(list.map(m => m.title)).toEqual(['Standup', 'One', 'Holiday', 'Standup moved', 'Standup'])
    expect(list.find(m => m.title === 'One')!.link).toBe('https://meet.google.com/abc-defg-hij')
    expect(list.find(m => m.title === 'Holiday')!.allDay).toBe(true)
    expect(new Set(list.map(m => m.id)).size).toBe(list.length)
  })
  it('keeps an invitation to a single date of a series', () => {
    expect(readCalendar(ics(ev(['UID:q', 'RECURRENCE-ID:20260107T090000Z', 'DTSTART:20260107T090000Z', 'DTEND:20260107T100000Z', 'SUMMARY:Only this one'])), from, to).map(m => m.title)).toEqual(['Only this one'])
  })
  it('reads a very busy calendar quickly', () => {
    const t = performance.now()
    const list = readCalendar(ics(Array.from({ length: 6000 }, (_, i) => ev([`UID:n${i}`, `DTSTART:20${10 + (i % 17)}0106T100000Z`, `DTEND:20${10 + (i % 17)}0106T110000Z`, `SUMMARY:E${i}`])).join('\r\n')), from, to)
    expect(list.length).toBeGreaterThan(300)
    expect(performance.now() - t).toBeLessThan(2500)
  })
  it('respects time zones, including daylight saving', () => {
    const tz = 'BEGIN:VTIMEZONE\r\nTZID:America/New_York\r\nBEGIN:STANDARD\r\nDTSTART:20071104T020000\r\nRRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU\r\nTZOFFSETFROM:-0400\r\nTZOFFSETTO:-0500\r\nEND:STANDARD\r\nBEGIN:DAYLIGHT\r\nDTSTART:20070311T020000\r\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU\r\nTZOFFSETFROM:-0500\r\nTZOFFSETTO:-0400\r\nEND:DAYLIGHT\r\nEND:VTIMEZONE\r\n'
    const [m] = readCalendar(ics(tz + ev(['UID:z', 'DTSTART;TZID=America/New_York:20260106T090000', 'DTEND;TZID=America/New_York:20260106T100000', 'SUMMARY:NY'])), from, to)
    expect(new Date(m!.start).toISOString()).toBe('2026-01-06T14:00:00.000Z')
  })
  it('survives endless and hostile calendars quickly', () => {
    const t = performance.now()
    const bomb = (rule: string) => Array.from({ length: 40 }, (_, i) => ev([`UID:m${i}${rule}`, 'DTSTART:19000101T000000Z', 'DTEND:19000101T000100Z', `RRULE:${rule}`, 'SUMMARY:Bomb'])).join('\r\n')
    const list = readCalendar(ics(`${bomb('FREQ=SECONDLY')}\r\n${bomb('FREQ=DAILY')}`), from, to)
    expect(list.length).toBeLessThanOrEqual(500)
    expect(performance.now() - t).toBeLessThan(4000)
  })
  it('only accepts public https links', () => {
    expect(cleanUrl('webcal://calendar.google.com/x/basic.ics')?.href).toBe('https://calendar.google.com/x/basic.ics')
    for (const u of ['http://a.com', 'https://localhost', 'https://10.0.0.1', 'https://a', 'ftp://a.com', 'https://a.com:8080', 'https://u:p@a.com', '', 'nonsense', 'https://router.lan', 'https://0x7f000001/', 'https://2130706433/']) expect(cleanUrl(u), u).toBeNull()
    for (const a of ['127.0.0.1', '10.1.2.3', '192.168.0.1', '169.254.169.254', '172.20.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '0.0.0.0', '64:ff9b::7f00:1']) expect(isPrivate(a), a).toBe(true)
    for (const a of ['142.250.80.46', '2607:f8b0::1', '64:ff9b::8efa:502e']) expect(isPrivate(a), a).toBe(false)
  })
  it('finds real meeting links and ignores look-alikes', () => {
    expect(findLink('https://us02web.zoom.us/j/123?pwd=a')).toBe('https://us02web.zoom.us/j/123?pwd=a')
    for (const x of ['https://zoom.us.evil.com/j/1', 'http://meet.google.com/abc', 'https://evil.com/?u=meet.google.com/abc', 'javascript:alert(1)']) expect(findLink(x), x).toBeNull()
  })
})

describe('roaming', () => {
  it('always stays on screen, on any monitor layout', () => {
    for (const a of [{ x: 0, y: 25, width: 1440, height: 875 }, { x: -1920, y: -200, width: 1920, height: 1040 }, { x: 0, y: 0, width: 320, height: 240 }]) for (const w of [104, 176]) {
      const h = Math.round(w * 1.125), list = spots(a, w, h)
      for (const s of list) { expect(s.x).toBeGreaterThanOrEqual(a.x); expect(s.x + w).toBeLessThanOrEqual(a.x + a.width); expect(s.y + h).toBeLessThanOrEqual(a.y + a.height) }
      let i = nearestSpot(list, { x: 1e6, y: 1e6 }), p = clampTo(a, { x: -1e6, y: 1e6 }, w, h), v = 0
      for (let k = 0; k < 4000; k++) { const s = stepTo(p, list[i]!, v, 2.1); p = s.p; v = s.speed; if (s.done) i = nextSpot(i, list.length, (k * 7919 % 100) / 100); const q = clampTo(a, p, w, h); expect(Math.abs(q.x - p.x) + Math.abs(q.y - p.y)).toBeLessThan(2) }
      const card = beside(a, { ...p, width: w, height: h }, 300, 220)
      expect(card.x).toBeGreaterThanOrEqual(a.x)
    }
  })
})

describe('clipboard privacy', () => {
  it('skips secrets', () => { for (const s of ['4242 4242 4242 4242', '-----BEGIN RSA PRIVATE KEY-----\nabc', `ghp_${'a1B2'.repeat(9)}`, `sk-ant-${'x9'.repeat(20)}`, 'AKIAIOSFODNN7EXAMPLE', 'xK9#mP2$vL5@qR', `eyJhbGciOiJIUzI1NiJ9.${'a'.repeat(20)}.${'b'.repeat(20)}`]) expect(looksSecret(s), s).toBe(true) })
  it('keeps ordinary text', () => { for (const s of ['Hello there', 'https://example.com/A1?b=2#C', 'src/main/index.ts:42', 'someone@example.com', '1234 5678', 'const a = (b) => b[0];', 'Meeting at 10:30, Room 4', 'INV-2026-00123', '+1 (415) 555-0172']) expect(looksSecret(s), s).toBe(false) })
})
