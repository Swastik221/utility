import './ui/base.css'
import './ui/main.css'
import { Component, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Page } from '@shared/ipc'
import { character } from '@shared/voice'
import { act, bridge, useApp } from './ui/bridge'
import { Btn, Icon, Toasts } from './ui/kit'
import { Mascot } from './ui/Mascot'
import { Coffee } from './ui/Coffee'
import { CloseDay } from './pages/CloseDay'
import { Onboarding } from './pages/Onboarding'
import { Today } from './pages/Today'
import { Planner } from './pages/Planner'
import { Tasks } from './pages/Tasks'
import { WorkoutPage } from './pages/Workout'
import { Journal } from './pages/Journal'
import { Utilities } from './pages/Utilities'
import { MascotPage } from './pages/MascotPage'
import { SettingsPage } from './pages/Settings'

const NAV: Array<[Page, string, string]> = [['today', 'Today', 'sun'], ['planner', 'Planner', 'day'], ['tasks', 'Tasks', 'check'], ['workout', 'Workout', 'bolt'], ['journal', 'Journal', 'book'], ['utilities', 'Utilities', 'tools'], ['mascot', 'Mascot', 'face'], ['settings', 'Settings', 'gear']]

class Guard extends Component<{ children: ReactNode; page: string }, { bad: boolean }> {
  override state = { bad: false }
  static getDerivedStateFromError = () => ({ bad: true })
  override componentDidUpdate(p: { page: string }) { if (p.page !== this.props.page && this.state.bad) this.setState({ bad: false }) }
  override render() { return this.state.bad ? <div className="page"><h1>This page hit a problem</h1><p className="empty">Your data is safe. Try the page again, or open another one.</p><Btn onClick={() => this.setState({ bad: false })}>Try again</Btn></div> : this.props.children }
}

const App = () => {
  const s = useApp()
  const [page, show] = useState<Exclude<Page, 'close'>>('today'), [closing, setClosing] = useState(false)
  const setPage = (p: Page) => { if (p === 'close') { show('today'); setClosing(true) } else show(p) }
  useEffect(() => { const off = bridge.onPage(setPage); void bridge.begin().then(b => { if (b.page) setPage(b.page) }); return off }, [])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { const n = Number(e.key); if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && n >= 1 && n <= NAV.length) { e.preventDefault(); setPage(NAV[n - 1]![0]) } }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [])
  if (!s) return null
  if (!s.settings.onboarded) return <><div className="drag" /><Onboarding /><Toasts /></>
  const set = s.settings, c = character(set.mascot), name = set.mascot === 'custom' ? set.customFaceName : c.name
  const View = { today: Today, planner: Planner, tasks: Tasks, workout: WorkoutPage, journal: Journal, utilities: Utilities, mascot: MascotPage, settings: SettingsPage }[page]
  return <div className="shell">
    <div className="drag" />
    <nav aria-label="Main">
      <div><p className="brand">Stoic</p><ul>{NAV.map(([p, l, i], n) => <li key={p}><button type="button" aria-current={page === p ? 'page' : undefined} title={`${s.platform === 'mac' ? '⌘' : 'Ctrl+'}${n + 1}`} onClick={() => setPage(p)}><Icon n={i} /><span>{l}</span></button></li>)}</ul></div>
      <div className="home" data-out={set.mascotOut || undefined}>
        <div className="nest">{!set.mascotOut && <Mascot id={set.mascot} size={84} follow photo={set.customFace && `/media/images/${set.customFace}`} label={name} />}</div>
        <p className="small soft">{set.mascotOut ? `${name} is out with you` : name}</p>
        <Btn k={set.mascotOut ? 'sm' : 'sm hot'} onClick={() => void act({ type: 'settings.patch', patch: { mascotOut: !set.mascotOut } })}>{set.mascotOut ? 'Call back' : 'Send out'}</Btn>
        <p className="by"><Coffee size={15} /> Built by Swastik, with coffee</p>
      </div>
    </nav>
    <main className="scroll" key={page}>{s.notice && <div className="notice banner" role="alert"><span className="grow">{s.notice}</span><Btn k="sm" onClick={() => void bridge.command({ type: 'notice.close' })}>Okay</Btn></div>}<Guard page={page}><View go={setPage} /></Guard></main>
    {closing && <CloseDay close={() => setClosing(false)} />}
    <Toasts />
  </div>
}
createRoot(document.getElementById('root')!).render(<App />)
