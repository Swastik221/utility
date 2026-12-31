import './ui/base.css'
import './ui/panel.css'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as PE, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Showing } from '@shared/ipc'
import { activeTask, focusLeft, forecast, inOrder, overrun, remaining, spent, tasksFor } from '@shared/schedule'
import type { AppState } from '@shared/schema'
import { clock, dayKey, duration } from '@shared/time'
import { pick } from '@shared/voice'
import { ringRadius, spokes, wordsAt, type Anchor } from '@shared/wheel'
import { bridge, command, uid, useApp, useNow, useReduced } from './ui/bridge'
import { Icon } from './ui/kit'

const mmss = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600); return `${h ? `${h}:` : ''}${String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}` }

interface Running { left: string; part: number; title: string; note: string }
/** The one clock worth showing: the timer if there is one, otherwise the task in progress. */
const running = (s: AppState, now: number): Running | null => {
  const f = s.focus, t = activeTask(s)
  if (f) {
    const left = focusLeft(f, now), title = f.kind === 'break' ? 'Break' : s.tasks.find(x => x.id === f.taskId)?.title ?? 'Focus'
    return { left: mmss(left), part: 1 - left / (f.minutes * 60_000), title, note: f.pausedAt ? 'Paused' : '' }
  }
  if (!t) return null
  const over = overrun(t, now)
  return over > 0 ? { left: `+${mmss(over * 60_000)}`, part: 1, title: t.title, note: 'Over time' } : { left: mmss(remaining(t, now) * 60_000), part: spent(t, now) / t.minutes, title: t.title, note: '' }
}

const TICKS = 48
const Ring = ({ a, part }: { a: Anchor; part: number }) => {
  const r = a.size * 0.6 + 8, lit = Math.round(Math.min(1, Math.max(0, part)) * TICKS)
  return <svg className="ring" style={{ left: a.x - r - 8, top: a.y - r - 8 }} width={2 * r + 16} height={2 * r + 16} aria-hidden>{Array.from({ length: TICKS }, (_, i) => { const t = (i / TICKS) * 2 * Math.PI - Math.PI / 2; return <rect key={i} data-lit={i < lit || undefined} x={-2} y={-r - 3.5} width="4" height="7" transform={`translate(${r + 8} ${r + 8}) rotate(${(t * 180) / Math.PI + 90})`} /> })}</svg>
}

/** Words with a strip of colour behind each line, and nothing around them. */
const Words = ({ a, reach, children, live }: { a: Anchor; reach: number; children: ReactNode; live?: boolean }) => {
  const w = wordsAt(a, { width: innerWidth, height: innerHeight }, reach)
  const style: CSSProperties = { left: w.left, width: w.width, textAlign: w.align, ...(w.from === 'above' ? { bottom: innerHeight - w.y } : w.from === 'below' ? { top: w.y } : { top: Math.min(Math.max(w.y, 74), innerHeight - 74), translate: '0 -50%' }) }
  return <div className="words" data-align={w.align} style={style} {...(live && { role: 'status' })}>{children}</div>
}
const Line = ({ k = '', children }: { k?: string; children: ReactNode }) => <p className={k}><span>{children}</span></p>
const Clock = ({ r }: { r: Running }) => <><Line k="digits num">{r.left}</Line><Line k="under">{r.note ? `${r.note}. ${r.title}` : r.title}</Line></>

interface Move { icon: string; label: string; go: () => void }
const Actions = ({ s, a, now }: { s: AppState; a: Anchor; now: number }) => {
  const v = s.settings.theme, set = s.settings, t = activeTask(s), f = s.focus, run = running(s, now)
  const todo = inOrder(tasksFor(s, dayKey(now)).filter(x => !x.doneAt)), next = todo.find(x => x !== t)
  const [out, setOut] = useState(false), [spin, setSpin] = useState(0), [held, setHeld] = useState(false)
  const [hint, setHint] = useState(''), [said, setSaid] = useState(''), [typing, setTyping] = useState<'ask' | 'note' | 'dial' | null>(null), [mins, setMins] = useState(s.settings.focusMinutes), [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null), grab = useRef<{ angle: number; spin: number; last: number; at: number; speed: number } | null>(null), wheel = useRef(0), tabbed = useRef(false)
  const reduced = useReduced()
  const shut = () => void command({ type: 'panel.close' })
  const does = (x: unknown, then = '') => { void bridge.act(x).then(r => { if (!r.ok) setSaid(r.message ?? 'That did not work.') }); if (then) setSaid(then); else shut() }
  const start = (minutes: number) => { void bridge.act({ type: 'focus.start', kind: 'focus', minutes, taskId: t?.id ?? next?.id ?? null }); shut() }
  const turn = (d: number) => setMins(x => Math.min(240, Math.max(1, d > 0 ? (x < 5 ? x + 1 : Math.floor(x / 5) * 5 + 5) : x <= 5 ? x - 1 : Math.ceil(x / 5) * 5 - 5)))
  const write = (k: 'ask' | 'note', first = '') => { setTyping(k); setText(first); setSaid(''); setHint(''); setSpin(0) }
  useEffect(() => { const id = requestAnimationFrame(() => requestAnimationFrame(() => setOut(true))); return () => cancelAnimationFrame(id) }, [])
  useEffect(() => { input.current?.focus() }, [typing])

  const dial = { icon: 'timer', label: 'Set a focus timer', go: () => { setMins(set.focusMinutes); setTyping('dial'); setSaid(''); setHint('') } }
  const moves: Move[] = [
    ...(f?.kind === 'break' ? [{ icon: 'play', label: "I'm back", go: () => does({ type: 'focus.stop' }) }, dial]
      : t ? [{ icon: 'check', label: 'Done', go: () => does({ type: 'task.done', id: t.id, done: true }, next ? pick(v, `Done. Next: ${next.title}.`, `Lovely. ${next.title} is next.`) : pick(v, 'That was the last one. Respect.', 'All done. Lovely work.')) }, f ? { icon: f.pausedAt ? 'play' : 'pause', label: f.pausedAt ? 'Resume' : 'Pause', go: () => does({ type: f.pausedAt ? 'focus.resume' : 'focus.pause' }, f.pausedAt ? pick(v, 'Go.', 'Off we go.') : 'Paused.') } : dial]
        : f ? [{ icon: f.pausedAt ? 'play' : 'pause', label: f.pausedAt ? 'Resume' : 'Pause', go: () => does({ type: f.pausedAt ? 'focus.resume' : 'focus.pause' }, f.pausedAt ? pick(v, 'Go.', 'Off we go.') : 'Paused.') }, { icon: 'stop', label: 'End the timer', go: () => does({ type: 'focus.stop' }) }]
        : [{ icon: 'play', label: next ? `Just 2 minutes of "${next.title}"` : 'Just 2 minutes', go: () => (next ? does({ type: 'focus.start', kind: 'tiny', minutes: 2, taskId: next.id }) : write('ask')) }, dial]),
    { icon: 'chat', label: 'Ask or add', go: () => write('ask') },
    { icon: 'camera', label: 'Take a screenshot', go: () => void command({ type: 'capture', mode: 'area' }) },
    { icon: 'note', label: 'Write a note', go: () => write('note') },
    t ? { icon: 'plus', label: '15 more minutes', go: () => does({ type: 'task.extend', id: t.id, minutes: 15 }, '15 more.') } : { icon: 'drop', label: 'I drank water', go: () => does({ type: 'care.water' }, pick(v, 'Good.', 'Cheers!')) },
    { icon: 'cup', label: `Break for ${set.breakMinutes} min`, go: () => does({ type: 'focus.start', kind: 'break', minutes: set.breakMinutes, taskId: null }) },
    { icon: 'out', label: 'Open the planner', go: () => void command({ type: 'open', page: 'today' }) }
  ]
  const n = moves.length, places = spokes(a, n, spin)
  const step = a.dx && a.dy ? 24 : 30
  const angle = (e: PE) => (Math.atan2(e.clientY - a.y, e.clientX - a.x) * 180) / Math.PI
  /** Turns the ring until this action faces inward. */
  const bring = (i: number) => { if (!places[i]!.show) setSpin(-(i % 2 ? (i + 1) / 2 : -i / 2)) }

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      tabbed.current = e.key === 'Tab'
      if (e.key === 'Escape') { if (typing) { setTyping(null); setSaid('') } else shut(); return }
      if (typing === 'dial') { if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); turn(1) } if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); turn(-1) } if (e.key === 'Enter' && (document.activeElement?.tagName !== 'BUTTON')) start(mins); return }
      if (typing) return
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); setSpin(x => Math.round(x) + 1) }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); setSpin(x => Math.round(x) - 1) }
      // Just start typing
      else if (e.key.length === 1 && e.key !== ' ' && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); write('ask', e.key) }
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  })
  const send = async () => {
    const q = text.trim()
    if (!q) return
    setText('')
    if (typing === 'ask') { setSaid((await bridge.say(q)).text); return }
    const at = Date.now()
    if (t) await bridge.act({ type: 'task.patch', id: t.id, patch: { notes: `${t.notes}${t.notes ? '\n' : ''}${q}` } })
    else await bridge.act({ type: 'note.save', note: { id: uid(), text: q, pinned: false, taskId: null, createdAt: at, updatedAt: at } })
    setTyping(null); setSaid(t ? `Saved to "${t.title}".` : 'Noted.')
  }
  const plan = forecast(s, now), reach = ringRadius(a) + 40, r = ringRadius(a)
  return <>
    {typing === 'dial' ? <Ring a={a} part={mins / 60} /> : run && <Ring a={a} part={run.part} />}
    {typing === 'dial' && <svg className="track dial" data-solid width={innerWidth} height={innerHeight} aria-hidden><circle cx={a.x} cy={a.y} r={a.size * 0.6 + 8} onWheel={e => { wheel.current += e.deltaY; if (Math.abs(wheel.current) > 26) { turn(-Math.sign(wheel.current)); wheel.current = 0 } }}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); grab.current = { angle: angle(e), spin: 0, last: 0, at: 0, speed: 0 } }} onPointerMove={e => { const g = grab.current; if (!g) return; let d = angle(e) - g.angle; if (d > 180) d -= 360; if (d < -180) d += 360; if (Math.abs(d) >= 15) { g.angle = angle(e); turn(Math.sign(d)) } }} onPointerUp={() => { grab.current = null }} /></svg>}
    {!typing && <svg className="track" data-solid width={innerWidth} height={innerHeight} aria-hidden>
      <circle cx={a.x} cy={a.y} r={r} onWheel={e => { wheel.current += e.deltaY + e.deltaX; if (Math.abs(wheel.current) > 36) { const d = Math.sign(wheel.current); wheel.current = 0; setSpin(x => Math.round(x) + d) } }}
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); grab.current = { angle: angle(e), spin, last: spin, at: performance.now(), speed: 0 }; setHeld(true) }}
        onPointerMove={e => { const g = grab.current; if (!g) return; let d = angle(e) - g.angle; if (d > 180) d -= 360; if (d < -180) d += 360; const x = g.spin + d / step, t2 = performance.now(); g.speed = (x - g.last) / Math.max(8, t2 - g.at); g.last = x; g.at = t2; setSpin(x) }}
        onPointerUp={() => { const g = grab.current; grab.current = null; setHeld(false); if (g) setSpin(Math.round(g.last + (reduced ? 0 : g.speed * 260))) }} /></svg>}
    <div className="spokes" data-held={held || undefined}>{moves.map((m, i) => { const p = out && !typing ? places[i]! : { x: a.x, y: a.y, show: false, far: 9 }; return <button key={m.label.startsWith('Just 2') ? 'start' : m.label} type="button" data-solid className="spoke" data-first={i === 0 || undefined} data-show={p.show || undefined} aria-label={m.label} tabIndex={typing ? -1 : 0}
      style={{ transform: `translate(${p.x - 24}px, ${p.y - 24}px) scale(${p.show ? 1 : 0.3})`, transitionDelay: held ? '0ms' : `${Math.min(4, p.far) * 26}ms` }} /* Only a pointer that really moves counts. A reopened window can still remember the old one. */ onPointerMove={() => setHint(m.label)} onPointerLeave={() => setHint('')} onFocus={() => { /* The system focuses the first button by itself when the window opens, which is not a choice */ if (tabbed.current) setHint(m.label); bring(i) }} onBlur={() => setHint('')} onClick={() => { setHint(''); m.go() }}
      onWheel={e => { wheel.current += e.deltaY + e.deltaX; if (Math.abs(wheel.current) > 36) { const d = Math.sign(wheel.current); wheel.current = 0; setSpin(x => Math.round(x) + d) } }}><i><Icon n={m.icon} size={21} /></i></button> })}</div>
    <Words a={a} reach={typing === 'dial' ? a.size * 0.6 + 62 : typing ? a.size / 2 + 22 : reach} live={typing !== 'dial'}>
      {typing === 'dial' ? <><Line k="digits num">{mins >= 60 ? `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}` : mins}</Line><Line k="under">{mins >= 60 ? 'hours. ' : mins === 1 ? 'minute. ' : 'minutes. '}Scroll or turn the ring</Line>
        <div className="dialhint"><button type="button" data-solid className="pill" aria-label="5 minutes less" onClick={() => turn(-1)}>−</button><button type="button" data-solid className="pill" aria-label="5 minutes more" onClick={() => turn(1)}>+</button><button type="button" data-solid className="pill" data-first onClick={() => start(mins)}>Start</button></div></> : typing ? <>{said && <Line k="said">{said}</Line>}<form data-solid onSubmit={e => { e.preventDefault(); void send() }}><input ref={input} maxLength={typing === 'ask' ? 500 : 2000} aria-label={typing === 'ask' ? 'Ask or add' : 'Write a note'} placeholder={typing === 'ask' ? 'gym at 6, or what is left?' : t ? `Note for ${t.title}` : 'Write a note'} value={text} onChange={e => setText(e.target.value)} /></form></>
        : hint ? <Line k="hint">{hint}</Line>
          : said ? <Line k="said">{said}</Line>
            : run ? <Clock r={run} />
              : <><Line k="hint">{next ? next.title : todo.length ? '' : pick(v, 'Nothing left. Rest.', 'All clear today.')}</Line>{next && <Line k="under">{todo.length === 1 ? 'Last one' : `${todo.length} left`}, done around {clock(plan.finish, set.hour12)}</Line>}</>}
    </Words>
    {next && !run && !typing && <span className="vh">{duration(next.minutes)}</span>}
  </>
}

const App = () => {
  const s = useApp(), now = useNow(250)
  const [on, setOn] = useState<Showing>({ nudge: null, open: false, peek: false, anchor: null })
  const solid = useRef(false)
  useEffect(() => { const off = bridge.onNudge(setOn); void bridge.begin().then(setOn); return off }, [])
  // Only words and buttons catch the mouse. Everything between them belongs to the app underneath.
  const live = on.open || on.nudge !== null
  useEffect(() => {
    const set = (v: boolean) => { if (v !== solid.current) { solid.current = v; void bridge.command({ type: 'panel.solid', solid: v }) } }
    if (!live) { solid.current = false; return }
    const move = (e: PointerEvent) => { if (e.buttons === 0) set(!!(e.target as Element | null)?.closest?.('[data-solid]')) }
    addEventListener('pointermove', move)
    return () => removeEventListener('pointermove', move)
  }, [live])
  const r = useMemo(() => (s ? running(s, now) : null), [s, now])
  if (!s || !on.anchor) return null
  const a = on.anchor, n = on.nudge
  return <div className="stage" data-testid="stage">
    {on.open ? <Actions s={s} a={a} now={now} /> : n ? <Words key={n.key} a={a} reach={a.size / 2 + 14} live>
      <Line k="said">{n.text}</Line>
      <div className="pills">{n.buttons.map((b, i) => <button key={b.label} type="button" data-solid className="pill" data-first={i === 0 || undefined} onClick={() => void command({ type: 'nudge.press', key: n.key, index: i })}>{b.label}</button>)}<button type="button" data-solid className="pill x" aria-label="Dismiss" onClick={() => void command({ type: 'nudge.press', key: n.key, index: -1 })}><Icon n="x" size={14} /></button></div>
    </Words> : on.peek && r ? <><Ring a={a} part={r.part} /><Words a={a} reach={a.size * 0.6 + 30}><Clock r={r} /></Words></> : null}
    {on.open && n && <div className="late"><Line k="said">{n.text}</Line><button type="button" data-solid className="pill" data-first onClick={() => void command({ type: 'nudge.press', key: n.key, index: 0 })}>{n.buttons[0]?.label ?? 'Okay'}</button></div>}
  </div>
}
createRoot(document.getElementById('root')!).render(<App />)
