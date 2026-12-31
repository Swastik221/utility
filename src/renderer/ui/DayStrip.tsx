import type { Item } from '@shared/schedule'
import { clock, duration } from '@shared/time'

/** The whole day at a glance: what each part is for, where you are in it, and how much is still yours. */
export const DayStrip = ({ items, minute, hour12, open }: { items: Item[]; minute: number; hour12: boolean; open: () => void }) => {
  const blocks = items.filter(i => i.type !== 'task'), tasks = items.filter(i => i.type === 'task')
  if (blocks.length < 2) return null
  const bed = blocks.find(b => b.kind === 'sleep' && b.start > 720)?.start ?? 1440
  const from = Math.min(blocks[0]!.start, 1380), to = Math.max(from + 60, Math.min(1440, bed + 30)), span = to - from
  const at = (m: number) => `${(Math.min(Math.max((m - from) / span, 0), 1) * 100).toFixed(2)}%`
  const left = Math.max(0, bed - Math.max(minute, from)), hours = Array.from({ length: Math.floor(span / 180) + 1 }, (_, i) => Math.ceil(from / 180) * 180 + i * 180).filter(m => m > from + 20 && m < to - 20)
  return <section className="strip-day" aria-label="Your day">
    <div className="row between"><h2>Your day</h2><p className="num soft">{left > 0 ? <><strong>{duration(left)}</strong> of it still yours</> : 'Done for today'}</p></div>
    <button type="button" className="track-day" onClick={open} aria-label={`Open the planner. ${blocks.map(b => `${b.title} at ${clock(b.start, hour12)}`).join(', ')}`}>
      {blocks.filter(b => b.start < to).map(b => <span key={b.id} className={`seg-day k-${b.kind}`} data-past={b.end <= minute || undefined} data-now={(b.start <= minute && b.end > minute) || undefined} title={`${b.title}, ${clock(b.start, hour12)} to ${clock(b.end, hour12)}`} style={{ left: at(b.start), width: `calc(${(((Math.min(b.end, to) - b.start) / span) * 100).toFixed(2)}% - 2px)` }}><em className="cut">{b.title}</em></span>)}
      {tasks.map(t => <i key={t.id} className="pin-day" data-done={t.done || undefined} title={`${t.title}, ${clock(t.start, hour12)}`} style={{ left: at(t.start) }} />)}
      {minute >= from && minute <= to && <b className="needle" style={{ left: at(minute) }} />}
    </button>
    <div className="hours num" aria-hidden>{hours.map(m => <span key={m} style={{ left: at(m) }}>{clock(m, hour12).replace(':00', '')}</span>)}</div>
  </section>
}
