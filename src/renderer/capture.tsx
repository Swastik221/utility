import './ui/base.css'
import { useEffect, useRef, useState, type PointerEvent as PE } from 'react'
import { createRoot } from 'react-dom/client'
import type { CaptureInfo } from '@shared/ipc'
import { bridge } from './ui/bridge'

interface Box { x: number; y: number; w: number; h: number }
const cancel = () => void bridge.command({ type: 'capture.cancel' })
const Area = ({ src }: { src: string }) => {
  const [b, setB] = useState<Box | null>(null)
  const from = useRef<{ x: number; y: number } | null>(null)
  const box = (e: PE) => { const f = from.current!; return { x: Math.min(f.x, e.clientX), y: Math.min(f.y, e.clientY), w: Math.abs(e.clientX - f.x), h: Math.abs(e.clientY - f.y) } }
  return <div data-testid="area" style={{ position: 'fixed', inset: 0, cursor: 'crosshair', background: `url(${src}) 0 0 / 100% 100%` }} onContextMenu={cancel}
    onPointerDown={e => { if (e.button !== 0) return; from.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); setB({ x: e.clientX, y: e.clientY, w: 0, h: 0 }) }}
    onPointerMove={e => { if (from.current) setB(box(e)) }}
    onPointerUp={e => { if (!from.current) return; const r = box(e); from.current = null; if (r.w > 5 && r.h > 5) void bridge.command({ type: 'capture.area', x: r.x, y: r.y, width: r.w, height: r.h }); else setB(null) }}>
    <div style={{ position: 'absolute', inset: 0, background: b?.w ? undefined : '#0006' }} />
    {b && b.w > 0 && <div style={{ position: 'absolute', left: b.x, top: b.y, width: b.w, height: b.h, boxShadow: '0 0 0 9999px #0007', outline: '2px solid #f05a3c' }}><span className="num" style={{ position: 'absolute', top: -28, left: 0, padding: '2px 8px', background: '#0b0a0a', color: '#e4ded2', fontSize: 12 }}>{Math.round(b.w)} × {Math.round(b.h)}</span></div>}
    {!b && <p style={{ position: 'absolute', left: '50%', top: '12%', transform: 'translateX(-50%)', padding: '10px 18px', background: '#0b0a0a', color: '#e4ded2', fontSize: 15 }}>Drag over the part you want. Press Esc to cancel.</p>}
  </div>
}
const Pick = ({ list }: { list: NonNullable<CaptureInfo['windows']> }) => <main className="scroll" style={{ height: '100vh', padding: '48px 6vw' }}>
  <div className="row between"><h1>Choose a window</h1><button type="button" className="b" onClick={cancel}>Cancel</button></div>
  {!list.length && <p className="empty">No open windows were found. Open one and try again.</p>}
  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 20, marginTop: 28 }}>{list.map(w => <button key={w.id} type="button" className="b bare" style={{ flexDirection: 'column', alignItems: 'stretch', padding: 10 }} onClick={() => void bridge.command({ type: 'capture.window', id: w.id })}><img src={w.image} alt="" style={{ width: '100%', height: 150, objectFit: 'contain' }} /><span className="cut">{w.name}</span></button>)}</div>
</main>
const App = () => {
  const [info, setInfo] = useState<CaptureInfo | null>(null)
  useEffect(() => { void bridge.capture().then(setInfo); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') cancel() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [])
  return info?.image ? <Area src={info.image} /> : info?.windows ? <Pick list={info.windows} /> : null
}
createRoot(document.getElementById('root')!).render(<App />)
