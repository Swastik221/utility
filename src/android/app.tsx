import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Page } from '@shared/ipc'
import type { Nudge } from '@shared/nudges'
import { activeTask, focusLeft } from '@shared/schedule'
import { character } from '@shared/voice'
import { act, bridge, command, useApp, useNow, useState$ } from '../renderer/ui/bridge'
import { Btn, Icon, Modal, Toasts } from '../renderer/ui/kit'
import { Mascot } from '../renderer/ui/Mascot'
import { media } from '../renderer/ui/media'
import { Guard } from '../renderer/ui/Guard'
import { CloseDay } from '../renderer/pages/CloseDay'
import { Onboarding } from '../renderer/pages/Onboarding'
import { AskBar, mmss, Today } from '../renderer/pages/Today'
import { Planner } from '../renderer/pages/Planner'
import { Tasks } from '../renderer/pages/Tasks'
import { WorkoutPage } from '../renderer/pages/Workout'
import { Journal } from '../renderer/pages/Journal'
import { Utilities, type Tab } from '../renderer/pages/Utilities'
import { MascotPage } from '../renderer/pages/MascotPage'
import { SettingsPage } from '../renderer/pages/Settings'
import type { Allowed } from './device'
import type { Host } from './host'

type Here = Exclude<Page, 'close'> | 'more'
const TABS: Array<[Here, string, string]> = [['today', 'Today', 'sun'], ['planner', 'Planner', 'day'], ['tasks', 'Tasks', 'check'], ['journal', 'Journal', 'book'], ['more', 'More', 'tools']]
const MORE: Array<[Here, string, string, string]> = [['workout', 'Workout', 'bolt', 'Plans, sets and records'], ['utilities', 'Utilities', 'tools', 'Focus timer, notes, pictures, calculator'], ['mascot', 'Mascot', 'face', 'Who keeps you company'], ['settings', 'Settings', 'gear', 'Your world, reminders, backup']]
const RAIL: Array<[Here, string, string]> = [...TABS.slice(0, 4), ...MORE.map(([p, l, i]): [Here, string, string] => [p, l, i])]
const useName = () => { const { mascot, customFaceName } = useState$().settings; return mascot === 'custom' ? customFaceName : character(mascot).name }

/** What the mascot says while Stoic itself is open. */
const Card = ({ n }: { n: Nudge }) => {
  const s = useState$(), set = s.settings
  return <div className="nudgecard" role="alert"><Mascot id={set.mascot} size={62} photo={set.customFace && media('images', set.customFace)} life={{ mood: n.mood, talking: true }} />
    <div className="grow col"><p>{n.text}</p><div className="row wrap">{n.buttons.map((b, i) => <Btn key={b.label} k={i === 0 ? 'hot sm' : 'sm'} onClick={() => void command({ type: 'nudge.press', key: n.key, index: i })}>{b.label}</Btn>)}</div></div></div>
}

const Permissions = ({ host }: { host: Host }) => {
  const [a, set] = useState<Allowed | null>(null), name = useName()
  useEffect(() => { const f = () => { if (!document.hidden) void host.allowed().then(set) }; f(); document.addEventListener('visibilitychange', f); const t = setInterval(f, 1500); return () => { clearInterval(t); document.removeEventListener('visibilitychange', f) } }, [host])
  if (!a) return null
  const line = (k: keyof Allowed, title: string, why: string) => <div className="row between setting"><div><div>{title}</div><div className="small soft">{why}</div></div>{a[k] ? <span className="tag">On</span> : <Btn k="sm hot" onClick={() => void host.device.ask(k)}>Allow</Btn>}</div>
  return <><h2>Permissions</h2><div className="stack">
    {line('notify', 'Notifications', 'So reminders and timers reach you when Stoic is closed.')}
    {line('overlay', 'Appear over other apps', `So ${name} can stay with you everywhere.`)}
    {line('battery', 'Keep running in the background', `Some phones send ${name} home to save battery. This asks them not to.`)}</div></>
}

const More = ({ go }: { go: (p: Page) => void }) => {
  const s = useState$(), set = s.settings, name = useName()
  return <div className="page"><header className="head"><h1>More</h1></header>
    <section className="card morehome"><div className="nest">{set.mascotOut ? <Icon n="out" size={34} /> : <Mascot id={set.mascot} size={84} photo={set.customFace && media('images', set.customFace)} label={name} />}</div>
      <div className="grow col"><strong>{set.mascotOut ? `${name} is out with you` : `${name} is at home`}</strong><p className="small soft">{set.mascotOut ? 'They float over your other apps. Tap them for your day, or drag them to the bottom to send them home.' : 'Send them out and they stay with you over every other app.'}</p>
        <Btn k={set.mascotOut ? 'sm' : 'sm hot'} onClick={() => void act({ type: 'settings.patch', patch: { mascotOut: !set.mascotOut } })}>{set.mascotOut ? 'Call back' : 'Send out'}</Btn></div></section>
    <ul className="morelist">{MORE.map(([p, l, i, d]) => <li key={p}><button type="button" onClick={() => go(p as Page)}><Icon n={i} size={22} /><span className="grow"><strong>{l}</strong><span className="small soft">{d}</span></span><Icon n="right" size={16} /></button></li>)}</ul></div>
}

/** A running timer follows you from page to page. */
const Running = ({ go }: { go: () => void }) => {
  const s = useState$(), now = useNow(500), f = s.focus, t = activeTask(s)
  if (!f) return null
  return <button type="button" className="running" onClick={go}><strong className="num">{mmss(focusLeft(f, now))}</strong><span className="cut grow">{f.kind === 'break' ? 'Break' : (s.tasks.find(x => x.id === f.taskId)?.title ?? t?.title ?? 'Focus')}</span>{f.pausedAt ? <span className="small">Paused</span> : null}</button>
}

const App = ({ host }: { host: Host }) => {
  const s = useApp()
  const [here, setHere] = useState<Here>('today'), [closing, setClosing] = useState(false), [card, setCard] = useState<Nudge | null>(null), [need, setNeed] = useState(false), [ask, setAsk] = useState(false), [tool, setTool] = useState<Tab | undefined>()
  const at = useRef<{ here: Here; closing: boolean; need: boolean; ask: boolean }>({ here, closing, need, ask }); at.current = { here, closing, need, ask }
  const go = (p: Page | 'more') => { setTool(undefined); setAsk(false); if (p === 'close') { setHere('today'); setClosing(true) } else setHere(p) }
  useEffect(() => {
    const off = bridge.onPage(go)
    host.on({ card: setCard, need: () => setNeed(true), page: p => { if (p === 'note') { setTool('notes'); setHere('utilities') } else if (p === 'ask') { setHere('today'); setAsk(true) } else go(p) } })
    void bridge.begin().then(b => { if (b.page) go(b.page) })
    // Android's back button and gesture: close what is on top, then go home, then leave
    const back = () => {
      const top = [...document.querySelectorAll('dialog[open]')].at(-1)
      if (top) { top.dispatchEvent(new Event('cancel', { cancelable: true })); return }
      const h = at.current
      if (h.ask) setAsk(false)
      else if (['workout', 'utilities', 'mascot', 'settings'].includes(h.here) && innerWidth < 760) setHere('more')
      else if (h.here !== 'today') setHere('today')
      else host.back()
    }
    document.addEventListener('stoic:back', back)
    return () => { off(); document.removeEventListener('stoic:back', back) }
  }, [])
  const theme = s?.settings.theme, ready = !!s?.settings.onboarded
  // Asked once, right after setup, when it is clear what the reminders are for
  useEffect(() => { if (!ready || !host.device.native || localStorage.getItem('asked')) return; localStorage.setItem('asked', '1'); void host.allowed().then(a => { if (!a.notify) void host.device.ask('notify') }) }, [ready, host])
  useEffect(() => { document.querySelector('meta[name="theme-color"]')?.remove(); const m = document.createElement('meta'); m.name = 'theme-color'; m.content = theme === 'nerds' ? '#fbfbf7' : '#0b0a0a'; document.head.append(m) }, [theme])
  if (!s) return null
  if (!s.settings.onboarded) return <><Onboarding /><Toasts /></>
  const set = s.settings, tab: Here = TABS.some(([p]) => p === here) ? here : 'more'
  const view = here === 'more' ? <More go={go} /> : here === 'utilities' ? <Utilities key={tool ?? ''} {...(tool && { first: tool })} /> : here === 'settings' ? <SettingsPage extra={<Permissions host={host} />} /> : (() => { const V = { today: Today, planner: Planner, tasks: Tasks, workout: WorkoutPage, journal: Journal, mascot: MascotPage }[here]; return <V go={go} /> })()
  return <div className="phone">
    <nav className="rail" aria-label="Main"><p className="brand">Stoic</p><ul>{RAIL.map(([p, l, i]) => <li key={p}><button type="button" aria-current={here === p ? 'page' : undefined} onClick={() => go(p as Page)}><Icon n={i} size={21} /><span>{l}</span></button></li>)}</ul>
      <button type="button" className="railface" aria-label={set.mascotOut ? 'Call your mascot back' : 'Send your mascot out'} onClick={() => void act({ type: 'settings.patch', patch: { mascotOut: !set.mascotOut } })}>{!set.mascotOut && <Mascot id={set.mascot} size={64} photo={set.customFace && media('images', set.customFace)} />}<span>{set.mascotOut ? 'Call back' : 'Send out'}</span></button></nav>
    <main className="scroll" key={here}>{s.notice && <div className="notice banner" role="status"><span className="grow">{s.notice}</span><Btn k="sm" onClick={() => void command({ type: 'notice.close' })}>Okay</Btn></div>}<Guard page={here}>{view}</Guard></main>
    <div className="dock">{card && <Card n={card} />}{here !== 'today' && <Running go={() => go('today')} />}
      <nav className="tabs" aria-label="Pages">{TABS.map(([p, l, i]) => <button key={p} type="button" aria-current={tab === p ? 'page' : undefined} onClick={() => go(p as Page)}><Icon n={i} size={22} /><span>{l}</span></button>)}</nav></div>
    {closing && <CloseDay close={() => setClosing(false)} />}
    {ask && <Modal title="Ask or add" close={() => setAsk(false)}><div className="asksheet"><AskBar /></div></Modal>}
    {need && <Modal title="Let them out" close={() => setNeed(false)}><div className="col needs"><div className="row center"><Mascot id={set.mascot} size={120} photo={set.customFace && media('images', set.customFace)} life={{ talking: true }} /></div><p>Android asks for your permission before anything may float over other apps.</p><ol className="how"><li>Tap the button below.</li><li>Find Stoic in the list and switch on "Allow display over other apps".</li><li>Come back. They will already be out.</li></ol><p className="small soft">They never read what is on your screen.</p><details><summary className="small">Android says the setting is restricted</summary><p className="small soft">That happens with apps installed from outside the Play Store. Open App info below, tap the three dots at the top right, choose "Allow restricted settings", and try again.</p><Btn k="sm" onClick={() => void host.device.ask('info')}>Open App info</Btn></details><Btn k="hot lg" onClick={() => { setNeed(false); void host.device.ask('overlay') }}>Open the setting</Btn></div></Modal>}
    <Toasts />
  </div>
}
export const start = (host: Host): void => {
  addEventListener('unhandledrejection', e => console.error('unhandled', e.reason))
  createRoot(document.getElementById('root')!).render(<App host={host} />)
}
