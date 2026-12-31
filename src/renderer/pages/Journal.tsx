import { useEffect, useRef, useState } from 'react'
import { MOODS, type JournalEntry, type Mood } from '@shared/schema'
import { addDays, dayKey, daysBetween, fromKey, longDate, shortDate, weekday } from '@shared/time'
import { pick } from '@shared/voice'
import { act, bridge, command, uid, useDraft, useNow, useState$, eager } from '../ui/bridge'
import { Btn, Head, Icon, Tags } from '../ui/kit'

const MORNING = ['What are the three most important things today?', 'What do I want to finish?', 'What should I avoid today?']
const EVENING = ['What did I accomplish today?', 'What could I have done better?', 'What am I grateful for?', 'What did I learn?', "What is tomorrow's priority?"]
const MOOD: Record<Mood, string> = { low: 'Low', flat: 'Flat', okay: 'Okay', good: 'Good', great: 'Great' }

const Lock = () => {
  const s = useState$()
  const [code, setCode] = useState(''), [bad, setBad] = useState('')
  const open = async (passcode: string | null) => { const r = await bridge.command({ type: 'journal.unlock', passcode }); setCode(''); setBad(r.ok ? '' : (r.message ?? '')) }
  return <div className="page lockp"><Icon n="lock" size={34} /><h1>Your journal is locked</h1><form className="row" onSubmit={e => { e.preventDefault(); void open(code) }}><input type="password" autoFocus={eager} aria-label="Passcode" autoComplete="off" value={code} onChange={e => { setCode(e.target.value); setBad('') }} /><Btn k="hot" type="submit">Unlock</Btn></form>{bad && <p role="alert" style={{ color: 'var(--bad)' }}>{bad}</p>}{s.canTouchId && <Btn onClick={() => void open(null)}>Use Touch ID</Btn>}</div>
}

const Entry = ({ day, today }: { day: string; today: string }) => {
  const s = useState$(), e = s.journal.find(x => x.day === day), v = s.settings.theme
  const base: JournalEntry = e ?? { id: uid(), day, text: '', mood: null, tags: [], favorite: false, updatedAt: 0 }
  const save = (p: Partial<JournalEntry>) => void act({ type: 'journal.save', entry: { ...base, ...p } })
  const [text, setText, forget] = useDraft(base.text, t => { if (e || t.trim()) save({ text: t }) }, 600)
  const hour = new Date().getHours(), words = text.trim() ? text.trim().split(/\s+/).length : 0
  const ask = (q: string) => setText(`${text}${text && !text.endsWith('\n') ? '\n\n' : ''}${q}\n`)
  return <article className="entry">
    <div className="row between"><div><h1>{day === today ? 'Today' : longDate(day)}</h1><p className="soft small">{day === today ? longDate(day) : daysBetween(day, today) === 1 ? 'Yesterday' : ''}</p></div><div className="row"><Btn icon="star" aria-label="Favorite" aria-pressed={base.favorite} disabled={!e} onClick={() => save({ text, favorite: !base.favorite })} />{e && <Btn icon="trash" aria-label="Delete this entry" onClick={() => { forget(); void act({ type: 'journal.remove', id: e.id }, 'Entry deleted.') }} />}</div></div>
    <div className="row wrap" role="group" aria-label="Mood">{MOODS.map(m => <button key={m} type="button" className="b sm" aria-pressed={base.mood === m} onClick={() => save({ text, mood: base.mood === m ? null : m })}>{MOOD[m]}</button>)}</div>
    {base.mood === 'low' && day === today && <p className="notice">Rough day. That is allowed. Nothing here will push you today, and talking to someone you trust can help more than any plan.</p>}
    <textarea className="paper" aria-label="Journal entry" maxLength={100_000} autoFocus={eager} placeholder={hour < 12 ? pick(v, 'Set the terms for today.', 'How would you like today to go?') : pick(v, 'No audience. Say it straight.', 'How did today go?')} value={text} onChange={x => setText(x.target.value)} />
    <div className="row wrap prompts">{(hour < 14 && day === today ? MORNING : EVENING).filter(q => !text.includes(q)).map(q => <button key={q} type="button" className="tag" onClick={() => ask(q)}>{q}</button>)}</div>
    <div className="row between"><Tags value={base.tags} set={tags => save({ text, tags })} /><span className="soft small num">{words === 1 ? '1 word' : `${words} words`}</span></div>
  </article>
}

export const Journal = () => {
  const s = useState$(), today = dayKey(useNow(60_000))
  const [day, setDay] = useState(today), [q, setQ] = useState(''), [month, setMonth] = useState(today.slice(0, 7)), [fav, setFav] = useState(false)
  // Left open overnight, the page moves on to the new day
  const was = useRef(today)
  useEffect(() => { if (was.current !== today) { if (day === was.current) { setDay(today); setMonth(today.slice(0, 7)) } was.current = today } }, [today, day])
  if (s.journalLocked) return <Lock />
  const first = `${month}-01`, pad = (weekday(first) + 6) % 7, has = new Map(s.journal.map(e => [e.day, e]))
  const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i - pad)).filter((k, i) => i < 35 || k.startsWith(month))
  const find = q.trim().toLowerCase()
  const list = s.journal.filter(e => (!fav || e.favorite) && (!find || e.text.toLowerCase().includes(find) || e.tags.some(t => t.toLowerCase().includes(find))) && (e.text.trim() || e.mood))
  const recent = s.journal.filter(e => daysBetween(e.day, today) < 30 && daysBetween(e.day, today) >= 0)
  const tags = Object.entries(recent.flatMap(e => e.tags).reduce<Record<string, number>>((n, t) => ({ ...n, [t]: (n[t] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]).slice(0, 6)
  const step = (n: number) => { const d = fromKey(first); d.setMonth(d.getMonth() + n); setMonth(dayKey(d).slice(0, 7)) }
  return <div className="page tall">
    <Head title="Journal" sub="Encrypted on this computer, and for your eyes only."><Btn onClick={() => setDay(today)}>Today</Btn>{s.hasPasscode && <Btn icon="lock" onClick={() => void command({ type: 'journal.lock' })}>Lock</Btn>}<Btn icon="save" onClick={() => void command({ type: 'journal.export' })}>Export</Btn></Head>
    <div className="plan"><div className="scroll jr"><Entry key={day} day={day} today={today} /></div>
      <aside className="col scroll">
        <div className="row between"><strong>{fromKey(first).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</strong><div className="row" style={{ gap: 0 }}><Btn k="bare sm" icon="left" aria-label="Previous month" onClick={() => step(-1)} /><Btn k="bare sm" icon="right" aria-label="Next month" onClick={() => step(1)} /></div></div>
        <div className="cal">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="small soft" aria-hidden>{d}</span>)}{cells.map(k => <button key={k} type="button" className="num" disabled={k > today} data-has={has.has(k) || undefined} data-out={!k.startsWith(month) || undefined} aria-current={k === day ? 'date' : undefined} aria-label={`${longDate(k)}${has.has(k) ? ', has an entry' : ''}`} onClick={() => setDay(k)}>{Number(k.slice(8))}</button>)}</div>
        {recent.length > 2 && <div className="col small"><h2>Last 30 days</h2><p className="soft">{recent.length} entries.{tags.length ? ' You wrote most about:' : ''}</p><div className="row wrap" style={{ gap: 5 }}>{tags.map(([t, n]) => <button key={t} type="button" className="tag" onClick={() => setQ(t)}>{t} {n}</button>)}</div></div>}
        <div className="row"><input type="search" aria-label="Search your journal" placeholder="Search" value={q} onChange={e => setQ(e.target.value)} /><Btn icon="star" aria-label="Only favorites" aria-pressed={fav} onClick={() => setFav(!fav)} /></div>
        <ul className="found">{list.slice(0, 60).map(e => { const at = find ? Math.max(0, e.text.toLowerCase().indexOf(find) - 30) : 0; return <li key={e.id}><button type="button" onClick={() => { setDay(e.day); setMonth(e.day.slice(0, 7)) }}><span className="small soft num">{shortDate(e.day)}{e.mood ? `, ${MOOD[e.mood].toLowerCase()}` : ''}</span><span className="two">{e.text.slice(at, at + 140) || 'Mood only'}</span></button></li> })}</ul>
        {!list.length && <p className="empty small">{find || fav ? 'Nothing matches.' : 'Your entries will collect here.'}</p>}
      </aside></div>
  </div>
}
