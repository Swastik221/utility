// Collects the licence texts that must travel with the app. Usage: node scripts/notices.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
const list = ['electron', 'react', 'react-dom', 'scheduler', 'zod', 'ical.js', '@fontsource-variable/inter', '@fontsource-variable/recursive', '@fontsource/pixelify-sans', '@fontsource/jersey-10', '@fontsource/jetbrains-mono', '@capacitor/core', '@capacitor/android']
const parts = list.map(n => { const d = `node_modules/${n}`, p = JSON.parse(readFileSync(`${d}/package.json`, 'utf8')), f = readdirSync(d).find(x => /^licen[cs]e/i.test(x)); if (!f) throw new Error(`no licence for ${n}`); return `${n} ${p.version} (${p.license})\n${'-'.repeat(60)}\n${readFileSync(`${d}/${f}`, 'utf8').trim()}` })
const apache = readFileSync('node_modules/typescript/LICENSE.txt', 'utf8').trim()
parts.push(`AndroidX libraries, in the Android app only (Apache-2.0)\nCopyright The Android Open Source Project\n${'-'.repeat(60)}\n${apache}`)
const all = `Stoic includes the open-source software below. Each part belongs to its authors and is used under its own licence.\nThe source of ical.js is at https://github.com/kewisch/ical.js\nElectron includes Chromium. Its full notices ship with the computer app in LICENSES.chromium.html.\n\n${parts.join('\n\n\n')}\n`
writeFileSync('build/NOTICES.txt', all); writeFileSync('site/public/licences.txt', all)
