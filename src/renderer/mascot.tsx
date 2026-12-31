import './ui/base.css'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Look } from '@shared/ipc'
import type { Nudge } from '@shared/nudges'
import { character } from '@shared/voice'
import { bridge, useApp } from './ui/bridge'
import { Mascot, type Life } from './ui/Mascot'
import { media } from './ui/media'

const App = () => {
  const s = useApp()
  const [over, setOver] = useState(false)
  const [look, setLook] = useState<Look>()
  const [nudge, setNudge] = useState<Nudge | null>(null)
  const [react, setReact] = useState<Life['react']>(null)
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const solid = useRef(false)
  useEffect(() => { const off = [bridge.onLook(setLook), bridge.onNudge(x => setNudge(x.nudge)), bridge.onReact(kind => setReact({ kind, at: Date.now() }))]; void bridge.begin().then(b => { if (b.nudge) setNudge(b.nudge) }); return () => off.forEach(f => f()) }, [])

  useEffect(() => {
    // Only the character itself is touchable. The corners of its window let clicks fall through.
    const hit = (x: number, y: number) => { const w = innerWidth, h = innerHeight; return ((x - w / 2) / (w * 0.47)) ** 2 + ((y - h * 0.54) / (h * 0.5)) ** 2 < 1 }
    const set = (v: boolean) => { if (v !== solid.current) { solid.current = v; setOver(v); void bridge.command({ type: 'mascot.solid', solid: v }) } }
    const move = (e: PointerEvent) => {
      const p = press.current
      if (p) { if (!p.moved && Math.hypot(e.screenX - p.x, e.screenY - p.y) > 4) { p.moved = true; void bridge.command({ type: 'mascot.grab', on: true }) } } else set(hit(e.clientX, e.clientY))
    }
    const down = (e: PointerEvent) => { if (e.button === 0 && !e.ctrlKey && hit(e.clientX, e.clientY)) { press.current = { x: e.screenX, y: e.screenY, moved: false }; document.body.setPointerCapture?.(e.pointerId) } }
    const up = () => { const p = press.current; press.current = null; if (!p) return; void bridge.command(p.moved ? { type: 'mascot.grab', on: false } : { type: 'panel.toggle' }) }
    const leave = () => { if (!press.current) set(false) }
    const menu = (e: Event) => { e.preventDefault(); if (press.current?.moved) void bridge.command({ type: 'mascot.grab', on: false }); press.current = null; void bridge.command({ type: 'mascot.menu' }) }
    addEventListener('pointermove', move); addEventListener('pointerdown', down); addEventListener('pointerup', up); addEventListener('pointercancel', up); document.addEventListener('pointerleave', leave); addEventListener('contextmenu', menu)
    return () => { removeEventListener('pointermove', move); removeEventListener('pointerdown', down); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); document.removeEventListener('pointerleave', leave); removeEventListener('contextmenu', menu) }
  }, [])

  if (!s) return null
  const id = s.settings.mascot
  const mood = nudge?.mood ?? (s.focus?.kind === 'break' ? 'rest' : 'normal')
  return <div data-testid="mascot" style={{ width: '100vw', height: '100vh', display: 'grid', placeItems: 'end center', transition: 'scale 200ms cubic-bezier(.2, 1.6, .4, 1)', transformOrigin: '50% 100%', scale: over && !look?.held ? '1' : '.95', cursor: look?.held ? 'grabbing' : 'grab' }}>
    <Mascot id={id} size={innerWidth} photo={s.settings.customFace && media('images', s.settings.customFace)} label={`${character(id).name}, your companion`} life={{ look, mood, talking: !!nudge, react }} />
  </div>
}
document.body.style.background = 'transparent'
document.documentElement.style.background = 'transparent'
createRoot(document.getElementById('root')!).render(<App />)
