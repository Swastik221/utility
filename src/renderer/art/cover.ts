/** Dithered landscapes, drawn from a number. The same seed always gives the same place. */
import { EMBER } from './face.ts'

export const SCENES = ['peaks', 'dunes', 'city', 'sea', 'road'] as const
export type Scene = (typeof SCENES)[number]
export const sceneOf = (seed: number): Scene => SCENES[seed % SCENES.length]!
export const SCENE_NAMES: Record<Scene, string> = { peaks: 'Mountains under a low sun', dunes: 'Desert dunes and a lone walker', city: 'A city at night', sea: 'A heavy sea and a lighthouse', road: 'An empty road at dawn' }

const BAYER8 = (() => {
  let m = [[0]]
  for (let n = 0; n < 3; n++) { const s = m.length; m = Array.from({ length: s * 2 }, (_, y) => Array.from({ length: s * 2 }, (_, x) => 4 * m[y % s]![x % s]! + [[0, 2], [3, 1]][y < s ? 0 : 1]![x < s ? 0 : 1]!)) }
  return m.flat().map(v => (v + 0.5) / 64)
})()
const INK = [11, 10, 10] as const, MID = [94, 88, 81] as const, BONE = [217, 212, 202] as const
const h1 = (n: number, s: number) => { const q = Math.sin(n * 91.7 + s * 47.3) * 43758.5453; return q - Math.floor(q) }
const n1 = (x: number, s: number) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h1(i, s) * (1 - u) + h1(i + 1, s) * u }
const fbm = (x: number, s: number, o = 5) => { let v = 0, a = 0.5, k = 1; for (let i = 0; i < o; i++) { v += a * n1(x * k, s + i * 7); a *= 0.5; k *= 2.03 } return v }
const ridge = (x: number, s: number, o = 5) => { let v = 0, a = 0.5, k = 1; for (let i = 0; i < o; i++) { v += a * (1 - Math.abs(2 * n1(x * k, s + i * 5) - 1)); a *= 0.5; k *= 2.1 } return v }
/** One long windward slope, then a sharp drop: the shape of a real dune. */
const crest = (x: number, s: number) => { const i = Math.floor(x), f = x - i, k = 0.62 + h1(i, s) * 0.2, a = h1(i, s + 1) * 0.5 + 0.5, b = h1(i + 1, s + 1) * 0.5 + 0.5; const e = f < k ? (f / k) ** 1.6 : ((1 - f) / (1 - k)) ** 1.3; return e * (f < k ? a : a * 0.7 + b * 0.3) }
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

export const drawCover = (seed: number, W: number, H: number, out: Uint8ClampedArray): void => {
  const scene = sceneOf(seed), s = (seed * 13.37) % 997
  const r = (n: number) => h1(n, s)
  const sun = { x: 0.52 + r(1) * 0.36, y: 0.26 + r(2) * 0.16, r: 0.085 + r(3) * 0.05 }
  const A = W / H
  const cols = Array.from({ length: W }, (_, i) => {
    const x = i / H
    if (scene === 'peaks') return [0.92 - ridge(x * 0.9, s) * 0.72, 1.06 - ridge(x * 1.5 + 9, s + 3) * 0.55, 1.12 - fbm(x * 2.4, s + 8) * 0.4]
    if (scene === 'dunes') return [0.8 - crest(x * 0.62, s) * 0.3, 0.96 - crest(x * 0.45 + 4, s + 2) * 0.42, 1.14 - crest(x * 0.4 + 8, s + 5) * 0.42]
    if (scene === 'city') { const far = Math.floor(x * 15), near = Math.floor(x * 8 + 0.5); return [0.72 - h1(far, s) ** 2 * 0.42, 0.88 - h1(near, s + 4) ** 1.6 * 0.5, 1.02] }
    if (scene === 'sea') return [0.62, 0, 0]
    return [0.66 - ridge(x * 0.7, s) * 0.26, 0.64, 0]
  })
  const light = { x: sun.x * A }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / H, v = y / H, c = cols[x]!, nxt = cols[Math.min(W - 1, x + 1)]!, prv = cols[Math.max(0, x - 1)]!
    const d = Math.hypot(u - light.x, v - sun.y)
    const inSun = d < sun.r
    let b = 0.05 + v * 0.4 + Math.max(0, 0.42 - d * 0.55) + (fbm(u * 2.2 + v * 5, s + 20, 3) - 0.5) * 0.24 * (1 - v)
    let ember = inSun && b > -1
    const face = (k: number) => clamp((scene === 'dunes' ? 0.42 : 0.5) + (prv[k]! - nxt[k]!) * H * 0.32 * (u < light.x ? 1 : -1))
    if (scene === 'peaks') {
      if (v > c[0]!) { b = 0.12 + 0.55 * face(0) * (1 - clamp((v - c[0]!) * 2.2)) + 0.12 * n1(u * 60 + v * 25, s); ember = false }
      if (v > c[1]!) { b = 0.05 + 0.32 * face(1) * (1 - clamp((v - c[1]!) * 3)); ember = false }
      if (v > c[2]!) { b = 0.02; ember = false }
      const pole = Math.abs(u - (light.x - 0.5)) < 0.006 && v > cols[Math.max(0, Math.round((light.x - 0.5) * H))]?.[1]! - 0.05
      if (pole && v < 0.98) b = Math.max(b, 0)
    } else if (scene === 'dunes') {
      for (let k = 0; k < 3; k++) if (v > c[k]!) { const deep = v - c[k]!; b = (0.62 - k * 0.2) * (0.35 + 0.65 * face(k)) * (1 - clamp(deep * 1.5)) + 0.09 * Math.sin((v * 90 + u * 14 + fbm(u * 3, s) * 9)) * (1 - clamp(deep * 2)); ember = false }
      const wx = light.x - 0.42, wy = cols[Math.min(W - 1, Math.max(0, Math.round(wx * H)))]![1]!
      if (Math.abs(u - wx) < 0.007 + (v > wy - 0.02 ? 0.003 : 0) && v < wy + 0.004 && v > wy - 0.052) { b = 0; ember = false }
    } else if (scene === 'city') {
      if (v > c[0]!) { b = 0.2 - (v - c[0]!) * 0.15; ember = false }
      if (v > c[1]!) {
        b = 0.03; ember = false
        const cx = Math.floor(u * 62), cy = Math.floor(v * 40)
        if (h1(cx * 31 + cy, s + 9) > 0.8 && (u * 62) % 1 < 0.55 && (v * 40) % 1 < 0.5 && v > c[1]! + 0.03) { b = 0.85; ember = h1(cx * 7 + cy * 3, s) > 0.93 }
      }
    } else if (scene === 'sea') {
      if (v > c[0]!) {
        const dist = (v - c[0]!) / (1 - c[0]!), sc = 1 / (0.06 + dist)
        const w = Math.sin(u * sc * 5 + fbm(u * 4 + v * 9, s) * 9) * 0.5 + Math.sin(v * 150 / (0.4 + dist * 2) + fbm(u * 7, s + 2) * 6) * 0.5
        b = 0.12 + 0.2 * w + Math.max(0, 0.5 - Math.abs(u - light.x) * (1.4 + (1 - dist) * 3)) * (0.55 + 0.6 * w)
        ember = false
      }
      const lx = light.x > A * 0.6 ? light.x - 0.62 : light.x + 0.5
      const tw = 0.016 + (v - 0.3) * 0.02
      if (v > 0.32 && v < 0.63 && Math.abs(u - lx) < tw) { b = Math.floor((v - 0.32) * 16) % 2 ? 0.75 : 0.06; ember = false }
      if (Math.abs(u - lx) < 0.017 && v > 0.285 && v <= 0.32) { b = 1; ember = true }
      if (v > 0.6 - 0.05 * Math.sqrt(Math.max(0, 1 - ((u - lx) / 0.15) ** 2)) && v < 0.64 && Math.abs(u - lx) < 0.15) { b = 0.03; ember = false }
    } else {
      if (v > c[0]! && v <= c[1]!) { b = 0.1 + 0.28 * face(0); ember = false }
      if (v > c[1]!) {
        const t = (v - 0.64) / 0.36, px = (u - light.x) / (0.02 + t * 0.62)
        ember = false
        b = 0.1 + 0.2 * fbm(u * 8 / (0.2 + t) + 3, s + Math.floor(t * 30), 3) * (1 - t * 0.6)
        if (Math.abs(px) < 1) b = 0.16 + 0.1 * (1 - t) + 0.05 * n1(u * 50 + v * 80, s)
        if (Math.abs(Math.abs(px) - 0.93) < 0.04) b = 0.85
        if (Math.abs(px) < 0.035 && (1 / (t + 0.09) * 1.7) % 1 < 0.5) { b = 1; ember = t > 0.12 }
      }
    }
    const thr = BAYER8[(y % 8) * 8 + (x % 8)]!
    const lv = clamp(b) * 2
    const col = ember && clamp(1 - Math.max(0, v - sun.y) / sun.r * 0.45) > thr ? EMBER : lv > 1 ? (lv - 1 > thr ? BONE : MID) : lv > thr ? MID : INK
    const i = (y * W + x) * 4
    out[i] = col[0]; out[i + 1] = col[1]; out[i + 2] = col[2]; out[i + 3] = 255
  }
}

/** Gives an uploaded photo the same grain, so it belongs in the dark theme. */
export const ditherImage = (data: Uint8ClampedArray, W: number): void => {
  for (let i = 0; i < data.length; i += 4) {
    const p = i / 4, x = p % W, y = Math.floor(p / W)
    const l = (0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!) / 255
    const lv = clamp((l - 0.06) * 1.12) * 2, thr = BAYER8[(y % 8) * 8 + (x % 8)]!
    const col = lv > 1 ? (lv - 1 > thr ? BONE : MID) : lv > thr ? MID : INK
    data[i] = col[0]; data[i + 1] = col[1]; data[i + 2] = col[2]; data[i + 3] = 255
  }
}
