import type { MascotId } from '@shared/schema'
import { CRITTERS, poseCritter, type CritterId, type CritterState } from '../renderer/art/critter'
import { drawFace, drawPhoto, FH, FW, toneMap, type FaceId, type FaceState } from '../renderer/art/face'

/** The poses the floating mascot needs. Drawn once by the same art code, then played by a light Android service. */
const POSES = {
  idle: {}, blink: { blink: 1 }, left: { yaw: -0.75 }, right: { yaw: 0.75 }, up: { pitch: -0.6 },
  talk: { mouth: 0.9 }, happy: { lit: 1, mouth: 0.5, hop: 0.5 }, rest: { rest: 1, blink: 1 }, water: { glass: true }, walk: { yaw: 0.6, walk: 1 }
} as const
const png = (c: HTMLCanvasElement) => c.toDataURL('image/png').split(',')[1]!
const load = (src: string) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('picture')); i.src = src })

export const grayOf = async (src: string): Promise<Float32Array> => {
  const img = await load(src), c = document.createElement('canvas'); c.width = FW; c.height = FH
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, FW, FH)
  const d = g.getImageData(0, 0, FW, FH).data
  return toneMap(Float32Array.from({ length: FW * FH }, (_, i) => (0.2126 * d[i * 4]! + 0.7152 * d[i * 4 + 1]! + 0.0722 * d[i * 4 + 2]!) / 255))
}

export const drawPoses = async (id: MascotId, photo: string | null): Promise<Record<string, string>> => {
  const out: Record<string, string> = {}, W = 288, H = 324
  if (id in CRITTERS) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), group = document.createElementNS('http://www.w3.org/2000/svg', 'g')
    svg.setAttribute('viewBox', '-60 -122 120 135'); svg.setAttribute('width', String(W)); svg.setAttribute('height', String(H)); 
    // Off the page in a box of its own, because a style on the drawing itself would travel into the picture
    const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-999px;top:0'; box.setAttribute('aria-hidden', 'true')
    group.innerHTML = CRITTERS[id as CritterId]; svg.append(group); box.append(svg); document.body.append(box)
    try {
      for (const [name, p] of Object.entries(POSES)) {
        const q = p as Partial<Record<string, number | boolean>>
        poseCritter(group, id as CritterId, { t: 0, blink: !!q.blink, asleep: !!q.rest, yaw: Number(q.yaw ?? 0), pitch: Number(q.pitch ?? 0), walk: Number(q.walk ?? 0), hop: Number(q.hop ?? 0), mouth: Number(q.mouth ?? 0), glass: !!q.glass, still: false } satisfies CritterState)
        const img = await load(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`)
        const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d')!.drawImage(img, 0, 0, W, H); out[name] = png(c)
      }
    } finally { box.remove() }
    return out
  }
  const gray = id === 'custom' && photo ? await grayOf(photo) : null, small = document.createElement('canvas'); small.width = FW; small.height = FH
  const k = Math.max(1, Math.round(W / FW))
  for (const [name, p] of Object.entries(POSES)) {
    const q = p as Partial<Record<string, number | boolean>>, buf = new ImageData(FW, FH)
    const s: FaceState = { t: 0, blink: Number(q.blink ?? 0), mouth: Number(q.mouth ?? 0), yaw: Number(q.yaw ?? 0), pitch: Number(q.pitch ?? 0), lit: Number(q.lit ?? 0), rest: Number(q.rest ?? 0) }
    if (gray) drawPhoto(gray, s, buf.data); else drawFace((id === 'custom' ? 'runner' : id) as FaceId, s, buf.data)
    small.getContext('2d')!.putImageData(buf, 0, 0)
    // Enlarged with hard edges, so the pixels stay pixels on a sharp phone screen
    const c = document.createElement('canvas'); c.width = FW * k; c.height = FH * k
    const g = c.getContext('2d')!; g.imageSmoothingEnabled = false; g.drawImage(small, 0, 0, c.width, c.height); out[name] = png(c)
  }
  return out
}
