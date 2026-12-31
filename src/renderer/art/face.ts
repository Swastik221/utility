/**
 * Pixel faces. Each one is a small lit sculpture: a head is shaded as if it had depth, features are
 * carved into it, and the result is dithered to four tones. No image files, so nothing to license.
 */
export const FW = 64
export const FH = 72
export type FaceId = 'ronin' | 'emperor' | 'runner' | 'inventor' | 'countess' | 'orator'
export interface FaceState { t: number; blink: number; mouth: number; yaw: number; pitch: number; lit: number; rest: number }
export const restState = (): FaceState => ({ t: 0, blink: 0, mouth: 0, yaw: 0, pitch: 0, lit: 0, rest: 0 })

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
export const TONES: ReadonlyArray<readonly [number, number, number]> = [[16, 14, 13], [74, 68, 62], [158, 149, 136], [238, 231, 217]]
export const EMBER: readonly [number, number, number] = [240, 90, 60]

const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const bump = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2))
const hash = (x: number, y: number) => { const q = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return q - Math.floor(q) }
const noise = (x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j
  const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g)
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v
}
/** Distance to a line segment, for brows, lips and folds. */
const seg = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => {
  const dx = bx - ax, dy = by - ay
  const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))
  return Math.hypot(x - ax - t * dx, y - ay - t * dy)
}

interface Look {
  skin: number; w: number; jaw: number; chin: number; brow: number; browTilt: number; browThick: number
  eye: number; noseW: number; lip: number; lines: number
}
const LOOKS: Record<FaceId, Look> = {
  ronin: { skin: 0.8, w: 0.56, jaw: 2.7, chin: 0.76, brow: -0.215, browTilt: 0.06, browThick: 0.036, eye: 0.85, noseW: 0.1, lip: 0.8, lines: 0.8 },
  emperor: { skin: 0.96, w: 0.55, jaw: 2.6, chin: 0.76, brow: -0.215, browTilt: 0.03, browThick: 0.036, eye: 1, noseW: 0.095, lip: 0.9, lines: 0.6 },
  runner: { skin: 0.62, w: 0.55, jaw: 3.2, chin: 0.76, brow: -0.21, browTilt: 0.07, browThick: 0.036, eye: 0.9, noseW: 0.13, lip: 1.25, lines: 0.5 },
  inventor: { skin: 0.88, w: 0.5, jaw: 2.2, chin: 0.8, brow: -0.215, browTilt: 0.015, browThick: 0.034, eye: 1, noseW: 0.085, lip: 0.8, lines: 0.5 },
  countess: { skin: 0.96, w: 0.51, jaw: 2.1, chin: 0.72, brow: -0.225, browTilt: -0.01, browThick: 0.02, eye: 1.2, noseW: 0.075, lip: 1.1, lines: 0 },
  orator: { skin: 0.66, w: 0.56, jaw: 2.8, chin: 0.76, brow: -0.215, browTilt: 0.055, browThick: 0.038, eye: 1, noseW: 0.125, lip: 1.1, lines: 0.6 }
}

/** Returns brightness 0..1, or -1 for see-through. A value of 2 means the ember accent. */
const sample = (id: FaceId, px: number, py: number, s: FaceState, look: Look): number => {
  // Whole-head breathing and nodding
  const breathe = Math.sin(s.t / 1100) * 0.008
  const x = px
  const y = py - s.pitch * 0.05 + breathe
  const lx = -0.62 + s.yaw * 0.35 + Math.sin(s.t / 4200) * 0.12
  const ly = -0.5
  const lz = Math.sqrt(Math.max(0.05, 1 - lx * lx - ly * ly))
  const lamp = (nx: number, ny: number, nz: number) => clamp(nx * lx + ny * ly + nz * lz)

  const top = 0.86
  const width = y < 0 ? look.w * Math.sqrt(Math.max(0, 1 - (-y / top) ** 2.3)) : look.w * Math.pow(Math.max(0, 1 - (y / look.chin) ** look.jaw), 0.62)
  const inHead = Math.abs(x) < width
  const nx = clamp(x / (look.w + 0.02), -1, 1)
  const ny = clamp(y / 0.95, -1, 1)
  const nz = Math.sqrt(Math.max(0, 1 - nx * nx * 0.92 - ny * ny * 0.35))
  // Features slide across the surface as the head turns
  const fx = x - s.yaw * 0.15 * nz
  const side = fx < 0 ? -1 : 1
  const ax = Math.abs(fx)

  let v = -1

  // ---- Behind the head
  if (id === 'emperor') {
    const r = Math.hypot(x / 0.72, (y + 0.24) / 0.76)
    const edge = 0.99 + (noise(Math.atan2(y + 0.24, x) * 7, 3) - 0.5) * 0.2
    if (r < edge && y < 0.32) v = curls(x, y, 9) * 0.62 * (0.35 + lamp(x / 0.8, (y + 0.3) / 0.9, 0.6))
  }
  if (id === 'orator') {
    const r = Math.hypot((x + 0.02) / 0.84, (y + 0.32) / 0.7)
    const edge = 0.98 + (noise(Math.atan2(y + 0.3, x) * 9, 1) - 0.5) * 0.16
    if (r < edge && y < 0.3) v = (0.25 + 0.5 * noise(x * 13, y * 13 + x * 5)) * (0.3 + 0.9 * lamp(x / 0.85, (y + 0.4) / 0.8, 0.5))
  }
  if (id === 'emperor' || id === 'orator') {
    // The beard is wider and longer than the jaw
    const long = id === 'orator' ? 0.98 : 0.92
    const bw = 0.5 * Math.sqrt(Math.max(0, 1 - ((y - 0.42) / (long - 0.42)) ** 2)) + (noise(y * 14, x < 0 ? 4 : 8) - 0.5) * 0.05
    if (y > 0.2 && y < long && Math.abs(x - s.yaw * 0.05) < bw) v = curls(x * 1.05, y * 1.05 + 0.3, id === 'orator' ? 10 : 12) * (0.14 + 0.72 * lamp(x / 0.55, (y - 0.4) / 0.8, 0.5))
  }
  if (id === 'inventor') {
    const r = Math.hypot(x / 0.56, (y + 0.2) / 0.76)
    if (r < 1 && y < 0.02) v = (0.06 + 0.42 * noise(Math.abs(x) * 9 - y * 7, y * 20 + Math.abs(x) * 10)) * (0.4 + lamp(x / 0.6, (y + 0.3) / 0.8, 0.5))
  }
  if (id === 'countess') {
    const r = Math.hypot(x / 0.6, (y + 0.2) / 0.78)
    if (r < 1 && y < 0.16) v = (0.1 + 0.5 * (0.5 + 0.5 * Math.sin((Math.abs(x) * 1.5 + y * 0.8) * 34))) * (0.4 + lamp(x / 0.62, (y + 0.3) / 0.8, 0.5))
    // Coiled braids over the ears
    for (const k of [-1, 1]) {
      const bx = k * 0.56 + s.yaw * -0.04
      const d = Math.hypot((x - bx) / 0.2, (y - 0.03) / 0.27)
      if (d < 1) v = (0.18 + 0.5 * (0.5 + 0.5 * Math.sin(d * 11 + Math.atan2(y, x - bx) * 2))) * (0.4 + lamp((x - bx) / 0.24, y / 0.3, 0.6))
    }
  }
  if (id === 'ronin') {
    const knot = Math.hypot((x - 0.02 + s.yaw * 0.06) / 0.15, (y + 1.0) / 0.13)
    if (knot < 1) v = 0.16 + 0.55 * lamp(x / 0.18, (y + 1.02) / 0.16, 0.5) * (0.7 + 0.5 * noise(x * 26, y * 6))
    if (Math.abs(x - 0.02 + s.yaw * 0.05) < 0.075 && y > -0.92 && y < -0.84) v = 2
  }
  if (id === 'runner') {
    const r = Math.hypot(x / 0.78, (y + 0.14) / 0.92)
    if (r < 1 || (y > 0.1 && Math.abs(x) < 0.78 - (y - 0.1) * 0.12)) v = 0.05 + 0.32 * lamp(x / 0.8, (y + 0.1) / 1, 0.3) * (0.8 + 0.3 * noise(x * 7, y * 7))
  }

  // ---- Neck and clothes
  const neckW = id === 'countess' || id === 'inventor' ? 0.22 : 0.3
  if (y > 0.42 && Math.abs(x) < neckW + smooth(0.8, 1.05, y) * 0.1 && y < 1.02) v = look.skin * (0.12 + 0.5 * lamp(x / 0.36, 0, 0.8)) * (1 - 0.75 * bump(x, y, 0.05, 0.62, 0.5, 0.17))
  const slope = 0.78 + Math.abs(x) ** 1.8 * 0.26
  if (y > slope) {
    const cloth = 0.28 + 0.55 * lamp(x * 0.9, -0.3, 0.55)
    if (id === 'emperor') { const fold = 0.5 + 0.5 * Math.sin((x * 0.8 + y * 1.5) * 21 + noise(x * 3, y * 3) * 3); v = 0.35 + 0.55 * fold * cloth; if (x > 0.3 && Math.hypot(x - 0.42, y - 0.98) < 0.09) v = 2 }
    else if (id === 'ronin') { const lap = Math.abs(x + (y - 0.78) * 0.7) < 0.045 || Math.abs(x - (y - 0.78) * 0.7) < 0.045; v = lap ? 0.95 : Math.abs(x) < (y - 0.78) * 0.7 ? look.skin * 0.55 : cloth * 0.42 }
    else if (id === 'runner') { v = 0.05 + cloth * 0.32; if (Math.abs(Math.abs(x) - 0.17) < 0.022 && y > 0.86) v = 0.92 }
    else if (id === 'inventor') { const collar = Math.abs(x) < 0.27 && y < 1.0 - Math.abs(x) * 0.5; v = collar ? 0.95 : cloth * 0.34; const tie = Math.abs(x) < 0.05 + (y - 0.84) * 0.2 && y > 0.84; if (tie) v = 0.1; if (Math.abs(Math.abs(x) - (0.12 + (y - 0.8) * 1.1)) < 0.02 && !collar) v = 0.6 }
    else if (id === 'countess') { const lace = Math.abs(y - slope - 0.05) < 0.035; v = lace ? 0.75 + 0.25 * Math.sin(x * 60) : cloth * 0.5; if (Math.hypot(x, y - 0.93) < 0.05) v = 2 }
    else { const collar = Math.abs(x) < 0.3 && y < 1.03 - Math.abs(x) * 0.7; v = collar ? 0.95 : cloth * 0.36; if (Math.abs(x) < 0.16 && Math.abs(y - 0.93) < 0.07 - Math.abs(Math.abs(x) - 0.09) * 0.4) v = 0.12 }
  }

  // ---- Ears
  if (id !== 'countess' && id !== 'runner') for (const k of [-1, 1]) {
    const ex = k * (look.w + 0.015) - s.yaw * 0.05
    const d = Math.hypot((x - ex) / 0.085, (y - 0.02) / 0.15)
    if (d < 1 && !inHead) v = look.skin * (0.25 + 0.6 * lamp(k * 0.5, 0, 0.8)) * (d < 0.5 ? 0.6 : 1)
  }

  if (inHead) {
    // ---- Skin, lit from one side
    let l = 0.1 + 1.02 * lamp(nx, ny * 0.5, nz)
    l += 0.17 * bump(ax, y, 0.3, 0.13, 0.13, 0.1) * (side * lx < 0.2 ? 1 : 0.35)   // cheekbone
    l += 0.12 * bump(fx, y, 0, -0.5, 0.28, 0.18)                                    // forehead
    l -= 0.3 * bump(ax, y, 0.36, 0.36, 0.11, 0.2)                                   // hollow under the cheekbone
    l -= 0.5 * bump(ax, y, 0.215, -0.06, 0.15, 0.085)                               // eye sockets
    l -= 0.35 * smooth(0.5, 0.78, y) * (0.4 + Math.abs(nx))                         // under the jaw
    l += 0.14 * bump(fx, y, 0, 0.62, 0.12, 0.08)                                    // chin

    // ---- Nose: bright bridge, one shaded side, nostrils
    const nw = look.noseW * (0.42 + 0.62 * smooth(-0.1, 0.24, y))
    if (y > -0.13 && y < 0.27) {
      l += 0.3 * Math.exp(-((fx / (nw * 0.5)) ** 2)) * smooth(-0.13, 0.0, y)
      const shade = lx < 0 ? fx : -fx
      if (shade > nw * 0.45 && shade < nw * 1.35) l -= 0.4 * smooth(-0.13, 0.05, y)
    }
    l -= 0.8 * bump(ax, y, look.noseW * 0.62, 0.262, 0.045, 0.024)
    l -= 0.28 * bump(fx, y, 0, 0.31, 0.13, 0.03)
    if (look.lines) {
      l -= 0.34 * look.lines * smooth(0.034, 0, seg(ax, y, 0.15, 0.25, 0.235, 0.42))
      l -= 0.26 * look.lines * smooth(0.022, 0, Math.abs(y + 0.44 + 0.02 * Math.cos(fx * 6))) * smooth(0.32, 0.12, ax)
    }

    let c = l * look.skin

    // ---- Eyes
    const ex = 0.215, ey = -0.045
    const open = (1 - s.blink) * (1 - s.rest * 0.92)
    const eh = 0.052 * look.eye * open
    const dx = (ax - ex) / 0.115
    const lid = 1 - dx * dx
    if (lid > 0) {
      const yy = y - ey - (id === 'ronin' ? side * 0 - (ax - ex) * 0.12 : 0)
      if (Math.abs(yy) < eh * Math.sqrt(lid) && eh > 0.012) {
        const gaze = clamp(s.yaw * 0.055, -0.045, 0.045)
        const iris = Math.hypot(fx - side * ex - gaze, yy - s.pitch * 0.012)
        c = iris < 0.03 + s.lit * 0.012 ? (s.lit > 0.5 ? 2 : 0) : iris < 0.052 ? (s.lit > 0.5 ? 2 : 0.24) : 0.98
      } else if (yy > -eh * Math.sqrt(lid) - 0.024 && yy < -eh * Math.sqrt(lid) + 0.006) c = 0.02
      else if (eh <= 0.012 && Math.abs(yy - 0.012 + lid * -0.014) < 0.016) c = 0.02
    }

    // ---- Brows, with a frown line between
    const by = look.brow - s.lit * 0.015 + s.rest * 0.02
    const brow = seg(ax, y, 0.075, by + look.browTilt, 0.24, by - 0.028) < look.browThick || seg(ax, y, 0.24, by - 0.028, 0.355, by + 0.032) < look.browThick * 0.72
    if (brow) c = id === 'emperor' ? 0.42 : 0.03
    if (look.browTilt > 0.04) c -= c > 1.5 ? 0 : 0.3 * bump(ax, y, 0.035, by + 0.03, 0.017, 0.07)

    // ---- Mouth
    const my = 0.43, mw = 0.155 + 0.02 * look.lip
    const gape = s.mouth * 0.075
    if (ax < mw) {
      const arc = Math.sqrt(1 - (ax / mw) ** 2)
      if (Math.abs(y - my - gape * 0.4) < gape * arc) c = 0.0
      else if (Math.abs(y - my + 0.008 * Math.cos(ax * 24)) < 0.016 && gape < 0.02) c = 0.02
      else if (y > my + gape && y < my + gape + 0.062 * look.lip * arc) c = c * 0.72 + 0.1 * look.lip
      else if (y < my - gape * 0.4 && y > my - gape * 0.4 - 0.04 * look.lip * arc) c *= 0.62
    }
    c -= c > 1.5 ? 0 : 0.2 * bump(fx, y, 0, my + 0.115 + gape, 0.12, 0.026)
    v = c > 1.5 ? 2 : clamp(c)

    // ---- Hair, beards and head-wear in front
    const hairLit = 0.25 + 0.95 * lamp(nx, ny, nz * 0.8)
    if (id === 'emperor') {
      if (y < -0.47 + 0.1 * Math.cos(fx * 5) - noise(fx * 8, 2) * 0.1 || (ax > look.w * 0.86 && y < 0.1)) v = curls(fx, y, 9.5) * hairLit * 0.92
      const beard = y > 0.2 + 0.2 * smooth(0.44, 0.2, ax) && !(ax < 0.13 && y > 0.39 && y < 0.5 + gape)
      const tash = y > 0.315 && y < 0.4 && ax < 0.21
      if ((beard && (ax > 0.17 || y > 0.5)) || tash) v = curls(fx * 1.05, y * 1.05 + 0.3, 12) * hairLit * 0.66
    }
    if (id === 'orator') {
      const part = 0.12
      const line = -0.5 + 0.07 * Math.cos((fx - part) * 6)
      if (y < line || (ax > look.w * 0.9 && y < 0.02)) v = (0.22 + 0.62 * noise(fx * 14 + y * 6, y * 9)) * hairLit * (Math.abs(fx - part) < 0.018 && y < -0.42 ? 1.6 : 1)
      const beard = y > 0.24 + 0.2 * smooth(0.46, 0.2, ax) && (ax > 0.15 || y > 0.52 + gape)
      const tash = y > 0.32 && y < 0.395 && ax < 0.2
      if (beard || tash) v = curls(fx * 1.05, y * 1.05 + 0.3, 10) * hairLit * 0.6
    }
    if (id === 'ronin') {
      const line = -0.53 + 0.1 * smooth(0.18, 0.5, ax)
      if (y < line || (ax > look.w * 0.9 && y < 0.0)) v = (0.1 + 0.55 * noise(fx * 24, y * 4 + 2)) * hairLit
      const stubble = smooth(0.34, 0.6, y) * (1 - 0.6 * bump(fx, y, 0, my, 0.2, 0.05))
      v = v > 1.5 ? v : v * (1 - 0.34 * stubble * (hash(Math.round(fx * 60), Math.round(y * 60)) > 0.35 ? 1 : 0))
      if (y > 0.325 && y < 0.375 && ax > 0.03 && ax < 0.19) v = 0.05
      if (ax < 0.05 && y > 0.55 && y < 0.75) v = 0.06
      if (side < 0 && seg(fx, y, -0.33, -0.24, -0.27, 0.2) < 0.012) v = Math.min(1, v + 0.4)
    }
    if (id === 'inventor') {
      const lift = -0.6 + 0.26 * smooth(0.0, 0.46, ax)
      if (y < lift || (ax > look.w * 0.88 && y < -0.05)) v = (0.06 + 0.5 * noise(ax * 9 - y * 7, y * 20 + ax * 10)) * hairLit * (ax < 0.02 ? 1.9 : 1)
      if (y > 0.315 + ax * 0.16 && y < 0.4 + ax * 0.12 && ax < 0.19 && ax > 0.012) v = 0.04
    }
    if (id === 'countess') {
      const line = -0.62 + 0.62 * smooth(0.0, 0.54, ax)
      if (y < line) v = (0.08 + 0.6 * (0.5 + 0.5 * Math.sin((ax * 1.5 + y * 0.8) * 34))) * hairLit * (ax < 0.018 ? 0.1 : 1)
      
    }
  }

  if (id === 'runner') {
    // Hood opening: a rim of cloth in front of the head, and a headband
    const r = Math.hypot(x / 0.6, (y - 0.02) / 0.8)
    if (y < 0.86 && r > 0.93 && r < 1.12 && Math.abs(x) < 0.78) v = 0.1 + 0.75 * lamp(x / 0.6, (y - 0.1) / 0.9, 0.45) * (0.85 + 0.25 * noise(x * 8, y * 8))
    else if (r >= 1.12 && inHead) v = 0.12
    else if (inHead && y < -0.36 + ax * ax * 0.25 && y > -0.49 + ax * ax * 0.3 && r <= 0.93) v = 2
    else if (inHead && y <= -0.4 && r <= 0.93) v = 0.06
    if (inHead && v !== 2 && r <= 0.93 && y > 0.36) v *= 1 - 0.3 * smooth(0.38, 0.62, y) * (hash(Math.round(fx * 50), Math.round(y * 50)) > 0.4 ? 1 : 0)
  }
  return v
}

const curls = (x: number, y: number, k: number): number => {
  const a = noise(x * k, y * k), b = noise(x * k * 2.1 + 9, y * k * 2.1)
  return clamp(0.18 + 0.95 * Math.abs(Math.sin((a * 1.6 + b * 0.5) * 6.2)))
}

const put = (out: Uint8ClampedArray, i: number, v: number, x: number, y: number) => {
  if (v < 0) { out[i + 3] = 0; return }
  const c = v > 1.5 ? EMBER : TONES[Math.min(3, Math.floor(clamp(v, 0, 0.9999) * 3 + (BAYER[(y % 4) * 4 + (x % 4)]! + 0.5) / 16))]!
  out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]; out[i + 3] = 255
}

/** Draws one frame into an RGBA buffer of FW by FH pixels. */
export const drawFace = (id: FaceId, s: FaceState, out: Uint8ClampedArray): void => {
  const look = LOOKS[id]
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    const v = sample(id, ((x + 0.5) / FW - 0.5) * 2, ((y + 0.5) / FH - 0.5) * 2.28 - 0.02, s, look)
    put(out, (y * FW + x) * 4, v, x, y)
  }
}

/** Brings a chosen photo to life: tone-mapped, dithered, and turned slightly as if it had depth. */
export const drawPhoto = (gray: Float32Array, s: FaceState, out: Uint8ClampedArray): void => {
  const glitch = s.mouth > 0.4 ? Math.floor(s.t / 70) : -1
  for (let y = 0; y < FH; y++) {
    const tear = glitch >= 0 && hash(glitch, Math.floor(y / 4)) > 0.86 ? Math.round((hash(glitch, y >> 2) - 0.5) * 8) : 0
    for (let x = 0; x < FW; x++) {
      const nx = ((x + 0.5) / FW - 0.5) * 2, ny = ((y + 0.5) / FH - 0.5) * 2
      const r = Math.max(0, Math.abs(nx) - 0.72) ** 2 + Math.max(0, Math.abs(ny) - 0.76) ** 2
      const i = (y * FW + x) * 4
      if (r > 0.07) { out[i + 3] = 0; continue }
      const depth = Math.sqrt(Math.max(0, 1 - nx * nx * 0.9 - ny * ny * 0.7))
      const sx = clamp(Math.round(x - s.yaw * depth * 3.2 + tear), 0, FW - 1)
      const sy = clamp(Math.round(y - s.pitch * depth * 1.6 + Math.sin(s.t / 1100) * 0.6 * depth), 0, FH - 1)
      const light = 0.06 * Math.sin(s.t / 1700) + s.yaw * nx * -0.1 - s.rest * 0.3
      put(out, i, clamp(gray[sy * FW + sx]! + light), x, y)
    }
  }
}

/** Stretches a photo so its darkest and lightest areas use the full range, then lifts local contrast. */
export const toneMap = (gray: Float32Array): Float32Array => {
  const sorted = Float32Array.from(gray).sort()
  const lo = sorted[Math.floor(sorted.length * 0.03)]!, hi = sorted[Math.floor(sorted.length * 0.97)]!
  const span = Math.max(0.05, hi - lo)
  const flat = gray.map(v => clamp((v - lo) / span))
  return flat.map((v, i) => {
    const x = i % FW, y = Math.floor(i / FW)
    let sum = 0, n = 0
    for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) { const xx = x + k, yy = y + j; if (xx >= 0 && yy >= 0 && xx < FW && yy < FH) { sum += flat[yy * FW + xx]!; n++ } }
    return clamp(v + (v - sum / n) * 0.7)
  })
}
