import { deflateSync } from 'node:zlib'
const T = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = (b: Buffer) => { let c = ~0 >>> 0; for (const v of b) c = T[(c ^ v) & 255]! ^ (c >>> 8); return ~c >>> 0 }
const chunk = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(8 + b.length); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc(b), 4 + b.length); return o }
/** Minimal RGBA PNG writer, for build scripts only. */
export const png = (w: number, h: number, rgba: Uint8Array | Uint8ClampedArray): Buffer => {
  const raw = Buffer.alloc((w * 4 + 1) * h)
  for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1)
  const hd = Buffer.alloc(13); hd.writeUInt32BE(w); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
/** Copies `src` into `dst` at x, y, enlarged `z` times, skipping see-through pixels. */
export const blit = (dst: Uint8Array | Uint8ClampedArray, dw: number, src: Uint8ClampedArray, sw: number, sh: number, x0: number, y0: number, z: number): void => {
  for (let y = 0; y < sh * z; y++) for (let x = 0; x < sw * z; x++) {
    const i = (Math.floor(y / z) * sw + Math.floor(x / z)) * 4
    if (!src[i + 3]) continue
    const o = ((y0 + y) * dw + x0 + x) * 4
    dst[o] = src[i]!; dst[o + 1] = src[i + 1]!; dst[o + 2] = src[i + 2]!; dst[o + 3] = 255
  }
}
