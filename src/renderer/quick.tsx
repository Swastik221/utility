import './ui/base.css'
import './ui/panel.css'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { inOrder, tasksFor } from '@shared/schedule'
import { dayKey } from '@shared/time'
import { act, bridge, command, uid, useApp } from './ui/bridge'
import { Btn, Icon } from './ui/kit'

const App = () => {
  const s = useApp()
  const [text, setText] = useState(''), [said, setSaid] = useState(''), [note, setNote] = useState(false), [at, setAt] = useState(0)
  const input = useRef<HTMLInputElement>(null), box = useRef<HTMLDivElement>(null)
  useEffect(() => { void bridge.begin().then(b => { if (b.page === 'utilities') setNote(true) }); return bridge.onPage(p => { setNote(p === 'utilities'); setText(''); setSaid(''); setAt(0); input.current?.focus() }) }, [])
  useEffect(() => { if (box.current) void bridge.command({ type: 'quick.size', height: Math.ceil(box.current.getBoundingClientRect().height) + 20 }) })
  if (!s) return null
  const q = text.trim().toLowerCase()
  const menu: Array<[string, string, () => void]> = [
    ...inOrder(tasksFor(s, dayKey(Date.now())).filter(t => !t.doneAt)).slice(0, 4).map(t => ['play', `Start "${t.title}"`, () => void act({ type: 'task.start', id: t.id })] as [string, string, () => void]),
    ['timer', `Focus for ${s.settings.focusMinutes} minutes`, () => void act({ type: 'focus.start', kind: 'focus', minutes: s.settings.focusMinutes, taskId: null })],
    ['camera', 'Take a screenshot', () => void command({ type: 'capture', mode: 'area' })],
    ['cup', 'Take a break', () => void act({ type: 'focus.start', kind: 'break', minutes: s.settings.breakMinutes, taskId: null })],
    ['drop', 'I drank water', () => void act({ type: 'care.water' })],
    ['bolt', 'Open workout', () => void command({ type: 'open', page: 'workout' })], ['book', 'Open journal', () => void command({ type: 'open', page: 'journal' })],
    ['tools', 'Open utilities', () => void command({ type: 'open', page: 'utilities' })], ['day', 'Open planner', () => void command({ type: 'open', page: 'planner' })]
  ]
  const shown = note || said ? [] : menu.filter(([, l]) => !q || q.split(/\s+/).every(w => l.toLowerCase().includes(w))).slice(0, 6)
  const close = () => void command({ type: 'quick.close' })
  const go = async () => {
    if (said && !text.trim()) return close()
    if (note) { if (text.trim()) { await act({ type: 'note.save', note: { id: uid(), text: text.trim(), pinned: false, taskId: null, createdAt: Date.now(), updatedAt: Date.now() } }); setSaid('Noted.'); setText('') } return }
    // Typed words always win over the highlighted row unless the row is what was typed.
    if (at > 0 || !q) { const m = shown[at > 0 ? at - 1 : 0]; if (m) { m[2](); close() } return }
    setSaid((await bridge.say(text)).text); setText('')
  }
  return <div ref={box} style={{ padding: '8px 10px 12px' }}><div className="float" style={{ overflow: 'hidden' }}>
    <form className="row" style={{ padding: '10px 12px' }} onSubmit={e => { e.preventDefault(); void go() }}><Icon n={note ? 'note' : 'plus'} size={20} />
      <input ref={input} autoFocus maxLength={note ? 20_000 : 500} aria-label={note ? 'Write a note' : 'Ask or add'} placeholder={note ? 'Write a note' : 'Add "call Sam at 4 for 20 min", or ask "what\'s left?"'} value={text} style={{ border: 0, background: 'none', fontSize: 17, outline: 'none' }}
        onChange={e => { setText(e.target.value); setAt(0); if (said) setSaid('') }} onKeyDown={e => { if (e.key === 'Escape') close(); if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(shown.length, at + 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(0, at - 1)) } }} /><Btn k="hot" icon="up" type="submit" aria-label="Go" /></form>
    {said && <p role="status" style={{ padding: '4px 16px 16px', fontSize: 15 }}>{said}</p>}
    {shown.length > 0 && <ul style={{ borderTop: '1px solid var(--line)', padding: 6 }}>{shown.map(([i, l, f], k) => <li key={l}><button type="button" className="b bare" style={{ width: '100%', justifyContent: 'flex-start', background: at === k + 1 ? 'var(--tint)' : undefined }} onMouseEnter={() => setAt(k + 1)} onClick={() => { f(); close() }}><Icon n={i} />{l}</button></li>)}</ul>}
  </div></div>
}
createRoot(document.getElementById('root')!).render(<App />)
