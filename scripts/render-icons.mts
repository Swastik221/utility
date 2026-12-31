// Draws the app and tray icons from the same art as the app. Usage: node scripts/render-icons.mts
import { mkdirSync, writeFileSync } from 'node:fs'
import { drawFace, FH, FW, restState } from '../src/renderer/art/face.ts'
import { blit, png } from './png.mts'
mkdirSync('build', { recursive: true })
const N = 1024, px = new Uint8Array(N * N * 4), pad = 100, r = 184
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const lo = pad + r, hi = N - pad - r
  const d = Math.hypot(Math.max(lo - x, 0, x - hi), Math.max(lo - y, 0, y - hi)), a = Math.min(1, Math.max(0, r - d))
  if (!a) continue
  const sun = Math.hypot(x - 512, y - 470) < 300, o = (y * N + x) * 4
  const c = sun ? [240, 90, 60] : [20, 18, 17]
  px[o] = c[0]!; px[o + 1] = c[1]!; px[o + 2] = c[2]!; px[o + 3] = Math.round(a * 255)
}
const f = new Uint8ClampedArray(FW * FH * 4)
drawFace('ronin', { ...restState(), t: 0 }, f)
for (let i = 0; i < f.length; i += 4) if (f[i + 3] && f[i]! === 240 && f[i + 1]! === 90) { f[i] = 238; f[i + 1] = 231; f[i + 2] = 217 }
blit(px, N, f, FW, FH, 512 - (FW * 10) / 2, N - pad - FH * 10, 10)
// Keep the shoulders inside the rounded corners
for (let y = N - pad - r; y < N; y++) for (let x = 0; x < N; x++) { const lo = pad + r, hi = N - pad - r, d = Math.hypot(Math.max(lo - x, 0, x - hi), Math.max(0, y - hi)); if (d > r) px[(y * N + x) * 4 + 3] = 0 }
writeFileSync('build/icon.png', png(N, N, px))
// Tray: a tiny topknot and stern brow, as a Mac template image
const T = ['.........##.......', '........####......', '.........##.......', '......########....', '.....##########...', '....############..', '....############..', '....#..######..#..', '....##..####..##..', '....###..##..###..', '....#..######..#..', '....#..######..#..', '....############..', '.....###....###...', '.....##########...', '......########....', '.......######.....', '..................']
for (const z of [1, 2]) { const w = 18 * z, b = new Uint8Array(w * w * 4); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) if (T[Math.floor(y / z)]![Math.floor(x / z)] === '#') b[(y * w + x) * 4 + 3] = 255; writeFileSync(`build/trayTemplate${z === 2 ? '@2x' : ''}.png`, png(w, w, b)) }
