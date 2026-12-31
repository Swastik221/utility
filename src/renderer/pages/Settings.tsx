import { useState } from 'react'
import type { Settings } from '@shared/schema'
import { act, command, useDraft, useState$ } from '../ui/bridge'
import NOTICES from '../../../build/NOTICES.txt?raw'
import { Coffee } from '../ui/Coffee'
import { Btn, Field, Head, Modal, NumInput, Seg, Toggle } from '../ui/kit'
import { keyLabel } from './Utilities'

const SHORTCUTS: Array<[keyof Settings['shortcuts'], string]> = [['quick', 'Ask or add'], ['screenshot', 'Screenshot'], ['note', 'Quick note'], ['focus', 'Start or end focus'], ['mascot', 'Send mascot out or call back']]

/** Press a combination to record it. It needs a modifier, so a plain letter can never be taken over. */
const KeyBox = ({ label, value, set, bad }: { label: string; value: string; set: (k: string) => void; bad: boolean }) => {
  const s = useState$()
  const [on, setOn] = useState(false)
  return <div className="row between setting"><span>{label}{bad && <span className="small" style={{ color: 'var(--bad)' }}> Another app already uses this.</span>}</span><div className="row"><button type="button" className="b" aria-label={`${label} shortcut, ${value ? keyLabel(value, s.platform) : 'none'}`} aria-pressed={on} onClick={() => setOn(true)} onBlur={() => setOn(false)} onKeyDown={e => {
    if (!on) return
    if (e.key === 'Tab' || e.key === 'Escape') { setOn(false); return }
    e.preventDefault()
    const k = /^Key[A-Z]$/.test(e.code) ? e.code.slice(3) : /^Digit\d$/.test(e.code) ? e.code.slice(5) : /^F\d{1,2}$/.test(e.code) ? e.code : e.code === 'Space' ? 'Space' : null
    const mod = s.platform === 'mac' ? e.metaKey : e.ctrlKey
    if (!k || !(mod || e.altKey)) return
    set([mod && 'CommandOrControl', e.altKey && 'Alt', e.shiftKey && 'Shift', k].filter(Boolean).join('+')); setOn(false)
  }}>{on ? 'Press keys' : value ? keyLabel(value, s.platform) : 'None'}</button><Btn k="bare sm" icon="x" aria-label={`Clear ${label} shortcut`} disabled={!value} onClick={() => set('')} /></div></div>
}
const Calendar = () => {
  const s = useState$(), c = s.calendar
  const [url, setUrl] = useState(''), [busy, setBusy] = useState(false), [bad, setBad] = useState('')
  if (c.connected) return <div className="stack"><div className="row between setting"><div><div>Connected to {c.host}</div><div className="small soft">{c.error ?? (c.checkedAt ? `Checked at ${new Date(c.checkedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}` : 'Checking')}</div></div><div className="row"><Btn onClick={() => void command({ type: 'calendar.refresh' })}>Check now</Btn><Btn k="danger" onClick={() => void command({ type: 'calendar.disconnect' })}>Disconnect</Btn></div></div></div>
  return <form className="col" onSubmit={e => { e.preventDefault(); setBusy(true); setBad(''); void command({ type: 'calendar.connect', url }, true).then(r => { setBusy(false); if (r.ok) setUrl(''); else setBad(r.message ?? 'That did not work.') }) }}>
    <p className="soft">Meetings appear in your day, and your mascot warns you five minutes before. It only reads, and never changes your calendar.</p>
    <ol className="how"><li>In Google Calendar on the web, open Settings and choose your calendar on the left.</li><li>Scroll to Integrate calendar and copy the Secret address in iCal format.</li><li>Paste it here. Outlook and iCloud links work too.</li></ol>
    <div className="row"><input type="password" autoComplete="off" aria-label="Calendar link" aria-describedby="calbad" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" value={url} onChange={e => { setUrl(e.target.value); setBad('') }} /><Btn k="hot" type="submit" disabled={busy || !url.trim()}>{busy ? 'Connecting' : 'Connect'}</Btn></div>
    <p id="calbad" role="alert" style={{ color: 'var(--bad)' }}>{bad}</p><p className="small soft">Anyone with this link can read your calendar, so it is stored encrypted and never shown again.</p>
  </form>
}
const Passcode = () => {
  const s = useState$()
  const [cur, setCur] = useState(''), [next, setNext] = useState('')
  const go = (value: string) => void command({ type: 'journal.passcode', current: cur, next: value }).then(r => { if (r.ok) { setCur(''); setNext('') } })
  return <form className="row wrap" onSubmit={e => { e.preventDefault(); if (next) go(next) }}>{s.hasPasscode && <input type="password" style={{ width: 170 }} autoComplete="off" aria-label="Current passcode" placeholder="Current passcode" value={cur} onChange={e => setCur(e.target.value)} />}<input type="password" style={{ width: 170 }} autoComplete="new-password" minLength={4} aria-label="New passcode" placeholder="New passcode" value={next} onChange={e => setNext(e.target.value)} /><Btn type="submit" disabled={!next}>{s.hasPasscode ? 'Change' : 'Set passcode'}</Btn>{s.hasPasscode && <Btn k="danger bare" onClick={() => go('')}>Remove</Btn>}</form>
}

export const SettingsPage = () => {
  const s = useState$(), set = s.settings
  const put = (patch: Partial<Settings>) => void act({ type: 'settings.patch', patch })
  const [name, setName] = useDraft(set.name, v => put({ name: v.trim() }))
  const [q, setQ] = useState(''), [by, setBy] = useState(''), [notices, setNotices] = useState(false)
  const remind = (k: keyof Settings['remind']) => ({ on: set.remind[k], set: (v: boolean) => put({ remind: { ...set.remind, [k]: v } }) })
  return <div className="page narrow">
    <Head title="Settings" />
    <h2>Your world</h2><div className="worlds">{([['larpers', 'LARPERS', 'Dark room, one ember'], ['nerds', 'NERDS', 'Clear desk, sharp pencils']] as const).map(([k, t, d]) => <button key={k} type="button" data-theme={k} aria-pressed={set.theme === k} onClick={() => put({ theme: k })}><strong>{t}</strong><span>{d}</span></button>)}</div>
    <div className="stack"><Field label="Your name"><input maxLength={60} value={name} onChange={e => setName(e.target.value)} /></Field>
      <div className="row between setting"><span>Clock</span><Seg label="Clock" value={set.hour12 ? 1 : 0} set={v => put({ hour12: v === 1 })} options={[[1, '6:30 pm'], [0, '18:30']]} /></div><div className="row between setting"><span>Weights</span><Seg label="Weights" value={set.units} set={units => put({ units })} options={[['kg', 'kg'], ['lb', 'lb']]} /></div>
      <div className="row between setting"><span>Motion</span><Seg label="Motion" value={set.motion} set={motion => put({ motion })} options={[['system', 'Follow my computer'], ['reduced', 'Keep it still']]} /></div>
      <Toggle label="Open when I log in" on={set.launchAtLogin} set={launchAtLogin => put({ launchAtLogin })} /></div>
    <><h2>Top of the page</h2><div className="stack"><div className="row between setting"><div><div>{set.theme === 'larpers' ? 'Picture on Today' : 'Figure on Today'}</div><div className="small soft">{set.theme === 'larpers' ? 'A new dithered place every day.' : 'A new mathematical figure every day, with its formula.'}</div></div><Seg label="Cover" value={set.theme === 'nerds' && set.cover === 'custom' ? 'generated' : set.cover} set={cover => (cover === 'custom' && !set.coverFile ? void command({ type: 'image.pick', use: 'cover' }) : put({ cover }))} options={set.theme === 'larpers' ? [['generated', 'New every day'], ['custom', 'My picture'], ['off', 'None']] : [['generated', 'New every day'], ['off', 'None']]} /></div>{set.theme === 'larpers' && set.coverFile && <div><Btn k="sm" onClick={() => void command({ type: 'image.pick', use: 'cover' })}>Choose another picture</Btn></div>}</div></>
    <h2>Daily quote</h2><div className="stack"><Toggle label="Show one real quote a day" hint="From builders, athletes, scientists and philosophers. Each one names its source." on={set.quotes} set={quotes => put({ quotes })} />
      <form className="row" onSubmit={e => { e.preventDefault(); if (q.trim()) void act({ type: 'quote.add', text: q.trim(), by }, 'Added to your rotation.'); setQ(''); setBy('') }}><input aria-label="Your own quote" maxLength={500} placeholder="Add your own" value={q} onChange={e => setQ(e.target.value)} /><input aria-label="Who said it" maxLength={80} style={{ width: 160 }} placeholder="Who said it" value={by} onChange={e => setBy(e.target.value)} /><Btn type="submit">Add</Btn></form>
      {s.quotes.length > 0 && <ul className="lines">{s.quotes.map(x => <li key={x.id}><span className="grow cut">{x.text}</span><span className="small soft">{x.by}</span><Btn k="bare sm" icon="x" aria-label="Remove quote" onClick={() => void act({ type: 'quote.remove', id: x.id }, 'Quote removed.')} /></li>)}</ul>}</div>
    <h2>Check-ins</h2><div className="stack"><div className="row between setting"><div><div>How strict should I be?</div><div className="small soft">{{ gentle: 'Never asks about your task.', normal: 'Asks once halfway, and once if you run over.', strict: 'Asks halfway on most tasks, and every 15 minutes when you run over.' }[set.strictness]}</div></div><Seg label="Strictness" value={set.strictness} set={strictness => put({ strictness })} options={[['gentle', 'Gentle'], ['normal', 'Normal'], ['strict', 'Strict']]} /></div>
      <Toggle label="Task check-ins" {...remind('checkins')} /><Toggle label="Meals, workouts and journal time" {...remind('blocks')} /><Toggle label="Meetings" {...remind('meetings')} /><Toggle label="End of the day" {...remind('evening')} /><Toggle label="Bedtime" {...remind('bedtime')} /><Toggle label="Water" {...remind('water')} />{set.remind.water && <label className="row small sub">Every <span style={{ width: 74 }}><NumInput label="Water, minutes" min={20} max={240} step={5} value={set.waterEvery} set={waterEvery => put({ waterEvery })} /></span> minutes</label>}<Toggle label="Breaks" {...remind('breaks')} />{set.remind.breaks && <label className="row small sub">After <span style={{ width: 74 }}><NumInput label="Break, minutes" min={25} max={240} step={5} value={set.breakEvery} set={breakEvery => put({ breakEvery })} /></span> minutes without one</label>}
      <p className="small soft">Gentle messages share a limit of one every 30 minutes. Pressing Later twice makes them rarer.</p></div>
    <h2>Calendar</h2><Calendar />
    <h2>Shortcuts</h2><div className="stack"><p className="small soft">These work from any app.</p>{SHORTCUTS.map(([k, l]) => <KeyBox key={k} label={l} value={set.shortcuts[k]} bad={s.shortcutErrors.includes(k)} set={v => put({ shortcuts: { ...set.shortcuts, [k]: v } })} />)}</div>
    <h2>Journal passcode</h2><div className="stack"><p className="soft">Your journal is always encrypted on this computer. A passcode also hides it from anyone using your account.</p>{s.journalLocked ? <p className="small">Unlock the journal to change its passcode.</p> : <Passcode />}</div>
    <h2>Your data</h2><div className="stack"><p className="soft">Everything stays on this computer. There is no account and no tracking.</p><div className="row wrap"><Btn icon="save" onClick={() => void command({ type: 'data.export' })}>Save a backup</Btn><Btn onClick={() => void command({ type: 'data.import' })}>Restore a backup</Btn><Btn k="danger" onClick={() => void command({ type: 'data.erase' })}>Erase everything</Btn></div></div>
    <h2>About</h2><div className="about"><Coffee size={58} /><div className="grow"><p className="madeby">Built by Swastik, with coffee</p><p className="soft small">Stoic {s.appVersion}. © 2026 Swastik. All rights reserved.</p></div><div className="row wrap"><Btn onClick={() => setNotices(true)}>Licences</Btn><Btn onClick={() => void command({ type: 'update.check' })}>Check for updates</Btn></div></div>
    {notices && <Modal wide title="Software Stoic is built with" close={() => setNotices(false)}><pre className="notices sel">{NOTICES}</pre></Modal>}
  </div>
}
