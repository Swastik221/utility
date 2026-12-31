import { useEffect, useRef, type CSSProperties } from 'react'
import type { Look } from '@shared/ipc'
import type { MascotId } from '@shared/schema'
import { CRITTERS, poseCritter, type CritterId, type CritterState } from '../art/critter'
import { drawFace, drawPhoto, FH, FW, toneMap, type FaceId, type FaceState } from '../art/face'
import { useReduced } from './bridge'

export interface Life { look?: Partial<Look>; mood?: 'normal' | 'water' | 'rest' | 'happy' | 'alert'; talking?: boolean; react?: { kind: 'happy' | 'eat'; at: number } | null }
const isCritter = (id: MascotId): id is CritterId => id in CRITTERS
const ease = (a: number, b: number, k: number) => a + (b - a) * k

/** One living character, whichever world it comes from. It draws slowly when idle, to stay light. */
export const Mascot = ({ id, size, photo, life, follow = false, label, style }: { id: MascotId; size: number; photo?: string | null; life?: Life; follow?: boolean; label?: string; style?: CSSProperties }) => {
  const canvas = useRef<HTMLCanvasElement>(null)
  const group = useRef<SVGGElement>(null)
  const now = useRef<Life>({})
  now.current = life ?? {}
  const reduced = useReduced()
  const critter = isCritter(id)

  useEffect(() => {
    let raf = 0, last = 0, stop = false, yaw = 0, pitch = 0, mouth = 0, lit = 0, rest = 0, nextBlink = 1400, blinkAt = -1e9, talkUntil = 0, wasTalking = false
    let gray: Float32Array | null = null
    const eye = { x: 0, y: 0 }
    const onMove = (e: PointerEvent) => {
      const r = (canvas.current ?? group.current)?.getBoundingClientRect()
      if (r) { eye.x = Math.tanh((e.clientX - r.left - r.width / 2) / 300); eye.y = Math.tanh((e.clientY - r.top - r.height / 2) / 300) }
    }
    if (follow) window.addEventListener('pointermove', onMove)
    if (id === 'custom' && photo) {
      const img = new Image()
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = FW; c.height = FH
        const g = c.getContext('2d', { willReadFrequently: true })!
        g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, FW, FH)
        const d = g.getImageData(0, 0, FW, FH).data
        gray = toneMap(Float32Array.from({ length: FW * FH }, (_, i) => (0.2126 * d[i * 4]! + 0.7152 * d[i * 4 + 1]! + 0.0722 * d[i * 4 + 2]!) / 255))
        last = 0
      }
      img.src = photo
    }
    const buf = critter ? null : new ImageData(FW, FH)
    const frame = (t: number) => {
      if (stop) return
      raf = requestAnimationFrame(frame)
      const { look, mood, talking, react } = now.current
      const since = react ? Date.now() - react.at : 1e9
      const busy = !!look?.moving || !!look?.held || talking || since < 1600 || t - blinkAt < 220 || Math.abs(yaw - (look?.yaw ?? eye.x)) > 0.03
      if (last && t - last < (reduced ? 400 : busy ? (critter ? 33 : 62) : critter ? 66 : 140)) return
      last = t
      if (t > nextBlink) { blinkAt = t; nextBlink = t + 2600 + Math.random() * 4200 }
      const bt = t - blinkAt
      const asleep = !!look?.asleep || mood === 'rest'
      yaw = ease(yaw, look?.yaw ?? eye.x, reduced ? 1 : 0.35)
      pitch = ease(pitch, look?.pitch ?? eye.y, reduced ? 1 : 0.35)
      if (talking && !wasTalking) talkUntil = t + 1800
      wasTalking = !!talking
      const speaking = t < talkUntil || since < 700
      mouth = ease(mouth, speaking && !reduced ? 0.35 + 0.65 * Math.abs(Math.sin(t / 95)) : 0, 0.6)
      lit = ease(lit, mood === 'alert' || (react?.kind === 'happy' && since < 1500) ? 1 : 0, 0.4)
      rest = ease(rest, asleep ? 1 : 0, 0.2)
      if (critter && group.current) {
        const s: CritterState = { t, blink: bt < 130 && !reduced, asleep, yaw, pitch, walk: reduced ? 0 : (look?.moving ?? 0), hop: react?.kind === 'happy' && !reduced ? Math.max(0, 1 - since / 1500) : 0, mouth, glass: mood === 'water', still: reduced }
        poseCritter(group.current, id as CritterId, s)
      } else if (buf && canvas.current) {
        const s: FaceState = { t: reduced ? 0 : t, blink: reduced ? 0 : bt < 200 ? Math.sin((bt / 200) * Math.PI) : 0, mouth, yaw: yaw + (look?.moving ?? 0) * 0.35, pitch, lit, rest }
        if (id === 'custom') { if (gray) drawPhoto(gray, s, buf.data); else drawFace('runner', { ...s, rest: 1 }, buf.data) } else drawFace(id as FaceId, s, buf.data)
        canvas.current.getContext('2d')!.putImageData(buf, 0, 0)
      }
    }
    raf = requestAnimationFrame(frame)
    return () => { stop = true; cancelAnimationFrame(raf); window.removeEventListener('pointermove', onMove) }
  }, [id, photo, reduced, follow, critter])

  const h = Math.round(size * 1.125)
  const a11y = label ? { role: 'img' as const, 'aria-label': label } : { 'aria-hidden': true }
  return critter
    ? <svg key={id} width={size} height={h} viewBox="-60 -122 120 135" style={style} {...a11y}><g ref={group} dangerouslySetInnerHTML={{ __html: CRITTERS[id as CritterId] }} /></svg>
    : <canvas ref={canvas} width={FW} height={FH} style={{ width: size, height: h, imageRendering: 'pixelated', ...style }} {...a11y} />
}
