import { useEffect, useState } from 'react'
import { MUSCLES, type Session, type Workout } from '@shared/schema'
import { workoutFor } from '@shared/schedule'
import { addDays, dayKey, shortDate, weekday } from '@shared/time'
import { pick } from '@shared/voice'
import { history, records, setsDone, setsPlanned, summary, volume, weeks, weekStart } from '@shared/workout'
import { act, uid, useDraft, useNow, useState$ } from '../ui/bridge'
import { burst } from '../ui/burst'
import { Btn, Days, Field, Head, Icon, Modal, NumInput, Seg } from '../ui/kit'
import { mmss } from './Today'

const DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const fresh = (): Workout => ({ id: uid(), name: '', muscles: [], days: [], exercises: [{ id: uid(), name: '', sets: 3, reps: 10, weight: 0, rest: 90, notes: '' }] })

const Editor = ({ start, isNew, close }: { start: Workout; isNew: boolean; close: () => void }) => {
  const s = useState$()
  const [w, set] = useState(start)
  const ex = (i: number, p: Partial<Workout['exercises'][number]>) => set({ ...w, exercises: w.exercises.map((e, k) => (k === i ? { ...e, ...p } : e)) })
  const swap = (i: number, d: number) => { const l = [...w.exercises], j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j]!, l[i]!]; set({ ...w, exercises: l }) }
  return <Modal wide title={isNew ? 'New workout' : 'Edit workout'} close={close}><form className="col" onSubmit={e => { e.preventDefault(); const exercises = w.exercises.filter(x => x.name.trim()).map(x => ({ ...x, name: x.name.trim() })); if (w.name.trim()) void act({ type: 'workout.save', workout: { ...w, name: w.name.trim(), exercises } }).then(r => { if (r.ok) close() }) }}>
    <Field label="Name"><input required autoFocus maxLength={80} placeholder="Chest and triceps" value={w.name} onChange={e => set({ ...w, name: e.target.value })} /></Field>
    <div className="row wrap" style={{ gap: 20 }}><Field label="Days"><Days value={w.days} set={days => set({ ...w, days })} /></Field><div className="field"><span>Muscles</span><div className="row wrap" style={{ gap: 4 }}>{MUSCLES.map(m => <button key={m} type="button" className="b sm" aria-pressed={w.muscles.includes(m)} onClick={() => set({ ...w, muscles: w.muscles.includes(m) ? w.muscles.filter(x => x !== m) : [...w.muscles, m] })}>{m}</button>)}</div></div></div>
    <table className="tbl"><thead><tr><th>Exercise</th><th>Sets</th><th>Reps</th><th>{s.settings.units}</th><th>Rest, sec</th><th><span className="vh">Order</span></th></tr></thead><tbody>{w.exercises.map((e, i) => <tr key={e.id}>
      <td><input aria-label="Exercise" maxLength={80} value={e.name} onChange={v => ex(i, { name: v.target.value })} /></td><td><NumInput label="Sets" min={1} max={20} value={e.sets} set={sets => ex(i, { sets })} /></td><td><NumInput label="Reps" min={1} max={999} value={e.reps} set={reps => ex(i, { reps })} /></td><td><NumInput label="Weight" max={2000} step={0.5} value={e.weight} set={weight => ex(i, { weight })} /></td><td><NumInput label="Rest" max={1800} step={5} value={e.rest} set={rest => ex(i, { rest })} /></td>
      <td><div className="row" style={{ gap: 0 }}><Btn k="bare sm" icon="up" aria-label="Move up" onClick={() => swap(i, -1)} /><Btn k="bare sm" icon="x" aria-label={`Remove ${e.name || 'exercise'}`} onClick={() => set({ ...w, exercises: w.exercises.filter((_, k) => k !== i) })} /></div></td></tr>)}</tbody></table>
    <div><Btn k="sm" icon="plus" disabled={w.exercises.length >= 40} onClick={() => set({ ...w, exercises: [...w.exercises, { ...fresh().exercises[0]! }] })}>Exercise</Btn></div>
    <div className="row between"><span>{!isNew && <Btn k="danger" onClick={() => { void act({ type: 'workout.remove', id: w.id }, 'Workout removed.'); close() }}>Remove</Btn>}</span><Btn k="hot" type="submit">Save</Btn></div>
  </form></Modal>
}

const Logger = ({ ses }: { ses: Session }) => {
  const s = useState$(), now = useNow(250), u = s.settings.units
  const [d, set] = useDraft(ses, session => void act({ type: 'session.save', session }), 300)
  const [rest, setRest] = useState<number | null>(null)
  const w = s.workouts.find(x => x.id === ses.workoutId)
  const change = (e: number, i: number, p: Partial<Session['entries'][number]['sets'][number]>) => set({ ...d, entries: d.entries.map((x, a) => (a === e ? { ...x, sets: x.sets.map((y, b) => (b === i ? { ...y, ...p } : y)) } : x)) })
  const tick = (e: number, i: number, done: boolean) => { change(e, i, { done }); if (done) { const r = w?.exercises.find(x => x.name === d.entries[e]!.exercise)?.rest ?? 90; setRest(r ? Date.now() + r * 1000 : null) } }
  useEffect(() => { if (rest && now >= rest) setRest(null) }, [now, rest])
  const best = new Map(records(s.sessions).map(r => [r.exercise, r]))
  const finish = async (e: React.MouseEvent) => { burst(e.clientX, e.clientY, true); await act({ type: 'session.save', session: d }); await act({ type: 'session.finish', id: d.id }, pick(s.settings.theme, 'Logged. That is how it is done.', 'Logged. Great session.')) }
  return <section className="col" style={{ gap: 18 }}>
    <div className="hero"><div className="grow"><p className="soft small num">{setsDone(d)} of {setsPlanned(d)} sets{volume(d) ? `, ${volume(d).toLocaleString('en-US')} ${u} moved` : ''}</p><p className="herot">{d.name}</p></div>{rest && <div className="row"><span className="huge num" role="timer">{mmss(rest - now)}</span><Btn k="sm" onClick={() => setRest(null)}>Skip rest</Btn></div>}<Btn k="hot" icon="check" onClick={e => void finish(e)}>Finish</Btn></div>
    <div className="cards">{d.entries.map((e, a) => <div key={`${e.exercise}${a}`} className="card"><div className="row between"><h2>{e.exercise}</h2>{best.has(e.exercise) && <span className="small soft num">Best {best.get(e.exercise)!.weight} {u} × {best.get(e.exercise)!.reps}</span>}</div>
      <table className="tbl log"><thead><tr><th>Set</th><th>{u}</th><th>Reps</th><th>Done</th></tr></thead><tbody>{e.sets.map((x, b) => <tr key={b} data-done={x.done || undefined}><td className="num">{b + 1}</td><td><NumInput label={`${e.exercise} set ${b + 1} weight`} max={2000} step={0.5} value={x.weight} set={weight => change(a, b, { weight })} /></td><td><NumInput label={`${e.exercise} set ${b + 1} reps`} max={999} value={x.reps} set={reps => change(a, b, { reps })} /></td><td><input type="checkbox" className="ck" aria-label={`${e.exercise} set ${b + 1} done`} checked={x.done} onChange={v => tick(a, b, v.target.checked)} /></td></tr>)}</tbody></table>
      <Btn k="bare sm" icon="plus" disabled={e.sets.length >= 20} onClick={() => set({ ...d, entries: d.entries.map((x, k) => (k === a ? { ...x, sets: [...x.sets, { ...(x.sets.at(-1) ?? { reps: 10, weight: 0 }), done: false }] } : x)) })}>Set</Btn></div>)}</div>
    <div><Btn k="danger bare" onClick={() => void act({ type: 'session.remove', id: d.id }, 'Session discarded.')}>Discard this session</Btn></div>
  </section>
}

const Bars = ({ data, unit }: { data: Array<{ label: string; v: number }>; unit: string }) => { const max = Math.max(1, ...data.map(d => d.v)); return <div className="bars" role="img" aria-label={data.map(d => `${d.label}: ${d.v} ${unit}`).join(', ')}>{data.map((d, i) => <div key={d.label} title={`${d.label}: ${d.v.toLocaleString('en-US')} ${unit}`}><span className="small num">{d.v || ''}</span><i style={{ height: `${(d.v / max) * 100}%` }} /><span className="small soft">{i % 2 === data.length % 2 || data.length < 6 ? '\u00a0' : d.label}</span></div>)}</div> }
const Line = ({ pts, unit }: { pts: Array<{ day: string; top: number }>; unit: string }) => {
  const lo = Math.min(...pts.map(p => p.top)), hi = Math.max(...pts.map(p => p.top)), span = hi - lo || 1, X = (i: number) => (pts.length === 1 ? 50 : 3 + (i / (pts.length - 1)) * 94), Y = (v: number) => 88 - ((v - lo) / span) * 70
  return <div className="line" role="img" aria-label={`From ${pts[0]!.top} to ${pts.at(-1)!.top} ${unit} over ${pts.length} sessions`}><svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points={pts.map((p, i) => `${X(i)},${Y(p.top)}`).join(' ')} fill="none" stroke="var(--hot)" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>{pts.map((p, i) => <i key={i} style={{ left: `${X(i)}%`, top: `calc(var(--h) * ${Y(p.top) / 100})` }}>{(i === 0 || i === pts.length - 1) && <span className="small num">{p.top}</span>}</i>)}<div className="row between small soft"><span>{shortDate(pts[0]!.day)}</span><span>{shortDate(pts.at(-1)!.day)}</span></div></div>
}

const Progress = () => {
  const s = useState$(), today = dayKey(useNow(60_000)), u = s.settings.units
  const sum = summary(s.sessions, today), recs = records(s.sessions), names = [...new Set(s.sessions.filter(x => x.finishedAt).flatMap(x => x.entries.map(e => e.exercise)))]
  const [ex, setEx] = useState(recs[0]?.exercise ?? names[0] ?? '')
  const pts = history(s.sessions, ex), done = s.sessions.filter(x => x.finishedAt).sort((a, b) => b.startedAt - a.startedAt)
  if (!done.length) return <p className="empty">Finish your first workout and your progress shows up here: records, weekly volume and how each lift grows.</p>
  return <div className="col" style={{ gap: 22 }}>
    <dl className="stats"><div><dt>This week</dt><dd className="num">{sum.week}</dd></div><div><dt>This month</dt><dd className="num">{sum.month}</dd></div><div><dt>Volume this week</dt><dd className="num">{sum.weekVolume.toLocaleString('en-US')} <small>{u}</small></dd></div><div><dt>All time</dt><dd className="num">{sum.total}</dd></div></dl>
    <div className="cards"><section className="card"><h2>Workouts a week</h2><Bars unit="workouts" data={weeks(s.sessions, today).map(w => ({ label: shortDate(w.start), v: w.workouts }))} /></section>
      <section className="card"><div className="row between"><h2>Strength</h2><select aria-label="Exercise" style={{ width: 200 }} value={ex} onChange={e => setEx(e.target.value)}>{names.map(n => <option key={n}>{n}</option>)}</select></div>{pts.length ? <Line pts={pts} unit={u} /> : <p className="empty">No weights logged for this one yet.</p>}</section>
      <section className="card"><h2>Personal records</h2>{recs.length ? <ul className="lines">{recs.slice(0, 10).map(r => <li key={r.exercise}><span className="grow cut">{r.exercise}</span><strong className="num">{r.weight} {u} × {r.reps}</strong><span className="soft small num">{shortDate(r.day)}</span></li>)}</ul> : <p className="empty">Log a weight to set your first record.</p>}</section>
      <section className="card"><h2>History</h2><ul className="lines">{done.slice(0, 12).map(x => <li key={x.id}><span className="grow cut">{x.name}</span><span className="small soft num">{setsDone(x)} sets</span><span className="small soft num">{shortDate(x.day)}</span><Btn k="bare sm" icon="x" aria-label={`Remove ${x.name} on ${shortDate(x.day)}`} onClick={() => void act({ type: 'session.remove', id: x.id }, 'Removed from history.')} /></li>)}</ul></section></div>
  </div>
}

export const WorkoutPage = () => {
  const s = useState$(), today = dayKey(useNow(60_000)), v = s.settings.theme
  const [tab, setTab] = useState<'train' | 'progress'>('train'), [edit, setEdit] = useState<{ w: Workout; isNew: boolean } | null>(null)
  const live = s.sessions.find(x => !x.finishedAt), w = workoutFor(s, today), doneToday = s.sessions.find(x => x.day === today && x.finishedAt), mon = weekStart(today)
  return <div className="page">
    <Head title="Workout"><Seg label="View" value={tab} set={setTab} options={[['train', 'Train'], ['progress', 'Progress']]} /><Btn k={s.workouts.length ? '' : 'hot'} icon="plus" onClick={() => setEdit({ w: fresh(), isNew: true })}>New workout</Btn></Head>
    {tab === 'progress' ? <Progress /> : live ? <Logger key={live.id} ses={live} /> : <>
      <section className="hero"><div className="grow col"><p className="soft small">Today</p><p className="herot">{doneToday ? `${doneToday.name}, done` : w ? w.name : pick(v, 'Rest day. Earn tomorrow.', 'Rest day')}</p><p className="soft">{doneToday ? pick(v, 'Work logged. Eat, sleep, repeat.', 'Lovely. Your body is building on it now.') : w ? w.exercises.map(e => e.name).join(', ') : 'Rest is part of the plan. You can still start any workout below.'}</p></div>{w && !doneToday && <Btn k="hot lg" icon="play" onClick={() => void act({ type: 'session.start', workoutId: w.id })}>Start</Btn>}</section>
      <div className="week" role="group" tabIndex={0} aria-label="This week">{Array.from({ length: 7 }, (_, i) => { const k = addDays(mon, i), x = workoutFor(s, k), did = s.sessions.some(q => q.day === k && q.finishedAt); return <div key={k} data-today={k === today || undefined}><span className="small soft">{DN[weekday(k)]}</span><strong className="cut">{x?.name ?? 'Rest'}</strong>{did && <Icon n="check" size={15} />}</div> })}</div>
      <div className="cards">{s.workouts.map(x => <section key={x.id} className="card"><div className="row between"><h2 className="cut">{x.name}</h2><Btn k="bare sm" icon="edit" aria-label={`Edit ${x.name}`} onClick={() => setEdit({ w: x, isNew: false })} /></div><p className="soft small">{x.days.map(d => DN[d]).join(', ') || 'No fixed day'}{x.muscles.length ? ` · ${x.muscles.join(', ')}` : ''}</p>
        <ul className="lines">{x.exercises.map(e => <li key={e.id}><span className="grow cut">{e.name}</span><span className="soft small num">{e.sets} × {e.reps}{e.weight ? ` at ${e.weight} ${s.settings.units}` : ''}</span></li>)}</ul><Btn k="sm" icon="play" onClick={() => void act({ type: 'session.start', workoutId: x.id })}>Start this one</Btn></section>)}</div>
      {!s.workouts.length && <p className="empty">No workouts yet. Make your first one, pick its days, and it shows up in your timetable.</p>}
    </>}
    {edit && <Editor start={edit.w} isNew={edit.isNew} close={() => setEdit(null)} />}
  </div>
}
