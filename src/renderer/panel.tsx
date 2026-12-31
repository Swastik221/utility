import './ui/base.css'
import './ui/panel.css'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Showing } from '@shared/ipc'
import type { Nudge } from '@shared/nudges'
import { activeTask, focusLeft, forecast, inOrder, nextItem, overrun, remaining, spent, tasksFor, timeline, workoutFor } from '@shared/schedule'
import type { AppState } from '@shared/schema'
import { clock, dayKey, duration, minutesOf } from '@shared/time'
import { character, pick } from '@shared/voice'
import { act, bridge, command, uid, useApp, useNow } from './ui/bridge'
import { Btn, Icon, Toasts } from './ui/kit'

const useAutoSize = (type: 'panel.size' | 'quick.size') => {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(() => { if (ref.current) void bridge.command({ type, height: Math.min(900, Math.max(40, Math.ceil(ref.current.getBoundingClientRect().height) + 20)) }) })
    ro.observe(ref.current)
    return () => ro.disconnect()
  })
  return ref
}

const Bubble = ({ n }: { n: Nudge }) => <div className="float bubble" role="status">
  <p>{n.text}</p>
  <div className="row wrap">{n.buttons.map((b, i) => <Btn key={b.label} k={`sm ${i === 0 ? 'hot' : ''}`} onClick={() => void command({ type: 'nudge.press', key: n.key, index: i })}>{b.label}</Btn>)}</div>
  <button type="button" className="shut" aria-label="Dismiss" onClick={() => void command({ type: 'nudge.press', key: n.key, index: -1 })}><Icon n="x" size={13} /></button>
</div>

const mmss = (ms: number) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

const Now = ({ s, now }: { s: AppState; now: number }) => {
  const v = s.settings.theme, h = s.settings.hour12, today = dayKey(now)
  const t = activeTask(s), f = s.focus
  const open = inOrder(tasksFor(s, today).filter(x => !x.doneAt))
  const next = open.find(x => x !== t) ?? null
  if (f?.kind === 'break') return <section><h2>Break</h2><p className="big num">{mmss(focusLeft(f, now))}</p><p className="soft small">{pick(v, 'Up. Away from the screen.', 'Stretch, sip, look out of a window.')}</p><div className="row"><Btn k="sm" onClick={() => void act({ type: 'focus.stop' })}>I'm back</Btn></div></section>
  if (!t) return <section>
    <h2>{open.length ? pick(v, 'Nothing is running', 'Ready to start?') : pick(v, 'All done', 'All done for today')}</h2>
    {next ? <><p>{next.title}<span className="soft"> · {duration(next.minutes)}</span></p>{next.firstStep && <p className="soft small">First step: {next.firstStep}</p>}<div className="row wrap"><Btn k="hot sm" icon="play" onClick={() => void act({ type: 'focus.start', kind: 'tiny', minutes: 2, taskId: next.id })}>Just 2 minutes</Btn><Btn k="sm" onClick={() => void act({ type: 'task.start', id: next.id })}>Start it</Btn></div></> : <p className="soft small">{pick(v, 'Rest like you mean it, or type something below.', 'Type below to add something, or enjoy the quiet.')}</p>}
  </section>
  const over = overrun(t, now)
  return <section>
    <div className="row between"><h2 className="cut">{t.title}</h2>{f && <span className="num clockface">{mmss(focusLeft(f, now))}</span>}</div>
    <div className="bar"><i style={{ width: `${Math.min(100, (spent(t, now) / t.minutes) * 100)}%` }} /></div>
    <p className="soft small num">{over > 0 ? `${duration(over)} over. Was due at ${clock(minutesOf(t.startedAt! + t.minutes * 60_000), h)}` : `${duration(Math.ceil(remaining(t, now)))} left, finish by ${clock(minutesOf(t.startedAt! + t.minutes * 60_000), h)}`}</p>
    <div className="row wrap"><Btn k="hot sm" icon="check" onClick={() => void act({ type: 'task.done', id: t.id, done: true }, 'Done.')}>Done</Btn><Btn k="sm" onClick={() => void act({ type: 'task.extend', id: t.id, minutes: 15 })}>+15 min</Btn>{f ? <Btn k="sm" icon={f.pausedAt ? 'play' : 'pause'} aria-label={f.pausedAt ? 'Resume timer' : 'Pause timer'} onClick={() => void act({ type: f.pausedAt ? 'focus.resume' : 'focus.pause' })} /> : <Btn k="sm" icon="timer" onClick={() => void act({ type: 'focus.start', kind: 'focus', minutes: s.settings.focusMinutes, taskId: t.id })}>Focus</Btn>}<Btn k="sm bare" onClick={() => void act({ type: 'task.stop' })}>Stop</Btn></div>
  </section>
}

const Panel = ({ s }: { s: AppState }) => {
  const now = useNow()
  const [tab, setTab] = useState<'today' | 'tools'>('today')
  const [text, setText] = useState('')
  const [said, setSaid] = useState('')
  const [note, setNote] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const today = dayKey(now), v = s.settings.theme, t = activeTask(s)
  const c = character(s.settings.mascot)
  const open = tasksFor(s, today).filter(x => !x.doneAt), plan = forecast(s, now)
  const next = nextItem(timeline(s, today).filter(i => i.type !== 'task'), minutesOf(now))
  const w = workoutFor(s, today)
  useEffect(() => { input.current?.focus() }, [tab, note])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') void command({ type: 'panel.close' }) }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [])
  const send = async () => {
    const q = text.trim()
    if (!q) return
    setText('')
    if (note) {
      if (t) await act({ type: 'task.patch', id: t.id, patch: { notes: `${t.notes}${t.notes ? '\n' : ''}${q}` } })
      else await act({ type: 'note.save', note: { id: uid(), text: q, pinned: false, taskId: null, createdAt: Date.now(), updatedAt: Date.now() } })
      setNote(false); setSaid(t ? `Saved to "${t.title}".` : 'Noted.')
      return
    }
    setSaid((await bridge.say(q)).text)
  }
  return <div className="float panel">
    <div className="row between top"><strong>{s.settings.mascot === 'custom' ? s.settings.customFaceName : c.name}</strong><div className="row" style={{ gap: 2 }}><Btn k="bare sm" icon="moon" aria-label="Quiet mode" title={s.settings.quiet ? 'Quiet mode is on' : 'Quiet mode'} aria-pressed={s.settings.quiet} onClick={() => { void act({ type: 'settings.patch', patch: { quiet: !s.settings.quiet } }); setSaid(s.settings.quiet ? 'I will speak up again.' : 'Quiet. Tap the moon when you want me back.') }} /><Btn k="bare sm" icon="out" aria-label="Open the planner" title="Open the planner" onClick={() => void command({ type: 'open', page: 'today' })} /><Btn k="bare sm" icon="x" aria-label="Close" onClick={() => void command({ type: 'panel.close' })} /></div></div>
    <div className="tabs" role="tablist"><button role="tab" aria-selected={tab === 'today'} onClick={() => setTab('today')}>Today</button><button role="tab" aria-selected={tab === 'tools'} onClick={() => setTab('tools')}>Tools</button></div>
    {tab === 'today' ? <>
      <Now s={s} now={now} />
      <ul className="facts small">
        <li><span>Left today</span><span className="num">{open.length ? `${open.length}, about ${duration(plan.workLeft)}` : 'Nothing'}</span></li>
        {open.length > 0 && <li><span>Done around</span><span className="num">{clock(plan.finish, s.settings.hour12)}</span></li>}
        {next && <li><span className="cut">{next.title}</span><span className="num">{clock(next.start, s.settings.hour12)}</span></li>}
        {w && <li><button type="button" className="link" onClick={() => void command({ type: 'open', page: 'workout' })}>{w.name}</button><span>{s.sessions.some(x => x.day === today && x.finishedAt) ? 'Done' : 'Workout'}</span></li>}
      </ul>
    </> : <div className="tools">
      {([['camera', 'Area', () => command({ type: 'capture', mode: 'area' })], ['screen', 'Screen', () => command({ type: 'capture', mode: 'screen' })], ['win', 'Window', () => command({ type: 'capture', mode: 'window' })], ['note', 'Note', async () => setNote(true)], ['timer', `${s.settings.focusMinutes} min`, () => act({ type: 'focus.start', kind: 'focus', minutes: s.settings.focusMinutes, taskId: t?.id ?? null })], ['cup', 'Break', () => act({ type: 'focus.start', kind: 'break', minutes: s.settings.breakMinutes, taskId: null })], ['drop', 'Water', async () => { await act({ type: 'care.water' }); setSaid(pick(v, 'Good.', 'Cheers!')) }], ['book', 'Journal', () => command({ type: 'open', page: 'journal' })]] as const).map(([i, l, f]) => <button key={l} type="button" onClick={() => void f()}><Icon n={i} size={20} />{l}</button>)}
      {s.clips.length > 0 && <div className="clips">{s.clips.slice(0, 4).map(x => <button key={x.id} type="button" className="cut" title="Copy again" onClick={() => void command({ type: 'clip.copy', id: x.id })}>{x.text.trim().slice(0, 80)}</button>)}</div>}
    </div>}
    {said && <p className="said" role="status">{said}</p>}
    <form className="row ask" onSubmit={e => { e.preventDefault(); void send() }}><input ref={input} aria-label={note ? 'Write a note' : 'Ask or add'} maxLength={500} placeholder={note ? (t ? `Note for "${t.title}"` : 'Write a note') : 'Ask, or add "gym at 6"'} value={text} onChange={e => setText(e.target.value)} /><Btn k="hot" icon="up" type="submit" aria-label="Send" /></form>
    {!note && <div className="row wrap hints">{["What's left?", "I'm stuck", 'When am I done?'].map(q => <button key={q} type="button" className="tag" onClick={() => void bridge.say(q).then(r => setSaid(r.text))}>{q}</button>)}</div>}
  </div>
}
const App = () => {
  const s = useApp()
  const [on, setOn] = useState<Showing>({ nudge: null, open: false })
  useEffect(() => { const off = bridge.onNudge(setOn); void bridge.begin().then(setOn); return off }, [])
  const ref = useAutoSize('panel.size')
  if (!s) return null
  return <div ref={ref} className="pad">{on.nudge && <Bubble n={on.nudge} />}{on.open && <Panel s={s} />}<Toasts /></div>
}
createRoot(document.getElementById('root')!).render(<App />)
