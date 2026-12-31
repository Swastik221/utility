import { useEffect, useState, type ReactNode } from 'react'
import type { Page } from '@shared/ipc'
import { quoteOfDay } from '@shared/quotes'
import { activeTask, currentItem, focusLeft, forecast, inOrder, leftovers, overrun, spent, tasksFor, timeline, workoutFor } from '@shared/schedule'
import { SECTIONS, type Section, type Task } from '@shared/schema'
import { clock, dayKey, duration, longDate, minutesOf } from '@shared/time'
import { pick } from '@shared/voice'
import { setsDone, setsPlanned } from '@shared/workout'
import { act, bridge, command, eager, toast, uid, useDraft, useNow, useState$ } from '../ui/bridge'
import { figureOf } from '../art/figure'
import { burst } from '../ui/burst'
import { Cover } from '../ui/Cover'
import { DayStrip } from '../ui/DayStrip'
import { FigureCover } from '../ui/Figure'
import { Adjust, FocusButton } from '../ui/Timer'
import { Btn, Icon, Modal, Toggle } from '../ui/kit'
import { TaskSheet } from './Tasks'
import { media } from '../ui/media'

export const mmss = (ms: number) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
const hash = (k: string) => [...k].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 100_003, 7)

export const AskBar = () => {
  const [t, set] = useState(''), [r, setR] = useState('')
  // On a phone the answer covers the page below, so it steps aside once it has been read
  useEffect(() => { if (!r || eager) return; const id = setTimeout(() => setR(''), 5000 + r.length * 45); return () => clearTimeout(id) }, [r])
  return <form className="askbar" onSubmit={e => { e.preventDefault(); const q = t.trim(); if (!q) return; set(''); void bridge.say(q).then(x => setR(x.text)) }}>
    <Icon n="plus" /><input aria-label="Add or ask" maxLength={500} placeholder={eager || innerWidth > 700 ? 'Add "gym at 6 for an hour", or ask "what is left?"' : 'Try "gym at 6 for an hour"'} value={t} onChange={e => { set(e.target.value); if (r) setR('') }} />{t && <Btn k="hot sm" type="submit">Go</Btn>}
    {r && <p role="status" className="reply float">{r}</p>}
  </form>
}

const Hero = ({ now, open }: { now: number; open: (t: Task) => void }) => {
  const s = useState$(), v = s.settings.theme, h = s.settings.hour12
  const t = activeTask(s), f = s.focus
  const next = inOrder(tasksFor(s, dayKey(now)).filter(x => !x.doneAt))[0]
  if (f?.kind === 'break') return <section className="hero"><div className="grow"><p className="soft">Break</p><p className="huge num">{mmss(focusLeft(f, now))}</p></div><Btn k="lg" onClick={() => void act({ type: 'focus.stop' })}>I'm back</Btn></section>
  if (t) {
    const over = overrun(t, now), due = clock(minutesOf(t.startedAt! + t.minutes * 60_000), h)
    return <section className="hero" aria-label="Current task"><div className="grow col">
      <p className="soft small">{f ? (f.kind === 'tiny' ? 'Just two minutes' : 'Focus') : 'Now'}</p>
      <button type="button" className="herot" onClick={() => open(t)}>{t.title}</button>
      <div className="bar"><i style={{ width: `${Math.min(100, (spent(t, now) / t.minutes) * 100)}%` }} /></div>
      <p className="soft num">{over > 0 ? `${duration(over)} over. It was due at ${due}` : `${duration(Math.ceil(t.minutes - spent(t, now)))} left. Finish by ${due}`}</p>
      <div className="row wrap"><Btn k="hot" icon="check" onClick={e => { burst(e.clientX, e.clientY, true); void act({ type: 'task.done', id: t.id, done: true }, pick(v, 'Done. Next.', 'Nice work.')) }}>Done</Btn><Btn onClick={() => void act({ type: 'task.extend', id: t.id, minutes: 15 })}>+15 min</Btn>{f ? <Btn icon={f.pausedAt ? 'play' : 'pause'} onClick={() => void act({ type: f.pausedAt ? 'focus.resume' : 'focus.pause' })}>{f.pausedAt ? 'Resume' : 'Pause'}</Btn> : <FocusButton taskId={t.id} />}<Btn k="bare" onClick={() => void act({ type: 'task.stop' })}>Stop for now</Btn></div>
    </div>{f && <div className="clockside"><p className="huge num">{mmss(focusLeft(f, now))}</p><Adjust /></div>}</section>
  }
  if (f) return <section className="hero"><div className="grow"><p className="soft">Focus</p><p className="huge num">{mmss(focusLeft(f, now))}</p></div><Adjust /><Btn icon={f.pausedAt ? 'play' : 'pause'} onClick={() => void act({ type: f.pausedAt ? 'focus.resume' : 'focus.pause' })}>{f.pausedAt ? 'Resume' : 'Pause'}</Btn><Btn onClick={() => void act({ type: 'focus.stop' })}>End</Btn></section>
  if (!next) return <section className="hero"><div className="grow col"><p className="herot">{tasksFor(s, dayKey(now)).length ? pick(v, 'You finished it.', 'All done for today.') : pick(v, 'The day is blank. Decide what it is for.', 'What matters most today?')}</p><p className="soft">{tasksFor(s, dayKey(now)).length ? pick(v, 'Now rest like you mean it.', 'Lovely work. The rest of the day is yours.') : 'Type one thing in the bar above. Small is good.'}</p></div></section>
  return <section className="hero" aria-label="Start here"><div className="grow col">
    <p className="soft small">{pick(v, 'It will not start itself', 'A good place to start')}</p>
    <button type="button" className="herot" onClick={() => open(next)}>{next.title}</button>
    <p className="soft">{next.firstStep ? `First step: ${next.firstStep}` : `${duration(next.minutes)}. You only have to begin.`}</p>
    <div className="row wrap"><Btn k="hot" icon="play" onClick={() => void act({ type: 'focus.start', kind: 'tiny', minutes: 2, taskId: next.id })}>Just 2 minutes</Btn><FocusButton taskId={next.id} /><Btn k="bare" onClick={() => void act({ type: 'task.start', id: next.id })}>Start without a timer</Btn></div>
  </div></section>
}

export const Today = ({ go }: { go: (p: Page) => void }) => {
  const s = useState$(), set = s.settings, now = useNow(), v = set.theme, h = set.hour12
  const today = dayKey(now), minute = minutesOf(now), phone = s.platform === 'android'
  const [open, setOpen] = useState<string | null>(null), [arrange, setArrange] = useState(false)
  const tasks = tasksFor(s, today), todo = inOrder(tasks.filter(t => !t.doneAt)), done = tasks.filter(t => t.doneAt)
  const plan = forecast(s, now), items = timeline(s, today), cur = currentItem(items, minute), old = leftovers(s, today)
  const quote = quoteOfDay(today, s.quotes), w = workoutFor(s, today), ses = s.sessions.find(x => x.day === today)
  const seed = set.coverPinned ? set.coverSeed : (set.coverSeed + hash(today)) % 1_000_000
  const hour = new Date(now).getHours()
  const hello = `${hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}${set.name ? `, ${set.name}` : ''}`
  const entry = s.journal.find(e => e.day === today)
  const [line, setLine] = useDraft(entry?.text ?? '', t => { if (entry || t.trim()) void act({ type: 'journal.save', entry: { id: entry?.id ?? uid(), day: today, text: t, mood: entry?.mood ?? null, tags: entry?.tags ?? [], favorite: entry?.favorite ?? false, updatedAt: 0 } }) }, 700)
  const ahead = items.filter(i => i.end > minute)

  const part: Record<Section, ReactNode> = {
    overview: <section className="card" key="overview"><div className="row between"><h2>Timetable</h2><Btn k="bare sm" onClick={() => go('planner')}>Open planner</Btn></div>
      {ahead.length ? <ol className="lines">{ahead.slice(0, 8).map(i => <li key={i.id} data-now={i === cur || undefined}><span className="num when">{clock(i.start, h)}</span><i className={`dot k-${i.kind}`} /><span className="cut grow">{i.title}</span>{i.link && <Btn k="sm" onClick={() => void command({ type: 'meeting.join', id: i.id })}>Join</Btn>}{i === cur && <span className="tag">Now</span>}</li>)}</ol> : <p className="empty">{items.length ? 'Nothing more on the timetable today.' : 'No timetable for today yet. Open the planner to add blocks.'}</p>}</section>,
    tasks: <section className="card" key="tasks"><div className="row between"><h2>Tasks</h2><span className="soft small num">{todo.length ? `${duration(plan.workLeft)} left, done around ${clock(plan.finish, h)}` : ''}</span></div>
      {old.length > 0 && <div className="notice"><span className="grow">{old.length === 1 ? 'One task is' : `${old.length} tasks are`} left from before.</span><Btn k="sm" onClick={() => void act({ type: 'day.carry', ids: null }, 'Moved to today.')}>Bring to today</Btn><Btn k="bare sm" onClick={() => go('tasks')}>Choose</Btn></div>}
      {plan.overflow.length > 0 && <div className="notice"><span className="grow">This will not all fit before bed.</span><Btn k="sm" onClick={() => { const ids = plan.overflow; void Promise.all(ids.map(id => bridge.act({ type: 'task.patch', id, patch: { day: dayKey(now + 86_400_000) } }))).then(() => toast(`${ids.length === 1 ? 'One task' : `${ids.length} tasks`} moved to tomorrow.`)) }}>Move the extra to tomorrow</Btn></div>}
      <ul className="tasks">{[...todo, ...done].map(t => <li key={t.id} data-done={!!t.doneAt || undefined}><input type="checkbox" className="ck" aria-label={`Done: ${t.title}`} checked={!!t.doneAt} onChange={e => { if (e.target.checked) { const b = e.target.getBoundingClientRect(); burst(b.x + b.width / 2, b.y + b.height / 2, todo.length === 1) } void act({ type: 'task.done', id: t.id, done: e.target.checked }, e.target.checked ? 'Done.' : undefined) }} /><button type="button" className="tt cut" onClick={() => setOpen(t.id)}>{t.title}</button>{t.top && <span className="top3" title="Top three"><Icon n="star" size={13} /></span>}<span className="soft small num">{t.doneAt ? '' : t.startedAt ? 'Running' : t.start !== null ? clock(t.start, h) : duration(t.minutes)}</span></li>)}</ul>
      {!tasks.length && <p className="empty">{pick(v, 'Nothing here. Name the one thing that would make today count.', 'Nothing here yet. Add one small thing to begin.')}</p>}
      {todo.some(t => t.start !== null && t.start < minute && !t.startedAt) && <Btn k="sm" icon="refresh" onClick={() => void act({ type: 'day.replan' }, pick(v, 'New plan, from now.', 'Fresh start from now.'))}>Replan from now</Btn>}</section>,
    fitness: <section className="card" key="fitness"><div className="row between"><h2>Workout</h2>{ses?.finishedAt && <span className="tag">Done</span>}</div>
      {w || ses ? <><p>{ses?.name ?? w!.name}</p><p className="soft small">{ses ? `${setsDone(ses)} of ${setsPlanned(ses)} sets logged` : `${w!.exercises.length} exercises`}</p><Btn k="sm" onClick={() => go('workout')}>{ses ? (ses.finishedAt ? 'See it' : 'Continue') : 'Open'}</Btn></> : <p className="empty">{pick(v, 'Rest day. Recovery is part of the plan.', 'Rest day. Those count too.')}</p>}</section>,
    personal: <section className="card" key="personal"><div className="row between"><h2>Journal</h2><Btn k="bare sm" onClick={() => go('journal')}>Open</Btn></div>{s.journalLocked ? <p className="empty">Locked. Open the journal to unlock it.</p> : <textarea aria-label="Today's journal" rows={4} placeholder={minute < 960 ? pick(v, 'What must happen today?', 'What would make today good?') : pick(v, 'What did today teach you?', 'What went well today?')} value={line} onChange={e => setLine(e.target.value)} />}</section>,
    utilities: <section className="card" key="utilities"><h2>Quick actions</h2><div className="quicks">{([['camera', phone ? 'Picture' : 'Screenshot', () => command({ type: 'capture', mode: 'area' })], ['timer', 'Focus', () => act({ type: 'focus.start', kind: 'focus', minutes: set.focusMinutes, taskId: activeTask(s)?.id ?? null })], ['cup', 'Break', () => act({ type: 'focus.start', kind: 'break', minutes: set.breakMinutes, taskId: null })], ['drop', 'Water', () => act({ type: 'care.water' }, pick(v, 'Good. Back to it.', 'Cheers!'))], [phone ? 'bolt' : 'clip', phone ? 'Workout' : 'Clipboard', async () => go(phone ? 'workout' : 'utilities')], ['note', 'Notes', async () => go('utilities')]] as const).map(([i, l, f]) => <button key={l} type="button" onClick={() => void f()}><Icon n={i} size={19} />{l}</button>)}</div></section>
  }
  const order = [...set.order, ...SECTIONS.filter(x => !set.order.includes(x))]
  const shown = order.filter(x => !set.hidden.includes(x))
  const names: Record<Section, string> = { overview: 'Timetable', tasks: 'Tasks', fitness: 'Workout', personal: 'Journal', utilities: 'Quick actions' }
  const shift = (x: Section, d: number) => { const l = [...order], i = l.indexOf(x), j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j]!, l[i]!]; void act({ type: 'settings.patch', patch: { order: l } }) }
  return <div className="today">
    {v === 'larpers' && set.cover !== 'off' ? <header className="cover"><Cover seed={seed} height={300} photo={set.cover === 'custom' && set.coverFile ? media('images', set.coverFile) : null} />
      <div className="over"><span className="chip">{longDate(today)}</span>{set.quotes ? <figure><blockquote><span>{quote.text}</span></blockquote><figcaption><span className="chip small">{quote.by}, {quote.source}</span></figcaption></figure> : <h1><span className="chip">{hello}</span></h1>}</div>
      <div className="covert row"><Btn k="sm" icon="refresh" aria-label="New cover" title="New cover" onClick={() => void act({ type: 'settings.patch', patch: { coverSeed: Math.floor(Math.random() * 1_000_000), cover: 'generated' } })} /><Btn k="sm" icon="pin" aria-label="Keep this cover" title={set.coverPinned ? 'Change it daily again' : 'Keep this cover'} aria-pressed={set.coverPinned} onClick={() => void act({ type: 'settings.patch', patch: set.coverPinned ? { coverPinned: false } : { coverPinned: true, coverSeed: seed } })} /></div></header>
      : v === 'nerds' && set.cover !== 'off' ? <header className="cover fig"><FigureCover seed={seed} height={286} />
        <div className="over"><p className="dateline">{longDate(today)}</p><div><h1>{hello}</h1>{set.quotes && <figure><blockquote>{quote.text}</blockquote><figcaption>{quote.by}, {quote.source}</figcaption></figure>}</div></div>
        <p className="plate num">{figureOf(seed).name}<span>{figureOf(seed).formula}</span></p>
        <div className="covert row"><Btn k="sm" icon="refresh" aria-label="Another figure" title="Another figure" onClick={() => void act({ type: 'settings.patch', patch: { coverSeed: Math.floor(Math.random() * 1_000_000), cover: 'generated' } })} /><Btn k="sm" icon="pin" aria-label="Keep this figure" title={set.coverPinned ? 'Change it daily again' : 'Keep this figure'} aria-pressed={set.coverPinned} onClick={() => void act({ type: 'settings.patch', patch: set.coverPinned ? { coverPinned: false } : { coverPinned: true, coverSeed: seed } })} /></div></header>
      : <header className="hello"><p className="soft">{longDate(today)}</p><h1>{hello}</h1>{set.quotes && <figure><blockquote>{quote.text}</blockquote><figcaption className="soft small">{quote.by}, {quote.source}</figcaption></figure>}</header>}
    <div className="wrapin"><AskBar /><Hero now={now} open={t => setOpen(t.id)} /><DayStrip items={items} minute={minute} hour12={h} open={() => go('planner')} /><div className="twocol"><div>{shown.filter((_, i) => i % 2 === 0).map(x => part[x])}</div><div>{shown.filter((_, i) => i % 2 === 1).map(x => part[x])}</div></div><div className="row"><Btn icon="moon" onClick={() => go('close')}>Close the day</Btn><Btn k="bare" icon="edit" onClick={() => setArrange(true)}>Arrange this page</Btn></div></div>
    {open && <TaskSheet id={open} close={() => setOpen(null)} />}
    {arrange && <Modal title="Arrange this page" close={() => setArrange(false)}>{order.map((x, i) => <div key={x} className="row"><div className="grow"><Toggle label={names[x]} on={!set.hidden.includes(x)} set={on => void act({ type: 'settings.patch', patch: { hidden: on ? set.hidden.filter(y => y !== x) : [...set.hidden, x] } })} /></div><Btn k="sm" aria-label={`Move ${names[x]} up`} disabled={i === 0} onClick={() => shift(x, -1)} icon="up" /><Btn k="sm" aria-label={`Move ${names[x]} down`} disabled={i === order.length - 1} onClick={() => shift(x, 1)}><span style={{ rotate: '180deg', display: 'flex' }}><Icon n="up" size={15} /></span></Btn></div>)}</Modal>}
  </div>
}
