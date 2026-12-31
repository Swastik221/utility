import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { parseClock, toInputTime } from '@shared/time'
import { closeToast, command, useToasts } from './bridge'

const P: Record<string, string> = {
  sun: 'M12 4V2m0 20v-2m8-8h2M2 12h2m13.700-5.700 1.400-1.400M4.900 19.100l1.400-1.400m0-11.400L4.900 4.900m14.200 14.200-1.400-1.400M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  day: 'M4 6h16M4 12h10M4 18h13', check: 'M4 12.500 9.500 18 20 6.500', bolt: 'M6 8v8M3 10v4m15-6v8m3-6v4M6 12h12', book: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2V4Zm0 14a2 2 0 0 1 2-2h12M9 8h6',
  tools: 'M4 5h7v6H4zM13 5h7v6h-7zM4 13h7v6H4zM13 13h7v6h-7z', face: 'M8 10v1m8-1v1m-8 4c2.500 2.500 5.500 2.500 8 0M4 4h16v16H4z', gear: 'M4 7h9m5 0h2M4 17h2m5 0h9M15.500 4.500v5M8.500 14.500v5',
  plus: 'M12 5v14M5 12h14', chat: 'M4 5h16v11h-9l-4 4v-4H4z', screen: 'M3 5h18v11H3zM9 20h6M12 16v4', win: 'M4 5h16v14H4zM4 9h16', x: 'M6 6l12 12M18 6 6 18', left: 'M14.500 5 8 12l6.500 7', right: 'M9.500 5 16 12l-6.500 7', play: 'M8 5v14l11-7z', pause: 'M8 5v14m8-14v14', stop: 'M6 6h12v12H6z', more: 'M5 12h.01M12 12h.01M19 12h.01',
  camera: 'M4 8h4l1.500-3h5L16 8h4v11H4zM15 13a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z', clip: 'M9 4h6v3H9zM9 5H6v15h12V5h-3', note: 'M5 4h14v11l-5 5H5zM19 15h-5v5', timer: 'M12 8v5l3 2M9 2h6M20 13a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z', calc: 'M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01',
  star: 'm12 4 2.500 5.200 5.700.8-4.100 4 1 5.700L12 17l-5.100 2.700 1-5.700-4.100-4 5.700-.8z', pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', copy: 'M9 9h11v11H9zM15 9V4H4v11h5', save: 'M12 4v11m-4.500-4 4.500 4 4.500-4M5 20h14', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', search: 'M16 16l4.500 4.500M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  drop: 'M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11Z', link: 'M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1', refresh: 'M19 12a7 7 0 1 1-2-5l2 2m0-5v5h-5', up: 'M12 19V5m-6 6 6-6 6 6', out: 'M14 5h5v5M19 5l-8 8M10 5H5v14h14v-5', moon: 'M19 14.500A8 8 0 0 1 9.500 5 8 8 0 1 0 19 14.500Z', cup: 'M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h2a2 2 0 0 1 0 5h-2M8 3v3m4-3v3', grip: 'M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01', edit: 'M5 19h3.500L19 8.500 15.500 5 5 15.500z'
}
export type IconName = keyof typeof P
export const Icon = ({ n, size = 18 }: { n: string; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ flex: 'none' }}><path d={P[n]} /></svg>

type BP = ButtonHTMLAttributes<HTMLButtonElement> & { k?: string; icon?: string }
export const Btn = ({ k = '', icon, children, className = '', type = 'button', ...p }: BP) => <button type={type} className={`b ${k} ${children ? '' : 'icon'} ${className}`} {...p}>{icon && <Icon n={icon} size={k.includes('sm') ? 15 : 17} />}{children}</button>

export const Toggle = ({ on, set, label, hint }: { on: boolean; set: (v: boolean) => void; label: string; hint?: string }) => {
  const id = useId()
  return <div className="row between setting"><label htmlFor={id} className="grow"><div>{label}</div>{hint && <div className="small soft">{hint}</div>}</label><input id={id} type="checkbox" role="switch" className="sw" checked={on} onChange={e => set(e.target.checked)} /></div>
}
export const Seg = <T extends string | number>({ value, set, options, label }: { value: T; set: (v: T) => void; options: ReadonlyArray<readonly [T, string]>; label: string }) =>
  <div className="seg" role="group" aria-label={label}>{options.map(([v, t]) => <button key={v} type="button" className="b sm" aria-pressed={v === value} onClick={() => set(v)}>{t}</button>)}</div>
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="field"><span>{label}</span>{children}</label>
export const TimeInput = ({ value, set, label, optional }: { value: number | null; set: (v: number | null) => void; label: string; optional?: boolean }) =>
  <input type="time" aria-label={label} value={value === null ? '' : toInputTime(value)} onChange={e => { const v = parseClock(e.target.value); if (v !== null || optional) set(v) }} />
/** Number box that lets you clear and retype, and only reports sensible values. */
export const NumInput = ({ value, set, label, min = 0, max = 9999, step = 1 }: { value: number; set: (v: number) => void; label: string; min?: number; max?: number; step?: number }) => {
  const [t, setT] = useState(String(value))
  useEffect(() => { setT(x => (Number(x) === value ? x : String(value))) }, [value])
  return <input type="number" className="num" aria-label={label} inputMode="decimal" value={t} min={min} max={max} step={step} onFocus={e => e.target.select()}
    onChange={e => { setT(e.target.value); const v = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(v)) set(Math.min(max, Math.max(min, step % 1 ? Math.round(v * 100) / 100 : Math.round(v)))) }} onBlur={() => setT(String(value))} />
}
const D = ['S', 'M', 'T', 'W', 'T', 'F', 'S'], DN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const Days = ({ value, set }: { value: number[]; set: (v: number[]) => void }) =>
  <div className="row" role="group" aria-label="Days" style={{ gap: 4 }}>{[1, 2, 3, 4, 5, 6, 0].map(d => <button key={d} type="button" className="b sm" style={{ width: 30, padding: 0 }} aria-label={DN[d]} aria-pressed={value.includes(d)} onClick={() => set(value.includes(d) ? value.filter(x => x !== d) : [...value, d].sort())}>{D[d]}</button>)}</div>

/** Native dialog: focus is trapped and returned, Escape closes, and the page behind is inert. */
export const Modal = ({ title, close, children, wide }: { title: string; close: () => void; children: ReactNode; wide?: boolean }) => {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close() }, [])
  const id = useId()
  return <dialog ref={ref} aria-labelledby={id} onCancel={e => { e.preventDefault(); close() }} onPointerDown={e => { if (e.target === ref.current) close() }} style={wide ? { width: 'min(820px, calc(100vw - 48px))' } : undefined}>
    <div className="dlg"><div className="row between"><h2 id={id}>{title}</h2><Btn k="bare" icon="x" aria-label="Close" onClick={close} /></div>{children}</div>
  </dialog>
}
export const Toasts = () => {
  const list = useToasts()
  return <div className="toasts" aria-live="polite">{list.map(t => <div key={t.id} className="float toast row" data-bad={t.bad || undefined}><span className="grow">{t.text}</span>{t.undo !== undefined && <Btn k="sm" onClick={() => { closeToast(t.id); void command({ type: 'undo', id: t.undo! }) }}>Undo</Btn>}<Btn k="bare sm" icon="x" aria-label="Dismiss" onClick={() => closeToast(t.id)} /></div>)}</div>
}
export const Head = ({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) => <header className="head"><div className="grow"><h1>{title}</h1>{sub && <p className="soft">{sub}</p>}</div><div className="row wrap">{children}</div></header>
export const Tags = ({ value, set, label = 'Tags' }: { value: string[]; set: (v: string[]) => void; label?: string }) => {
  const [t, setT] = useState('')
  const add = () => { const v = t.trim().replace(/^#/, '').slice(0, 40); if (v && !value.includes(v) && value.length < 20) set([...value, v]); setT('') }
  return <div className="row wrap" style={{ gap: 5 }}>{value.map(v => <span key={v} className="tag">{v}<button type="button" className="tagx" aria-label={`Remove ${v}`} onClick={() => set(value.filter(x => x !== v))}><Icon n="x" size={11} /></button></span>)}<input aria-label={label} placeholder="Add a tag" value={t} style={{ width: 110, minHeight: 27, padding: '2px 8px', fontSize: 12.5 }} onChange={e => setT(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add() } }} onBlur={add} /></div>
}
