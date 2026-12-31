import { useEffect, useRef, useState } from 'react'
import type { MascotId, Settings } from '@shared/schema'
import { STARTER_INFO, STARTERS, type Starter } from '@shared/starters'
import { CHARACTERS } from '@shared/voice'
import { act, eager } from '../ui/bridge'
import { Cover } from '../ui/Cover'
import { drawFigure } from '../art/figure'
import { Btn, Field, TimeInput, Toggle } from '../ui/kit'
import { Mascot } from '../ui/Mascot'

/** One huge figure behind the light world's cast. */
const Figures = () => {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!, ro = new ResizeObserver(([e]) => { const w = Math.round(e!.contentRect.width), h = Math.round(e!.contentRect.height), k = Math.min(2, devicePixelRatio || 1); if (!w || !h) return; c.width = w * k; c.height = h * k; const g = c.getContext('2d')!; g.setTransform(k, 0, 0, k, 0, 0); drawFigure(g, 0, w, h, 1, { x: w * 0.5, y: h * 0.42, r: Math.min(w, h) * 0.62 }) })
    ro.observe(c.parentElement!)
    return () => ro.disconnect()
  }, [])
  return <canvas ref={ref} aria-hidden style={{ width: '100%', height: '100%', display: 'block' }} />
}

export const Onboarding = () => {
  const [step, setStep] = useState(0)
  const [theme, setTheme] = useState<Settings['theme'] | null>(null)
  const [name, setName] = useState(''), [starter, setStarter] = useState<Starter>('student'), [wake, setWake] = useState(420), [sleep, setSleep] = useState(1380), [gym, setGym] = useState(true)
  const [mascot, setMascot] = useState<MascotId>('ronin')
  const choose = (t: Settings['theme']) => { setTheme(t); setMascot(t === 'larpers' ? 'ronin' : 'inky'); void act({ type: 'settings.patch', patch: { theme: t } }); setStep(1) }
  const finish = async (out: boolean) => {
    const r = await act({ type: 'onboard', name, theme: theme ?? 'larpers', mascot, starter, wake, sleep, gym })
    if (r.ok && out) await act({ type: 'settings.patch', patch: { mascotOut: true } })
  }
  if (step === 0) return <div className="split">
    <button type="button" className="side dark" data-theme="larpers" onClick={() => choose('larpers')}>
      <div className="scene"><Cover seed={5} height={1000} /></div>
      <div className="faces">{(['emperor', 'ronin', 'runner'] as const).map((id, i) => <Mascot key={id} id={id} size={i === 1 ? 190 : 138} follow />)}</div>
      <h1>LARPERS</h1><p>Dark room, one ember. For days that need intensity.</p>
    </button>
    <button type="button" className="side light" data-theme="nerds" onClick={() => choose('nerds')}>
      <div className="scene"><Figures /></div>
      <div className="faces">{(['cat', 'inky', 'bunny'] as const).map((id, i) => <Mascot key={id} id={id} size={i === 1 ? 176 : 124} follow />)}</div>
      <h1>NERDS</h1><p>Clear desk, sharp pencils. For days that need calm.</p>
    </button>
    <p className="brand first">Stoic</p>
    <p className="pickline">Pick your world. Everything works the same in both, and you can switch at any time.</p>
  </div>
  return <div className="setup scroll">{step === 1 ? <form className="col" onSubmit={e => { e.preventDefault(); setStep(2) }}>
    <h1>{theme === 'larpers' ? 'Set the terms.' : 'Let us set up your day.'}</h1>
    <p className="soft">This makes a first timetable. You can change every part of it later.</p>
    <Field label="What should I call you? (optional)"><input value={name} maxLength={60} autoFocus={eager} onChange={e => setName(e.target.value)} /></Field>
    <div className="row" style={{ gap: 16 }}><Field label="I wake up at"><TimeInput label="Wake time" value={wake} set={v => setWake(v ?? wake)} /></Field><Field label="I go to sleep at"><TimeInput label="Sleep time" value={sleep} set={v => setSleep(v ?? sleep)} /></Field></div>
    <fieldset className="starters"><legend className="small soft">Most days look like</legend>{STARTERS.map(k => <label key={k} data-on={starter === k || undefined}><input type="radio" name="starter" className="vh" checked={starter === k} onChange={() => setStarter(k)} /><strong>{STARTER_INFO[k].title}</strong><span className="small soft">{STARTER_INFO[k].about}</span></label>)}</fieldset>
    <Toggle label="I train, or want to start" hint="Adds four gym sessions a week that you can edit" on={gym} set={setGym} />
    <div className="row between" style={{ marginTop: 12 }}><Btn k="bare" onClick={() => setStep(0)}>Back</Btn><Btn k="hot lg" type="submit">Next</Btn></div>
  </form> : <div className="col">
    <h1>{theme === 'larpers' ? 'Who keeps you honest?' : 'Who keeps you company?'}</h1>
    <p className="soft">They float on your screen while you work, hold your plan and tell you when to stop.</p>
    <div className="cast">{CHARACTERS.filter(c => c.world === theme && c.id !== 'custom').map(c => <button key={c.id} type="button" aria-pressed={mascot === c.id} onClick={() => setMascot(c.id)}><Mascot id={c.id} size={96} follow /><strong>{c.name}</strong><span className="small soft">{c.about}</span></button>)}</div>
    {theme === 'larpers' && <p className="small soft">Want someone else? After this you can turn any photo into a living pixel face, on your own device.</p>}
    <div className="row between" style={{ marginTop: 12 }}><Btn k="bare" onClick={() => setStep(1)}>Back</Btn><div className="row"><Btn k="lg" onClick={() => void finish(false)}>Just the planner</Btn><Btn k="hot lg" onClick={() => void finish(true)}>Bring them to my screen</Btn></div></div>
  </div>}</div>
}
