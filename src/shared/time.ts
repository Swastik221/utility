/** Local-calendar helpers. Day keys are always the person's own local date, never UTC. */
export type DayKey = string

const pad = (n: number) => String(n).padStart(2, '0')

export const dayKey = (d: Date | number): DayKey => {
  const x = new Date(d)
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`
}

/** Noon avoids every daylight-saving edge when stepping by days. */
export const fromKey = (key: DayKey): Date => {
  const [y = 1970, m = 1, d = 1] = key.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

export const addDays = (key: DayKey, n: number): DayKey => {
  const d = fromKey(key)
  d.setDate(d.getDate() + n)
  return dayKey(d)
}

export const daysBetween = (a: DayKey, b: DayKey): number =>
  Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 86_400_000)

export const weekday = (key: DayKey): number => fromKey(key).getDay()

export const minutesOf = (d: Date | number): number => {
  const x = new Date(d)
  return x.getHours() * 60 + x.getMinutes()
}

/** A clock minute on a given day as a timestamp. Minutes past midnight roll into the next day. */
export const atMinute = (key: DayKey, minute: number): number => {
  const d = fromKey(key)
  d.setHours(0, 0, 0, 0)
  d.setMinutes(minute)
  return d.getTime()
}

export const clock = (minute: number, hour12 = true): string => {
  const m = ((Math.round(minute) % 1440) + 1440) % 1440
  const h = Math.floor(m / 60)
  if (!hour12) return `${pad(h)}:${pad(m % 60)}`
  return `${((h + 11) % 12) + 1}:${pad(m % 60)} ${h < 12 ? 'am' : 'pm'}`
}

export const duration = (minutes: number): string => {
  const m = Math.max(0, Math.round(minutes))
  const h = Math.floor(m / 60)
  const r = m % 60
  if (!h) return `${r} min`
  return r ? `${h} h ${r} min` : `${h} h`
}

export const longDate = (key: DayKey): string =>
  fromKey(key).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

export const shortDate = (key: DayKey): string =>
  fromKey(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

export const parseClock = (value: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value)
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  return h < 24 && min < 60 ? h * 60 + min : null
}

export const toInputTime = (minute: number): string =>
  `${pad(Math.floor((((minute % 1440) + 1440) % 1440) / 60))}:${pad(((minute % 60) + 60) % 60)}`
