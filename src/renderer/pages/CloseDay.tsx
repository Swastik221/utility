import { useState } from 'react'
import { inOrder, tasksFor, workoutFor } from '@shared/schedule'
import { addDays, dayKey, duration } from '@shared/time'
import { pick } from '@shared/voice'
import { act, bridge, uid, useNow, useState$ } from '../ui/bridge'
import { burst } from '../ui/burst'
import { Btn, Field, Icon, Modal } from '../ui/kit'

/** Two minutes at the end of the day, so tomorrow starts already decided. */
export const CloseDay = ({ close }: { close: () => void }) => {
  const s = useState$(), v = s.settings.theme, today = dayKey(useNow(60_000)), next = addDays(today, 1)
  const [first, setFirst] = useState(''), [line, setLine] = useState('')
  const all = tasksFor(s, today), done = all.filter(t => t.doneAt), open = inOrder(all.filter(t => !t.doneAt))
  const focus = s.focusLog.filter(f => f.day === today).reduce((n, f) => n + f.minutes, 0), gym = s.sessions.find(x => x.day === today && x.finishedAt)
  const waiting = s.tasks.find(t => t.day === next && t.top && !t.doneAt)
  const finish = async (e: React.MouseEvent) => {
    if (first.trim()) await bridge.act({ type: 'task.add', task: { title: first.trim().slice(0, 200), day: next, top: true } })
    if (line.trim() && !s.journalLocked) { const j = s.journal.find(x => x.day === today); await bridge.act({ type: 'journal.save', entry: { id: j?.id ?? uid(), day: today, text: `${j?.text ?? ''}${j?.text ? '\n\n' : ''}${line.trim()}`, mood: j?.mood ?? null, tags: j?.tags ?? [], favorite: j?.favorite ?? false, updatedAt: 0 } }) }
    await bridge.act({ type: 'task.stop' }); await bridge.act({ type: 'care.seen', key: `evening:${today}`, nudge: false })
    burst(e.clientX, e.clientY, true); close()
  }
  return <Modal title="Close the day" close={close}><div className="col closing">
    <dl className="stats"><div><dt>Finished</dt><dd className="num">{done.length}</dd></div><div><dt>Focused</dt><dd className="num">{focus ? duration(focus) : '0 min'}</dd></div><div><dt>Workout</dt><dd>{gym ? 'Done' : workoutFor(s, today) ? 'Not today' : 'Rest day'}</dd></div></dl>
    {done.length > 0 && <p className="soft">{done.slice(0, 5).map(t => t.title).join(', ')}{done.length > 5 ? `, and ${done.length - 5} more` : ''}. {pick(v, 'That happened. Nobody can take it back.', 'All of that is real. Nicely done.')}</p>}
    {open.length > 0 && <section className="col"><div className="row between"><h3>Still open. Let each one go somewhere.</h3>{open.length > 1 && <Btn k="sm" onClick={() => { for (const t of open) void bridge.act({ type: 'task.patch', id: t.id, patch: { day: next } }) }}>All to tomorrow</Btn>}</div>
      <ul className="tasks">{open.map(t => <li key={t.id}><span className="grow cut">{t.title}</span><Btn k="sm" onClick={() => void act({ type: 'task.patch', id: t.id, patch: { day: next } })}>Tomorrow</Btn><Btn k="sm" onClick={() => void act({ type: 'task.patch', id: t.id, patch: { day: null } })}>Someday</Btn><Btn k="sm bare" icon="trash" aria-label={`Drop ${t.title}`} title="Drop it" onClick={() => void act({ type: 'task.remove', id: t.id }, 'Dropped.')} /></li>)}</ul></section>}
    {waiting ? <p className="notice"><Icon n="star" size={15} /><span>Tomorrow starts with <strong>{waiting.title}</strong>.</span></p> : <Field label="The one thing tomorrow starts with"><input maxLength={200} placeholder={pick(v, 'Decide now, not at 9 am', 'Future you will be grateful')} value={first} onChange={e => setFirst(e.target.value)} /></Field>}
    {!s.journalLocked && <Field label="One line about today (goes in your journal)"><input maxLength={500} value={line} onChange={e => setLine(e.target.value)} /></Field>}
    <div className="row between"><Btn k="bare" onClick={close}>Not yet</Btn><Btn k="hot lg" icon="moon" onClick={e => void finish(e)}>{pick(v, 'Day closed', 'Good night')}</Btn></div>
  </div></Modal>
}
