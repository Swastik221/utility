import { useState } from 'react'
import { calculate } from '@shared/calc'
import { activeTask, focusLeft } from '@shared/schedule'
import type { Note, Shot } from '@shared/schema'
import { addDays, dayKey, shortDate, weekday } from '@shared/time'
import { act, command, uid, useDraft, useNow, useState$, eager } from '../ui/bridge'
import { Btn, Field, Head, Icon, Modal, NumInput, Seg, Tags, Toggle } from '../ui/kit'
import { Adjust, LengthPicker } from '../ui/Timer'
import { mmss } from './Today'
import { media } from '../ui/media'

const when = (t: number) => { const d = new Date(t), k = dayKey(d); return k === dayKey(Date.now()) ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : shortDate(k) }

const ShotSheet = ({ x, close }: { x: Shot; close: () => void }) => {
  const s = useState$()
  const [name, setName] = useDraft(x.name, v => { if (v.trim()) void act({ type: 'shot.patch', id: x.id, patch: { name: v.trim() } }) })
  const [note, setNote] = useDraft(x.note, v => void act({ type: 'shot.patch', id: x.id, patch: { note: v } }))
  const [sure, setSure] = useState(false)
  return <Modal wide title={s.platform === 'android' ? 'Picture' : 'Screenshot'} close={close}><div className="col">
    <img className="bigshot" src={media('shots', x.file)} alt={x.name} />
    <div className="row wrap">{s.platform !== 'android' && <Btn k="hot" icon="copy" onClick={() => void command({ type: 'shot.copy', id: x.id })}>Copy</Btn>}<Btn icon="save" onClick={() => void command({ type: 'shot.export', id: x.id })}>Save as</Btn><Btn icon="pin" aria-pressed={x.pinned} onClick={() => void act({ type: 'shot.patch', id: x.id, patch: { pinned: !x.pinned } })}>Pin</Btn><span className="grow" />{sure ? <><span className="small">Delete for good?</span><Btn k="danger" onClick={() => { void act({ type: 'shot.remove', id: x.id }, 'Deleted.'); close() }}>Delete</Btn><Btn onClick={() => setSure(false)}>Keep</Btn></> : <Btn k="danger bare" icon="trash" onClick={() => setSure(true)}>Delete</Btn>}</div>
    <Field label="Name"><input maxLength={120} value={name} onChange={e => setName(e.target.value)} /></Field>
    <Field label="Task"><select value={x.taskId ?? ''} onChange={e => void act({ type: 'shot.patch', id: x.id, patch: { taskId: e.target.value || null } })}><option value="">Not attached</option>{s.tasks.filter(t => !t.doneAt || t.id === x.taskId).slice(0, 200).map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</select></Field>
    <Field label="Note"><textarea rows={2} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} /></Field><Tags value={x.tags} set={tags => void act({ type: 'shot.patch', id: x.id, patch: { tags } })} />
    <p className="small soft num">{x.width} × {x.height}, {when(x.createdAt)}</p>
  </div></Modal>
}
const Shots = () => {
  const s = useState$()
  const [q, setQ] = useState(''), [open, setOpen] = useState<string | null>(null)
  const f = q.trim().toLowerCase(), x = s.shots.find(y => y.id === open)
  const list = s.shots.filter(y => !f || `${y.name} ${y.note} ${y.tags.join(' ')} ${s.tasks.find(t => t.id === y.taskId)?.title ?? ''}`.toLowerCase().includes(f)).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt)
  const key = s.settings.shortcuts.screenshot, phone = s.platform === 'android'
  return <><div className="row wrap">{phone ? <Btn k="hot" icon="plus" onClick={() => void command({ type: 'capture', mode: 'screen' })}>Add a picture</Btn> : <><Btn k="hot" icon="camera" onClick={() => void command({ type: 'capture', mode: 'area' })}>Part of the screen</Btn><Btn onClick={() => void command({ type: 'capture', mode: 'window' })}>A window</Btn><Btn onClick={() => void command({ type: 'capture', mode: 'screen' })}>Whole screen</Btn></>}{s.platform === 'mac' && <Btn k="bare sm" onClick={() => void command({ type: 'screen.permission' })}>Screen permission</Btn>}<span className="grow" />{s.shots.length > 0 && <input type="search" aria-label={phone ? 'Search pictures' : 'Search screenshots'} placeholder="Search names, tags, tasks" style={{ width: 230 }} value={q} onChange={e => setQ(e.target.value)} />}</div>
    {list.length ? <div className="shots">{list.slice(0, 300).map(y => <button key={y.id} type="button" onClick={() => setOpen(y.id)}><img src={media('shots', y.file)} alt="" loading="lazy" /><span className="row"><span className="cut grow">{y.name}</span>{y.pinned && <Icon n="pin" size={13} />}<span className="small soft num">{when(y.createdAt)}</span></span></button>)}</div> : <p className="empty">{f ? 'Nothing matches.' : phone ? 'Take a screenshot anywhere, tap Share, and choose Stoic. It lands here, attached to the task you are on.' : `Screenshots you take are copied, saved here and attached to the task you are on.${key ? ` Try it from any app with ${keyLabel(key, s.platform)}.` : ''}`}</p>}
    {x && <ShotSheet key={x.id} x={x} close={() => setOpen(null)} />}</>
}
export const keyLabel = (k: string, platform: string) => k.split('+').map(p => (p === 'CommandOrControl' ? (platform === 'mac' ? '⌘' : 'Ctrl') : p === 'Shift' ? (platform === 'mac' ? '⇧' : 'Shift') : p === 'Alt' ? (platform === 'mac' ? '⌥' : 'Alt') : p)).join(platform === 'mac' ? ' ' : '+')

const NoteCard = ({ n }: { n: Note }) => {
  const s = useState$()
  const [t, set, forget] = useDraft(n.text, text => void act({ type: 'note.save', note: { ...n, text } }))
  return <div className="card notec"><textarea aria-label="Note" maxLength={20_000} rows={Math.min(12, Math.max(3, t.split('\n').length + 1))} value={t} onChange={e => set(e.target.value)} /><div className="row"><span className="small soft cut grow">{s.tasks.find(x => x.id === n.taskId)?.title ?? when(n.updatedAt)}</span><Btn k="bare sm" icon="copy" aria-label="Copy note" onClick={() => void command({ type: 'text.copy', text: t })} /><Btn k="bare sm" icon="pin" aria-label="Pin note" aria-pressed={n.pinned} onClick={() => void act({ type: 'note.save', note: { ...n, text: t, pinned: !n.pinned } })} /><Btn k="bare sm" icon="trash" aria-label="Delete note" onClick={() => { forget(); void act({ type: 'note.remove', id: n.id }, 'Note deleted.') }} /></div></div>
}
const Notes = () => {
  const s = useState$()
  const [t, set] = useState(''), [q, setQ] = useState('')
  const f = q.trim().toLowerCase(), list = s.notes.filter(n => !f || n.text.toLowerCase().includes(f)).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt)
  const add = () => { if (!t.trim()) return; const now = Date.now(); void act({ type: 'note.save', note: { id: uid(), text: t.trim(), pinned: false, taskId: null, createdAt: now, updatedAt: now } }); set('') }
  return <><form className="col" onSubmit={e => { e.preventDefault(); add() }}><textarea aria-label="New note" rows={3} maxLength={20_000} placeholder="Get it out of your head" value={t} onChange={e => set(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); add() } }} /><div className="row between"><Btn k="hot" type="submit">Save note</Btn>{s.notes.length > 3 && <input type="search" aria-label="Search notes" placeholder="Search notes" style={{ width: 230 }} value={q} onChange={e => setQ(e.target.value)} />}</div></form>
    <div className="cards">{list.slice(0, 200).map(n => <NoteCard key={n.id} n={n} />)}</div>{!list.length && <p className="empty">{f ? 'Nothing matches.' : 'Notes you save here, or tell your mascot, collect below.'}</p>}</>
}
const Clips = () => {
  const s = useState$(), c = s.settings.clipboard
  const [q, setQ] = useState('')
  const f = q.trim().toLowerCase(), list = s.clips.filter(x => !f || x.text.toLowerCase().includes(f)).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at - a.at)
  return <><Toggle label="Remember what I copy" hint="Text only, encrypted on this computer. Passwords, card numbers and keys are skipped." on={c.enabled} set={enabled => void act({ type: 'settings.patch', patch: { clipboard: { ...c, enabled } } })} />
    {(c.enabled || s.clips.length > 0) && <div className="row wrap"><label className="row small">Forget after <span style={{ width: 70 }}><NumInput label="Days to keep" min={1} max={90} value={c.keepDays} set={keepDays => void act({ type: 'settings.patch', patch: { clipboard: { ...c, keepDays } } })} /></span> days</label><span className="grow" /><input type="search" aria-label="Search clipboard" placeholder="Search" style={{ width: 200 }} value={q} onChange={e => setQ(e.target.value)} /><Btn k="danger bare" onClick={() => void act({ type: 'clip.clear' }, 'Cleared. Pinned ones stay.')}>Clear</Btn></div>}
    <ul className="lines">{list.map(x => <li key={x.id}><button type="button" className="clipt" title="Copy again" onClick={() => void command({ type: 'clip.copy', id: x.id })}>{x.text.trim().slice(0, 300)}</button><span className="small soft num">{when(x.at)}</span><Btn k="bare sm" icon="pin" aria-label="Pin" aria-pressed={x.pinned} onClick={() => void act({ type: 'clip.pin', id: x.id, pinned: !x.pinned })} /><Btn k="bare sm" icon="x" aria-label="Forget this" onClick={() => void act({ type: 'clip.remove', id: x.id })} /></li>)}</ul>
    {!list.length && c.enabled && <p className="empty">{f ? 'Nothing matches.' : 'Copy something in any app and it appears here.'}</p>}</>
}
const Focus = () => {
  const s = useState$(), now = useNow(500), f = s.focus, set = s.settings, today = dayKey(now)
  const days = Array.from({ length: 7 }, (_, i) => { const k = addDays(today, i - 6); return { k, m: s.focusLog.filter(x => x.day === k).reduce((n, x) => n + x.minutes, 0) } }), max = Math.max(1, ...days.map(d => d.m))
  const t = activeTask(s)
  return <div className="cards"><section className="card col" style={{ alignItems: 'flex-start', gap: 16 }}>
      {f ? <><div className="clockside" style={{ alignItems: 'flex-start' }}><p className="huge num" role="timer">{mmss(focusLeft(f, now))}</p><Adjust /></div><p className="soft">{f.kind === 'break' ? 'Break' : (s.tasks.find(x => x.id === f.taskId)?.title ?? 'Focus')}</p><div className="row wrap"><Btn k="hot" icon={f.pausedAt ? 'play' : 'pause'} onClick={() => void act({ type: f.pausedAt ? 'focus.resume' : 'focus.pause' })}>{f.pausedAt ? 'Resume' : 'Pause'}</Btn><Btn icon="stop" onClick={() => void act({ type: 'focus.stop' })}>End</Btn></div></>
        : <><h2>How long?</h2><LengthPicker label="Focus" value={set.focusMinutes} set={focusMinutes => void act({ type: 'settings.patch', patch: { focusMinutes } })} /><p className="soft">{t ? `On "${t.title}"` : 'No task needed. Just start.'}</p><Btn k="hot lg" icon="play" onClick={() => void act({ type: 'focus.start', kind: 'focus', minutes: set.focusMinutes, taskId: t?.id ?? null })}>Start</Btn></>}</section>
    <section className="card col" style={{ alignItems: 'flex-start', gap: 16 }}><h2>Break</h2><LengthPicker label="Break" max={120} presets={[3, 5, 10, 15, 20, 30]} value={set.breakMinutes} set={breakMinutes => void act({ type: 'settings.patch', patch: { breakMinutes } })} /><Btn icon="cup" onClick={() => void act({ type: 'focus.start', kind: 'break', minutes: set.breakMinutes, taskId: null })}>Take a break</Btn></section>
    <section className="card"><h2>Focused minutes, last 7 days</h2><div className="bars" role="img" aria-label={days.map(d => `${shortDate(d.k)}: ${d.m} minutes`).join(', ')}>{days.map(d => <div key={d.k}><span className="small num">{d.m || ''}</span><i style={{ height: `${(d.m / max) * 100}%` }} /><span className="small soft">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][weekday(d.k)]}</span></div>)}</div></section></div>
}
const Calc = () => {
  const [t, set] = useState(''), [past, setPast] = useState<Array<{ q: string; r: string }>>([])
  const r = calculate(t), out = r === null ? null : r.toLocaleString('en-US', { maximumFractionDigits: 8 })
  return <div className="col" style={{ maxWidth: 520 }}><form onSubmit={e => { e.preventDefault(); if (out) { setPast([{ q: t, r: out }, ...past].slice(0, 30)); void command({ type: 'text.copy', text: String(r) }) } }}><input className="bigin" aria-label="Calculate" autoFocus={eager} maxLength={200} placeholder="18% of 2,400, or 5 ft to cm" value={t} onChange={e => set(e.target.value)} /></form>
    <p className="huge num sel" aria-live="polite">{out ?? (t.trim() ? '…' : '0')}</p><p className="small soft">Press Enter to copy the result.</p>
    <ul className="lines">{past.map((p, i) => <li key={i}><button type="button" className="clipt" onClick={() => set(p.q)}>{p.q}</button><strong className="num">{p.r}</strong></li>)}</ul></div>
}
export type Tab = 'shots' | 'notes' | 'focus' | 'clips' | 'calc'
export const Utilities = ({ first }: { go?: unknown; first?: Tab }) => {
  const phone = useState$().platform === 'android'
  const [tab, set] = useState<Tab>(first ?? (phone ? 'focus' : 'shots'))
  return <div className="page"><Head title="Utilities"><Seg label="Tool" value={tab} set={set} options={phone ? [['focus', 'Focus'], ['notes', 'Notes'], ['shots', 'Pictures'], ['calc', 'Calculator']] : [['shots', 'Screenshots'], ['notes', 'Notes'], ['focus', 'Focus'], ['clips', 'Clipboard'], ['calc', 'Calculator']]} /></Head>{{ shots: <Shots />, notes: <Notes />, focus: <Focus />, clips: <Clips />, calc: <Calc /> }[tab]}</div>
}
