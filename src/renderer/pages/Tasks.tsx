import { useState } from 'react'
import { parseTask } from '@shared/assistant'
import { inOrder, leftovers } from '@shared/schedule'
import type { Task } from '@shared/schema'
import { addDays, clock, dayKey, duration, shortDate } from '@shared/time'
import { act, bridge, command, uid, useDraft, useNow, useState$, eager } from '../ui/bridge'
import { burst } from '../ui/burst'
import { Btn, Field, Head, Icon, Modal, NumInput, Seg, TimeInput, Toggle } from '../ui/kit'
import { media } from '../ui/media'

export const dayName = (day: string | null, today: string): string => (day === null ? 'Someday' : day === today ? 'Today' : day === addDays(today, 1) ? 'Tomorrow' : day === addDays(today, -1) ? 'Yesterday' : shortDate(day))

export const TaskSheet = ({ id, close }: { id: string; close: () => void }) => {
  const t = useState$().tasks.find(x => x.id === id)
  return t ? <Sheet t={t} close={close} /> : null
}
const Sheet = ({ t, close }: { t: Task; close: () => void }) => {
  const s = useState$()
  const put = (patch: Partial<Omit<Task, 'id' | 'createdAt' | 'startedAt' | 'doneAt'>>) => void act({ type: 'task.patch', id: t.id, patch })
  const [title, setTitle] = useDraft(t.title, v => { if (v.trim()) put({ title: v.trim() }) })
  const [step, setStep] = useDraft(t.firstStep, v => put({ firstStep: v }))
  const [notes, setNotes] = useDraft(t.notes, v => put({ notes: v }))
  const [item, setItem] = useState('')
  const shots = s.shots.filter(x => x.taskId === t.id)
  const links = [...new Set(notes.match(/https:\/\/[^\s<>"')]+/g) ?? [])].slice(0, 5)
  return <Modal title="Task" close={close}><div className="col sheetin">
    <input aria-label="Task name" className="bigin" maxLength={200} value={title} onChange={e => setTitle(e.target.value)} />
    <div className="row wrap">{t.doneAt ? <Btn onClick={() => void act({ type: 'task.done', id: t.id, done: false })}>Not done yet</Btn> : <><Btn k="hot" icon="check" onClick={() => { void act({ type: 'task.done', id: t.id, done: true }, 'Done.'); close() }}>Done</Btn>{t.startedAt ? <Btn icon="stop" onClick={() => void act({ type: 'task.stop' })}>Stop</Btn> : <><Btn icon="play" onClick={() => { void act({ type: 'task.start', id: t.id }); close() }}>Start</Btn><Btn onClick={() => { void act({ type: 'focus.start', kind: 'tiny', minutes: 2, taskId: t.id }); close() }}>Just 2 minutes</Btn></>}</>}</div>
    <Field label="Smallest first step"><input maxLength={200} placeholder="Open the file and write one sentence" value={step} onChange={e => setStep(e.target.value)} /></Field>
    <div className="four"><Field label="Day"><input type="date" value={t.day ?? ''} onChange={e => put({ day: e.target.value || null })} /></Field><Field label="Time"><TimeInput optional label="Time" value={t.start} set={start => put({ start })} /></Field><Field label="Minutes"><NumInput label="Minutes" min={1} max={1440} step={5} value={t.minutes} set={minutes => put({ minutes })} /></Field><Field label="Deadline"><input type="date" value={t.due ?? ''} onChange={e => put({ due: e.target.value || null })} /></Field></div>
    <div className="row wrap" style={{ gap: 16 }}><Seg label="Priority" value={t.priority} set={priority => put({ priority })} options={[['low', 'Low'], ['normal', 'Normal'], ['high', 'High']]} /><Seg label="Repeat" value={t.repeat} set={repeat => put({ repeat })} options={[['none', 'Once'], ['daily', 'Daily'], ['weekdays', 'Weekdays'], ['weekly', 'Weekly']]} /></div>
    <Toggle label="One of today's top three" on={t.top} set={top => put({ top })} />
    <div className="col"><span className="small soft">Checklist</span>{t.checklist.map(c => <div key={c.id} className="row"><input type="checkbox" className="ck" aria-label={c.text} checked={c.done} onChange={e => put({ checklist: t.checklist.map(x => (x.id === c.id ? { ...x, done: e.target.checked } : x)) })} /><span className="grow" style={{ textDecoration: c.done ? 'line-through' : undefined }}>{c.text}</span><Btn k="bare sm" icon="x" aria-label={`Remove ${c.text}`} onClick={() => put({ checklist: t.checklist.filter(x => x.id !== c.id) })} /></div>)}
      <form onSubmit={e => { e.preventDefault(); if (item.trim() && t.checklist.length < 100) put({ checklist: [...t.checklist, { id: uid(), text: item.trim().slice(0, 200), done: false }] }); setItem('') }}><input aria-label="Add to checklist" placeholder="Add a step" maxLength={200} value={item} onChange={e => setItem(e.target.value)} /></form></div>
    <Field label="Notes"><textarea rows={4} maxLength={20_000} value={notes} onChange={e => setNotes(e.target.value)} /></Field>
    {links.map(l => <div key={l} className="row small"><Icon n="link" size={14} /><span className="cut grow sel">{l}</span><Btn k="sm" onClick={() => void command({ type: 'text.copy', text: l })}>Copy</Btn></div>)}
    {shots.length > 0 && <div className="strip">{shots.map(x => <img key={x.id} src={media('shots', x.file)} alt={x.name} loading="lazy" />)}</div>}
    <div className="row between"><Btn k="danger bare" icon="trash" onClick={() => { void act({ type: 'task.remove', id: t.id }, 'Task removed.'); close() }}>Remove</Btn><Btn onClick={close}>Close</Btn></div>
  </div></Modal>
}

type View = 'today' | 'next' | 'someday' | 'done'
export const Tasks = () => {
  const s = useState$(), now = useNow(30_000), today = dayKey(now), h = s.settings.hour12
  const [view, setView] = useState<View>('today'), [text, setText] = useState(''), [open, setOpen] = useState<string | null>(null)
  const p = text.trim() ? parseTask(text, now) : null
  const old = leftovers(s, today)
  const list = view === 'today' ? inOrder(s.tasks.filter(t => t.day === today && !t.doneAt)) : view === 'next' ? s.tasks.filter(t => !t.doneAt && t.day !== null && t.day > today).sort((a, b) => a.day!.localeCompare(b.day!) || (a.start ?? 9999) - (b.start ?? 9999)) : view === 'someday' ? inOrder(s.tasks.filter(t => !t.doneAt && t.day === null)) : s.tasks.filter(t => t.doneAt).sort((a, b) => b.doneAt! - a.doneAt!).slice(0, 200)
  const add = async () => {
    if (!p?.title) return
    const day = p.day ?? (view === 'someday' ? null : view === 'next' ? addDays(today, 1) : today)
    const r = await bridge.act({ type: 'task.add', task: { title: p.title, minutes: p.minutes ?? 30, day, start: p.start, ...(p.priority && { priority: p.priority }), ...(p.repeat && { repeat: p.repeat }) } })
    if (r.ok) setText('')
  }
  const Row = ({ t }: { t: Task }) => <li data-done={!!t.doneAt || undefined}><input type="checkbox" className="ck" aria-label={`Done: ${t.title}`} checked={!!t.doneAt} onChange={e => { if (e.target.checked) { const b = e.target.getBoundingClientRect(); burst(b.x + b.width / 2, b.y + b.height / 2) } void act({ type: 'task.done', id: t.id, done: e.target.checked }, e.target.checked ? 'Done.' : undefined) }} /><button type="button" className="tt cut" onClick={() => setOpen(t.id)}>{t.title}</button>
    {t.priority === 'high' && !t.doneAt && <span className="tag hotag">High</span>}{t.due && !t.doneAt && <span className="tag" data-late={t.due < today || undefined}>Due {dayName(t.due, today)}</span>}{t.repeat !== 'none' && <Icon n="refresh" size={13} />}{t.checklist.length > 0 && <span className="soft small num">{t.checklist.filter(c => c.done).length}/{t.checklist.length}</span>}
    <span className="soft small num">{view === 'today' ? '' : `${dayName(t.day, today)} `}{t.start !== null ? clock(t.start, h) : duration(t.minutes)}</span>
    {!t.doneAt && (t.day === today ? <Btn k="bare sm" onClick={() => void act({ type: 'task.patch', id: t.id, patch: { day: addDays(today, 1) } }, 'Moved to tomorrow.')}>Tomorrow</Btn> : <Btn k="bare sm" onClick={() => void act({ type: 'task.patch', id: t.id, patch: { day: today } }, 'Moved to today.')}>Today</Btn>)}</li>
  return <div className="page">
    <Head title="Tasks"><Seg label="Show" value={view} set={setView} options={[['today', 'Today'], ['next', 'Coming up'], ['someday', 'Someday'], ['done', 'Done']]} /></Head>
    <form className="askbar" onSubmit={e => { e.preventDefault(); void add() }}><Icon n="plus" /><input aria-label="Add a task" maxLength={300} autoFocus={eager} placeholder="Read chapter 3 tomorrow at 4 for 45 min" value={text} onChange={e => setText(e.target.value)} />{p && <Btn k="hot sm" type="submit">Add</Btn>}</form>
    {p && <p className="row wrap small" aria-live="polite"><span className="soft">Adds</span><strong>{p.title || 'a task'}</strong><span className="tag">{dayName(p.day ?? (view === 'someday' ? null : view === 'next' ? addDays(today, 1) : today), today)}{p.start !== null ? ` at ${clock(p.start, h)}` : ''}</span><span className="tag">{duration(p.minutes ?? 30)}</span>{p.repeat && p.repeat !== 'none' && <span className="tag">{p.repeat}</span>}{p.priority && <span className="tag">{p.priority}</span>}</p>}
    {view === 'today' && old.length > 0 && <section><div className="row between"><h2>Left from before</h2><Btn k="sm" onClick={() => void act({ type: 'day.carry', ids: null }, 'Moved to today.')}>Bring all to today</Btn></div><ul className="tasks">{old.map(t => <Row key={t.id} t={t} />)}</ul></section>}
    <ul className="tasks roomy">{list.map(t => <Row key={t.id} t={t} />)}</ul>
    {!list.length && <p className="empty">{{ today: 'Nothing for today. Add one thing, and make it small.', next: 'Nothing planned ahead yet.', someday: 'Ideas without a date live here, so they stop taking up space in your head.', done: 'Finished tasks collect here.' }[view]}</p>}
    {open && <TaskSheet id={open} close={() => setOpen(null)} />}
  </div>
}
