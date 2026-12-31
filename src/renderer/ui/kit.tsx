import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { parseClock, toInputTime } from '@shared/time'
import { closeToast, command, useToasts } from './bridge'
import { ICONS } from './icons'

export type IconName = keyof typeof ICONS
export const Icon = ({ n, size = 18 }: { n: string; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ flex: 'none' }}><path d={ICONS[n as IconName]} /></svg>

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
