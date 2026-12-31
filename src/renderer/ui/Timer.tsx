import { useRef, useState } from 'react'
import { duration } from '@shared/time'
import { act, useState$ } from './bridge'
import { Btn, NumInput } from './kit'

export const PRESETS = [10, 15, 25, 45, 60, 90] as const
/** Any length you like: a preset, a nudge up or down, a scroll over the number, or typed in. */
export const LengthPicker = ({ value, set, label, presets = PRESETS, max = 240 }: { value: number; set: (n: number) => void; label: string; presets?: readonly number[]; max?: number }) => {
  const wheel = useRef(0)
  const step = (d: number) => set(Math.min(max, Math.max(1, d > 0 ? (value < 5 ? value + 1 : Math.floor(value / 5) * 5 + 5) : value <= 5 ? value - 1 : Math.ceil(value / 5) * 5 - 5)))
  return <div className="picker" role="group" aria-label={label}>
    <div className="row pickrow" onWheel={e => { wheel.current += e.deltaY; if (Math.abs(wheel.current) > 30) { step(-Math.sign(wheel.current)); wheel.current = 0 } }}>
      <Btn aria-label="Shorter" onClick={() => step(-1)}>−</Btn><div className="picknum"><NumInput label={`${label}, minutes`} min={1} max={max} value={value} set={set} /><span className="soft small">{value >= 60 ? duration(value) : 'minutes'}</span></div><Btn aria-label="Longer" onClick={() => step(1)}>+</Btn></div>
    <div className="row wrap chips">{presets.map(p => <button key={p} type="button" className="b sm" aria-pressed={p === value} onClick={() => set(p)}>{p}</button>)}</div>
  </div>
}

/** The Focus button with its length beside it. The last length you chose is remembered. */
export const FocusButton = ({ taskId, hot }: { taskId: string | null; hot?: boolean }) => {
  const s = useState$(), n = s.settings.focusMinutes, [open, setOpen] = useState(false)
  return <span className="split-btn" onKeyDown={e => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false) } }}>
    <Btn k={hot ? 'hot' : ''} icon="timer" onClick={() => { setOpen(false); void act({ type: 'focus.start', kind: 'focus', minutes: n, taskId }) }}>Focus {n >= 60 ? duration(n) : `${n} min`}</Btn><Btn k={hot ? 'hot' : ''} icon="gear" aria-label="Change the length" title="Change the length" aria-expanded={open} onClick={() => setOpen(!open)} />
    {open && <div className="float pop"><LengthPicker label="Focus" value={n} set={focusMinutes => void act({ type: 'settings.patch', patch: { focusMinutes } })} /><Btn k="hot" onClick={() => { setOpen(false); void act({ type: 'focus.start', kind: 'focus', minutes: n, taskId }) }}>Start</Btn></div>}
  </span>
}
export const Adjust = () => <span className="row" style={{ gap: 4 }}><Btn k="sm" aria-label="5 minutes less" onClick={() => void act({ type: 'focus.adjust', minutes: -5 })}>−5</Btn><Btn k="sm" aria-label="5 minutes more" onClick={() => void act({ type: 'focus.adjust', minutes: 5 })}>+5</Btn></span>
