// Draws the Android icons from the same art as the app. Usage: node scripts/android-icons.mts
import { writeFileSync } from 'node:fs'
import { drawFace, FH, FW, restState } from '../src/renderer/art/face.ts'
import { blit, png } from './png.mts'
const RES = 'android/app/src/main/res', N = 432, px = new Uint8Array(N * N * 4)
// Android cuts the icon to a circle or a square, so the face stays inside the middle two thirds and the sun fills behind it
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (Math.hypot(x - 216, y - 196) < 112) { const o = (y * N + x) * 4; px[o] = 240; px[o + 1] = 90; px[o + 2] = 60; px[o + 3] = 255 }
const f = new Uint8ClampedArray(FW * FH * 4)
drawFace('ronin', restState(), f)
for (let i = 0; i < f.length; i += 4) if (f[i + 3] && f[i]! === 240 && f[i + 1]! === 90) { f[i] = 238; f[i + 1] = 231; f[i + 2] = 217 }
blit(px, N, f, FW, FH, 216 - (FW * 4) / 2, N - 62 - FH * 4, 4)
writeFileSync(`${RES}/drawable-xxxhdpi/ic_foreground.png`, png(N, N, px))
const T = ['.........##.......', '........####......', '.........##.......', '......########....', '.....##########...', '....############..', '....############..', '....#..######..#..', '....##..####..##..', '....###..##..###..', '....#..######..#..', '....#..######..#..', '....############..', '.....###....###...', '.....##########...', '......########....', '.......######.....', '..................']
const d = T.flatMap((r, y) => [...r.matchAll(/#+/g)].map(m => `M${m.index - 1},${y + 0.5}h${m[0].length}v1h-${m[0].length}z`)).join('')
const vector = (size: number, box: number, shift: number) => `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="${size}dp" android:height="${size}dp" android:viewportWidth="${box}" android:viewportHeight="${box}">
    <group android:translateX="${shift}" android:translateY="${shift}"><path android:fillColor="#FFFFFFFF" android:pathData="${d}" /></group>
</vector>
`
writeFileSync(`${RES}/drawable/ic_stat.xml`, vector(24, 18, 0)); writeFileSync(`${RES}/drawable/ic_mono.xml`, vector(108, 36, 9))
const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/night" />
    <foreground android:drawable="@drawable/ic_foreground" />
    <monochrome android:drawable="@drawable/ic_mono" />
</adaptive-icon>
`
for (const n of ['ic_launcher', 'ic_launcher_round']) writeFileSync(`${RES}/mipmap-anydpi-v26/${n}.xml`, adaptive)
