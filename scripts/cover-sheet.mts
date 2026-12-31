import { writeFileSync } from 'node:fs'
import { drawCover } from '../src/renderer/art/cover.ts'
import { blit, png } from './png.mts'
const W = 480, H = 130, n = 10, cols = 2, G = 8
const DW = cols * (W * 2 + G), DH = Math.ceil(n / cols) * (H * 2 + G), px = new Uint8Array(DW * DH * 4).fill(60)
for (let i = 0; i < n; i++) { const b = new Uint8ClampedArray(W * H * 4); drawCover(i + 5, W, H, b); blit(px, DW, b, W, H, (i % cols) * (W * 2 + G), Math.floor(i / cols) * (H * 2 + G), 2) }
writeFileSync(process.argv[2]!, png(DW, DH, px))
