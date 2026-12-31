// Renders every face to one PNG so the drawing can be checked by eye. Usage: node scripts/face-sheet.mts out.png
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
import { FH, FW, drawFace, restState, type FaceId } from '../src/renderer/art/face.ts'
const ids: FaceId[] = ['ronin', 'emperor', 'runner', 'inventor', 'countess', 'orator']
const poses = [{}, { yaw: 0.9, mouth: 0.8, t: 900 }]
const Z = 5, G = 12, W = ids.length * (FW * Z + G) + G, H = poses.length * (FH * Z + G) + G
const px = new Uint8Array(W * H * 3).fill(38)
poses.forEach((p, r) => ids.forEach((id, c) => {
  const b = new Uint8ClampedArray(FW * FH * 4); drawFace(id, { ...restState(), ...p }, b)
  for (let y = 0; y < FH * Z; y++) for (let x = 0; x < FW * Z; x++) { const i = (Math.floor(y / Z) * FW + Math.floor(x / Z)) * 4; if (!b[i + 3]) continue; const o = ((G + r * (FH * Z + G) + y) * W + G + c * (FW * Z + G) + x) * 3; px[o] = b[i]!; px[o + 1] = b[i + 1]!; px[o + 2] = b[i + 2]! }
}))
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = (b: Buffer) => { let c = ~0 >>> 0; for (const v of b) c = crcT[(c ^ v) & 255]! ^ (c >>> 8); return ~c >>> 0 }
const chunk = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(8 + b.length); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc(b), 4 + b.length); return o }
const raw = Buffer.alloc((W * 3 + 1) * H); for (let y = 0; y < H; y++) Buffer.from(px.buffer, y * W * 3, W * 3).copy(raw, y * (W * 3 + 1) + 1)
const hd = Buffer.alloc(13); hd.writeUInt32BE(W); hd.writeUInt32BE(H, 4); hd[8] = 8; hd[9] = 2
writeFileSync(process.argv[2]!, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]))
