import { useEffect, useMemo, useRef, useState, type PointerEvent as PE } from 'react'
import { blocksFor, clashes, inOrder, tasksFor, timeline, type Item } from '@shared/schedule'
import { BLOCK_KINDS, type Block, type BlockKind, type RoutineBlock } from '@shared/schema'
import { addDays, clock, dayKey, duration, longDate, minutesOf, weekday } from '@shared/time'
import { act, command, uid, useNow, useState$ } from '../ui/bridge'
import { Btn, Days, Field, Head, Modal, NumInput, Seg, TimeInput, Toggle } from '../ui/kit'
import { TaskSheet } from './Tasks'

const PX = 1.3
const SNAP = 5
const snap = (n: number) => Math.round(n / SNAP) * SNAP
export const KIND_NAMES: Record<BlockKind, string> = { work: 'Work', study: 'Study', meal: 'Meal', workout: 'Workout', break: 'Break', personal: 'Personal', journal: 'Journal', sleep: 'Sleep' }

/** Splits overlapping items into columns so nothing hides anything else. */
export const columns = (items: Item[]): Map<string, { col: number; of: number }> => {
  const out = new Map<string, { col: number; of: number }>()
  let group: Item[] = [], end = -1
  const flush = () => {
    const ends: number[] = []
    const at = group.map(i => { let c = ends.findIndex(e => e <= i.start); if (c < 0) c = ends.length; ends[c] = Math.max(i.end, i.start + 15); return c })
    group.forEach((i, k) => out.set(i.id, { col: at[k]!, of: ends.length }))
    group = []
  }
  for (const i of [...items].sort((a, b) => a.start - b.start)) { if (i.start >= end) { flush(); end = -1 } group.push(i); end = Math.max(end, i.end, i.start + 15) }
  flush()
  return out
}

type Edit = { block: Block | RoutineBlock; isNew: boolean }
const BlockForm = ({ edit, routine, save, remove, close }: { edit: Edit; routine: boolean; save: (b: Block | RoutineBlock) => void; remove: () => void; close: () => void }) => {
  const [b, set] = useState(edit.block)
  const put = (p: Partial<RoutineBlock>) => set({ ...b, ...p } as Block)
  return <Modal title={edit.isNew ? 'New block' : 'Edit block'} close={close}><form className="col" onSubmit={e => { e.preventDefault(); if (b.title.trim()) save({ ...b, title: b.title.trim() }) }}>
    <Field label="Name"><input autoFocus required maxLength={120} value={b.title} onChange={e => put({ title: e.target.value })} /></Field>
    <div className="row" style={{ gap: 12 }}><Field label="Type"><select value={b.kind} onChange={e => put({ kind: e.target.value as BlockKind })}>{BLOCK_KINDS.map(k => <option key={k} value={k}>{KIND_NAMES[k]}</option>)}</select></Field><Field label="Starts"><TimeInput label="Starts" value={b.start} set={v => put({ start: v ?? b.start })} /></Field><Field label="Minutes"><NumInput label="Minutes" min={5} max={1440} step={5} value={b.length} set={length => put({ length })} /></Field></div>
    {'days' in b && <Field label="On these days"><Days value={b.days} set={days => put({ days })} /></Field>}
    <Toggle label="Can move" hint="When the day changes, this block may shift to make room. Meals and meetings usually should not." on={b.flexible} set={flexible => put({ flexible })} />
    <div className="row between"><span>{!edit.isNew && <Btn k="danger" onClick={remove}>Remove</Btn>}</span><Btn k="hot" type="submit">{edit.isNew ? 'Add' : 'Save'}</Btn></div>
    {!routine && <p className="small soft">This changes only this day. To change every week, use Weekly routine.</p>}
  </form></Modal>
}

export const Planner = () => {
  const s = useState$(), h = s.settings.hour12, now = useNow(15_000), today = dayKey(now)
  const [day, setDay] = useState(today), [mode, setMode] = useState<'day' | 'routine'>('day'), [wd, setWd] = useState(weekday(today))
  const [edit, setEdit] = useState<Edit | null>(null), [task, setTask] = useState<string | null>(null)
  const [drag, setDrag] = useState<{ id: string; start: number; end: number } | null>(null)
  const from = useRef<{ y: number; item: Item; size: boolean; moved: boolean; held: boolean } | null>(null), hold = useRef<ReturnType<typeof setTimeout>>(undefined)
  const grid = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null)
  const routine = mode === 'routine', phone = s.platform === 'android'
  // While a block is being dragged by touch, the page underneath must stay still
  useEffect(() => { const g = grid.current!, f = (e: TouchEvent) => { if (from.current?.held) e.preventDefault() }; g.addEventListener('touchmove', f, { passive: false }); return () => g.removeEventListener('touchmove', f) }, [])
  const items = useMemo(() => routine
    ? s.routine.filter(b => b.days.includes(wd)).map((b): Item => ({ id: b.id, type: 'block', kind: b.kind, title: b.title, start: b.start, end: b.start + b.length, fixed: !b.flexible, done: false }))
    : timeline(s, day), [s, day, routine, wd])
  const view = drag ? items.map(i => (i.id === drag.id ? { ...i, start: drag.start, end: drag.end } : i)) : items
  const cols = columns(view), bad = new Set(routine ? [] : clashes(items).map(([, t]) => t.id))
  const loose = inOrder(tasksFor(s, day).filter(t => t.start === null && !t.doneAt))
  const allDay = s.meetings.filter(m => m.allDay && m.start <= new Date(`${day}T12:00`).getTime() && m.end >= new Date(`${day}T12:00`).getTime())
  useEffect(() => { if (box.current) box.current.scrollTop = Math.max(0, (routine || day !== today ? (items[0]?.start ?? 420) - 30 : minutesOf(Date.now()) - 120) * PX) }, [day, mode, wd])

  const was = useRef(today)
  useEffect(() => { if (was.current !== today) { if (day === was.current) setDay(today); was.current = today } }, [today, day])

  const write = (i: Item, start: number, end: number) => {
    if (i.type === 'task') return void act({ type: 'task.patch', id: i.id, patch: { start, minutes: end - start } })
    if (routine) { const b = s.routine.find(x => x.id === i.id); if (b) void act({ type: 'routine.save', block: { ...b, start, length: end - start } }); return }
    const b = blocksFor(s, day).find(x => x.id === i.id)
    if (b) void act({ type: 'block.save', day, block: { ...b, start, length: end - start } })
  }
  const place = ({ item, size }: { item: Item; size: boolean }, dy: number) => {
    const d = snap(dy / PX), len = item.end - item.start
    if (size) return { id: item.id, start: item.start, end: Math.min(1440, Math.max(item.start + SNAP, snap(item.end + d))) }
    const start = Math.min(1435, Math.max(0, item.start + d))
    return { id: item.id, start, end: start + len }
  }
  const down = (e: PE, item: Item, size: boolean) => { if (item.type === 'meeting' || e.button !== 0) return; e.stopPropagation(); const el = e.currentTarget as HTMLElement, id = e.pointerId; from.current = { y: e.clientY, item, size, moved: false, held: e.pointerType !== 'touch' }; if (e.pointerType === 'touch') { clearTimeout(hold.current); hold.current = setTimeout(() => { const f = from.current; if (!f) return; f.held = true; el.setPointerCapture(id); navigator.vibrate?.(12); setDrag({ id: item.id, start: item.start, end: item.end }) }, 320) } else el.setPointerCapture(id) }
  const move = (e: PE) => { const f = from.current; if (!f) return; if (!f.held) { if (Math.abs(e.clientY - f.y) > 10) { clearTimeout(hold.current); from.current = null } return } if (Math.abs(e.clientY - f.y) > 3) f.moved = true; if (f.moved) setDrag(place(f, e.clientY - f.y)) }
  const up = (e: PE) => { clearTimeout(hold.current); const f = from.current; from.current = null; if (!f) return; setDrag(null); if (f.moved) { const p = place(f, e.clientY - f.y); if (p.start !== f.item.start || p.end !== f.item.end) write(f.item, p.start, p.end) } else openItem(f.item) }
  const openItem = (i: Item) => {
    if (i.type === 'task') return setTask(i.id)
    if (i.type === 'meeting') return
    const b = routine ? s.routine.find(x => x.id === i.id) : blocksFor(s, day).find(x => x.id === i.id)
    if (b) setEdit({ block: b, isNew: false })
  }
  const add = (start: number) => setEdit({ isNew: true, block: { id: uid(), title: '', kind: 'work', start: Math.min(1410, Math.max(0, start)), length: 60, flexible: true, ...(routine && { days: [wd] }) } as Block })
  const key = (e: React.KeyboardEvent, i: Item) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openItem(i) }
    if (i.type !== 'meeting' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); const d = (e.key === 'ArrowUp' ? -1 : 1) * SNAP; if (e.shiftKey) write(i, i.start, Math.max(i.start + SNAP, i.end + d)); else if (i.start + d >= 0 && i.start + d < 1440) write(i, i.start + d, i.end + d) }
  }
  return <div className="page tall">
    <Head title={routine ? 'Weekly routine' : day === today ? 'Today' : day === addDays(today, 1) ? 'Tomorrow' : longDate(day)} sub={routine ? 'The shape of a normal week. Changes here repeat.' : `${longDate(day)}${s.days[day] ? ', changed from your routine' : ''}`}>
      <Seg label="View" value={mode} set={setMode} options={[['day', 'Day'], ['routine', 'Weekly routine']]} />
      {routine ? <Seg label="Weekday" value={wd} set={setWd} options={[[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']]} /> : <><Btn icon="left" aria-label="Previous day" onClick={() => setDay(addDays(day, -1))} /><Btn onClick={() => setDay(today)}>Today</Btn><Btn icon="right" aria-label="Next day" onClick={() => setDay(addDays(day, 1))} /></>}
      <Btn k="hot" icon="plus" onClick={() => add(day === today && !routine ? snap(minutesOf(now) + 5) : 540)}>Block</Btn>
    </Head>
    <div className="plan">
      <div className="scroll sheet" ref={box}><div ref={grid} className="grid" style={{ height: 1440 * PX }} onDoubleClick={e => { if (e.target === grid.current) add(snap((e.clientY - grid.current!.getBoundingClientRect().top) / PX)) }} onDragOver={e => { if (!routine) e.preventDefault() }} onDrop={e => { const id = e.dataTransfer.getData('text/task'); if (!id || routine) return; e.preventDefault(); const at = snap((e.clientY - grid.current!.getBoundingClientRect().top) / PX); void act({ type: 'task.patch', id, patch: { start: Math.min(1435, Math.max(0, at)) } }) }}>
        {Array.from({ length: 24 }, (_, i) => <div key={i} className="hour" style={{ top: i * 60 * PX }}><span className="num">{clock(i * 60, h).replace(':00', '')}</span></div>)}
        {view.map(i => {
          const c = cols.get(i.id)!, tall = (Math.min(i.end, 1440) - i.start) * PX, m = i.type === 'meeting' ? s.meetings.find(x => x.id === i.id) : null
          return <div key={i.id} role="button" tabIndex={0} data-testid={`item-${i.type}`} className={`ev k-${i.kind}`} data-done={i.done || undefined} data-drag={drag?.id === i.id || undefined} data-bad={bad.has(i.id) || undefined} data-short={tall < 34 || undefined}
            aria-label={`${i.title}, ${clock(i.start, h)} to ${clock(i.end, h)}${i.type === 'meeting' ? ', meeting' : '. Arrow keys move it, Shift and arrows change its length'}`}
            style={{ top: i.start * PX, height: Math.max(15, tall - 2), left: `calc(58px + (100% - 66px) * ${c.col / c.of})`, width: `calc((100% - 66px) / ${c.of} - 3px)` }}
            onPointerDown={e => down(e, i, false)} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { clearTimeout(hold.current); from.current = null; setDrag(null) }} onContextMenu={e => { if (phone) e.preventDefault() }} onKeyDown={e => key(e, i)}>
            <span className="evt cut">{i.title}</span><span className="small num cut">{clock(i.start, h)} · {duration(i.end - i.start)}</span>
            {m?.link && <Btn k="sm" onPointerDown={e => e.stopPropagation()} onClick={() => void command({ type: 'meeting.join', id: m.id })}>Join</Btn>}
            {i.type !== 'meeting' && <i className="size" onPointerDown={e => down(e, i, true)} onPointerMove={move} onPointerUp={up} />}
          </div>
        })}
        {!routine && day === today && <div className="nowline" style={{ top: minutesOf(now) * PX }} aria-hidden />}
      </div></div>
      <aside className="col">{routine ? <p className="soft">{phone ? 'Hold a block, then drag to move it. Hold its lower edge to change its length. Double-tap an empty spot to add one.' : 'Drag blocks to move them, or drag the lower edge to resize. Double-click an empty spot to add one.'}</p> : <>
        {allDay.map(m => <p key={m.id} className="tag" style={{ alignSelf: 'flex-start' }}>{m.title}</p>)}
        <h2>Not scheduled</h2>
        {loose.length ? <ul className="tasks">{loose.map(t => <li key={t.id} draggable onDragStart={e => { e.dataTransfer.setData('text/task', t.id); e.dataTransfer.effectAllowed = 'move' }}><button type="button" className="tt cut" onClick={() => setTask(t.id)}>{t.title}</button><span className="soft small num">{duration(t.minutes)}</span></li>)}</ul> : <p className="empty small">{phone ? 'Tasks without a time appear here. Tap one to give it a time.' : 'Tasks without a time appear here. Drag one onto the day to give it a time.'}</p>}
        {loose.length > 0 && day === today && <Btn k="sm" onClick={() => void act({ type: 'day.replan' }, 'Fitted into the rest of your day.')}>Fit them in for me</Btn>}
        {bad.size > 0 && <p className="notice small">A task overlaps a meeting. Move one of them.</p>}
        {s.days[day] && <Btn k="bare sm" onClick={() => void act({ type: 'day.reset', day }, 'Back to your routine.')}>Reset this day to the routine</Btn>}
        {!s.calendar.connected && <p className="small soft">Meetings can show here too. Connect your calendar in Settings.</p>}
      </>}</aside>
    </div>
    {edit && <BlockForm edit={edit} routine={routine} close={() => setEdit(null)} remove={() => { void act(routine ? { type: 'routine.remove', id: edit.block.id } : { type: 'block.remove', day, id: edit.block.id }, 'Removed.'); setEdit(null) }} save={b => { void act('days' in b ? { type: 'routine.save', block: b } : { type: 'block.save', day, block: b }); setEdit(null) }} />}
    {task && <TaskSheet id={task} close={() => setTask(null)} />}
  </div>
}
