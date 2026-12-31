import { newTask, reduce, type Core } from '@shared/actions'
import { answer } from '@shared/assistant'
import { emptyState, type MascotId, type Task } from '@shared/schema'
import { CHARACTERS, character } from '@shared/voice'
import { drawCover } from '../src/renderer/art/cover'
import { drawFigure, figureOf } from '../src/renderer/art/figure'
import { CRITTERS, poseCritter, type CritterId } from '../src/renderer/art/critter'
import { drawFace, drawPhoto, FH, FW, toneMap, type FaceId } from '../src/renderer/art/face'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
let theme: 'larpers' | 'nerds' = 'larpers'
const eye = { x: innerWidth * 0.3, y: innerHeight * 0.4 }

// ---------- Living characters: the same drawing code as the app ----------
interface Alive { el: Element; id: MascotId; draw(t: number): void; talk: number; walk: number; hop: number; seen: boolean }
const alive = new Set<Alive>()
const watch = new IntersectionObserver(list => { for (const e of list) for (const a of alive) if (a.el === e.target) a.seen = e.isIntersecting })
const bring = (id: MascotId, gray?: Float32Array): Alive => {
  let yaw = 0, pitch = 0, blinkAt = -1e4, next = 1000 + Math.random() * 3000, mouth = 0
  const a = { id, talk: 0, walk: 0, hop: 0, seen: true } as Alive
  const look = (t: number) => {
    const r = a.el.getBoundingClientRect()
    yaw += (Math.tanh((eye.x - r.left - r.width / 2) / 380) - yaw) * 0.25; pitch += (Math.tanh((eye.y - r.top - r.height / 2) / 380) - pitch) * 0.25
    if (t > next) { blinkAt = t; next = t + 2400 + Math.random() * 4000 }
    mouth += ((t < a.talk ? 0.35 + 0.65 * Math.abs(Math.sin(t / 95)) : 0) - mouth) * 0.6
  }
  if (id in CRITTERS) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
    s.setAttribute('viewBox', '-60 -122 120 135'); s.setAttribute('width', '120'); s.setAttribute('height', '135'); g.innerHTML = CRITTERS[id as CritterId]; s.append(g)
    a.el = s; a.draw = t => { look(t); poseCritter(g, id as CritterId, { t, blink: t - blinkAt < 130, asleep: false, yaw, pitch, walk: a.walk, hop: Math.max(0, 1 - (t - a.hop) / 1200) * (a.hop ? 1 : 0), mouth, glass: false, still }) }
  } else {
    const c = document.createElement('canvas'), g = c.getContext('2d')!, d = new ImageData(FW, FH)
    c.width = FW; c.height = FH
    a.el = c; a.draw = t => { look(t); const b = t - blinkAt, s = { t: still ? 0 : t, blink: b < 200 ? Math.sin((b / 200) * Math.PI) : 0, mouth, yaw: yaw + a.walk * 0.3, pitch, lit: 0, rest: 0 }; if (gray) drawPhoto(gray, s, d.data); else drawFace(id as FaceId, s, d.data); g.putImageData(d, 0, 0) }
  }
  alive.add(a); watch.observe(a.el); a.draw(0)
  return a
}
const swap = (box: Element, a: Alive): Alive => { for (const o of alive) if (box.contains(o.el)) { alive.delete(o); watch.unobserve(o.el) } box.replaceChildren(a.el); return a }
let last = 0
const frame = (t: number) => { requestAnimationFrame(frame); roam(t); if (t - last < (still ? 500 : 66)) return; last = t; for (const a of alive) if (a.seen) a.draw(t) }

// ---------- The hero, with the app's real brain and a small pretend day ----------
let hero: Alive, core: Core
let n = 0
const uid = () => `w${++n}`
const reset = () => {
  const now = Date.now(), add = (title: string, minutes: number): Task => newTask({ title, minutes }, now, uid)
  core = { ...emptyState(now), journal: [], clips: [], meetings: [], tasks: [add('Finish the assignment', 60), add('Read 20 pages', 30)] }
  core.settings = { ...core.settings, theme }
}
const say = (text: string) => { $('said').textContent = text; hero.talk = performance.now() + Math.min(3500, 700 + text.length * 28) }
const ask = (q: string) => { const now = Date.now(), r = answer(q, core, now, uid); for (const a of r.actions) core = reduce(core, a, now, uid); say(r.text) }
$('ask').addEventListener('submit', e => { e.preventDefault(); const i = $<HTMLInputElement>('q'), v = i.value.trim(); if (v) { ask(v); i.value = '' } else i.focus() })
for (const b of document.querySelectorAll<HTMLButtonElement>('.tries button')) b.addEventListener('click', () => ask(b.textContent!))
$('hero').addEventListener('click', () => { const l = character(hero.id).idle; hero.hop = performance.now(); say(l[Math.floor(Math.random() * l.length)]!) })

// ---------- The friend who follows you down the page ----------
let friend: Alive | null = null
const pos = { x: -200, y: 0, tx: 0, rest: 0 }
const roam = (t: number) => {
  if (!friend) return
  const w = friend.el.clientWidth || 112, h = friend.el.clientHeight || 126, right = innerWidth - w - 14
  pos.y = innerHeight - h - 2
  if (still) { pos.x = right; friend.walk = 0 } else {
    if (pos.x < 0) pos.x = right
    const d = pos.tx - pos.x
    if (Math.abs(d) > 2) { friend.walk = Math.sign(d); pos.x += Math.sign(d) * Math.min(1.1, Math.abs(d)); pos.rest = t + 7000 + Math.random() * 9000 }
    else { friend.walk = 0; if (t > pos.rest) pos.tx = innerWidth < 860 || Math.random() < 0.5 ? right : Math.max(14, innerWidth * (0.55 + Math.random() * 0.4) - w) }
  }
  $('friend').style.transform = `translate(${pos.x}px, ${pos.y}px)`
}
const follow = (id: MascotId, gray?: Float32Array) => { friend = swap($('friend'), bring(id, gray)); pos.x = -200; pos.tx = innerWidth - (innerWidth < 860 ? 72 : 130) }

// ---------- Cast ----------
const caps: Record<string, string> = { today: 'One place for the whole day, with a real quote every morning from someone who did the work.', planner: 'Drag anything. When something runs over, flexible blocks move and lunch stays where it is.', workout: 'Plan your split, log a session in a minute, and watch the numbers climb. Rest days count.', journal: 'Two minutes in the evening. Encrypted, with a passcode if you want one.' }
let shot = 'today'
const picture = () => { const i = $<HTMLImageElement>('shotimg'); i.src = `./shots/${theme}-${shot}.png`; i.alt = `The ${shot === 'today' ? 'Today' : shot} page of the app in the ${theme.toUpperCase()} theme`; $('shotcap').textContent = caps[shot]! }
const cast = $('cast')
for (const c of CHARACTERS.filter(c => c.id !== 'custom')) {
  const b = document.createElement('button'); b.type = 'button'; b.dataset.id = c.id; b.setAttribute('aria-pressed', 'false')
  const s = document.createElement('strong'); s.textContent = c.name; const m = document.createElement('small'); m.textContent = c.about
  b.append(bring(c.id).el, s, m); cast.append(b)
  b.addEventListener('click', () => { for (const x of cast.children) x.setAttribute('aria-pressed', String(x === b)); hero = swap($('hero'), bring(c.id)); say(c.line); follow(c.id); $('friend').classList.add('on') })
}
const tabs = [...document.querySelectorAll<HTMLButtonElement>('[role=tab]')]
const choose = (i: number) => { tabs.forEach((t, k) => { t.setAttribute('aria-selected', String(k === i)); t.tabIndex = k === i ? 0 : -1 }); shot = tabs[i]!.dataset.shot!; $('shot').setAttribute('aria-labelledby', tabs[i]!.id); picture() }
tabs.forEach((t, i) => { t.addEventListener('click', () => choose(i)); t.addEventListener('keydown', e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { const k = (i + d + tabs.length) % tabs.length; choose(k); tabs[k]!.focus() } }) })

// ---------- Your own photo, entirely in the browser ----------
$<HTMLInputElement>('photo').addEventListener('change', e => {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  const url = URL.createObjectURL(f), i = new Image()
  i.onload = () => {
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!; c.width = FW; c.height = FH; g.imageSmoothingQuality = 'high'
    const k = Math.max(FW / i.width, FH / i.height); g.drawImage(i, (FW - i.width * k) / 2, Math.min(0, (FH - i.height * k) * 0.25), i.width * k, i.height * k)
    const d = g.getImageData(0, 0, FW, FH).data, gray = toneMap(Float32Array.from({ length: FW * FH }, (_, j) => (0.2126 * d[j * 4]! + 0.7152 * d[j * 4 + 1]! + 0.0722 * d[j * 4 + 2]!) / 255))
    URL.revokeObjectURL(url); swap($('own'), bring('custom', gray)); follow('custom', gray); $('friend').classList.add('on')
  }
  i.onerror = () => { URL.revokeObjectURL(url); $('own').textContent = 'That picture could not be read.' }
  i.src = url
})

// ---------- Two minutes ----------
let ends = 0, ticking = 0
$('go').addEventListener('click', () => {
  if (ticking) { clearInterval(ticking); ticking = 0; $('clock').textContent = '2:00'; $('go').textContent = 'Just 2 minutes'; $('clockt').textContent = 'Write the first sentence'; return }
  ends = Date.now() + 120_000; $('go').textContent = 'Stop'; $('clockt').textContent = 'Go. This tab will wait.'
  ticking = window.setInterval(() => { const s = Math.max(0, Math.ceil((ends - Date.now()) / 1000)); $('clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (!s) { clearInterval(ticking); ticking = 0; $('go').textContent = 'Again'; $('clockt').textContent = 'You started. That was the hard part.' } }, 200)
})

// ---------- Worlds ----------
const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000)
/** Ink on paper, sharp on any screen, drawing itself once. */
const ink = (c: HTMLCanvasElement, seed: number, animate: boolean, at?: (w: number, h: number) => { x: number; y: number; r: number }) => {
  const r = c.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width), h = Math.round(r.height), g = c.getContext('2d')!, run = String((Number(c.dataset.run) || 0) + 1)
  if (!w || !h) return
  c.dataset.run = run; c.width = w * k; c.height = h * k; g.setTransform(k, 0, 0, k, 0, 0)
  const t0 = performance.now(), go = () => { if (c.dataset.run !== run) return; const q = still || !animate ? 1 : Math.min(1, (performance.now() - t0) / 3200); drawFigure(g, seed, w, h, 1 - (1 - q) ** 2, at?.(w, h)); if (q < 1) requestAnimationFrame(go) }
  go()
}
const cover = (fresh = false) => { const c = $<HTMLCanvasElement>('cover'), r = c.parentElement!.getBoundingClientRect(), w = Math.max(1, Math.round(r.width / 3)), h = Math.max(1, Math.round(r.height / 3)); if (theme === 'nerds') { c.style.imageRendering = 'auto'; ink(c, 21, fresh, (W, H) => (W > 860 ? { x: W * 0.8, y: H * 0.46, r: H * 0.62 } : { x: W * 0.62, y: H * 0.3, r: W * 0.72 })); return } c.dataset.run = '0'; c.style.imageRendering = 'pixelated'; if (c.width === w && c.height === h && !fresh) return; c.width = w; c.height = h; const g = c.getContext('2d')!, d = g.createImageData(w, h); drawCover(20, w, h, d.data); g.putImageData(d, 0, 0) }
const world = (t: typeof theme, greet = true) => {
  theme = t; document.documentElement.dataset.theme = t
  for (const b of document.querySelectorAll<HTMLElement>('[data-set]')) b.setAttribute('aria-pressed', String(b.dataset.set === t))
  hero = swap($('hero'), bring(t === 'larpers' ? 'ronin' : 'inky')); reset(); picture(); cover(true)
  if (greet) say(t === 'larpers' ? 'The ember is lit. What are we avoiding today?' : 'Hello! I sharpened the pencils. What shall we do today?')
  try { localStorage.setItem('world', t) } catch { /* private mode */ }
}
for (const b of document.querySelectorAll<HTMLElement>('[data-set]')) b.addEventListener('click', () => world(b.dataset.set as typeof theme))
let saved: string | null = null
try { saved = localStorage.getItem('world') } catch { /* private mode */ }
world(saved === 'nerds' ? 'nerds' : 'larpers')
new ResizeObserver(() => cover()).observe(document.querySelector('.hero')!)
const plates = () => { const a = $<HTMLCanvasElement>('w1'), r = a.getBoundingClientRect(), w = Math.round(r.width / 2.5), h = Math.round(r.height / 2.5); if (!w) return; a.width = w; a.height = h; const g = a.getContext('2d')!, d = g.createImageData(w, h); drawCover(day, w, h, d.data); g.putImageData(d, 0, 0); ink($('w2'), day, true, (W, H) => ({ x: W / 2, y: H / 2, r: H * 0.58 })); const f = figureOf(day); $('fname').textContent = `A bright notebook. A new figure each morning. Today: ${f.name.toLowerCase()}, ${f.formula}` }
new ResizeObserver(plates).observe($('w1').parentElement!)
$('cup').innerHTML = ['...a..b....', '..a..b.....', '...a..b....', '...........', '.########..', '.##########', '.########.#', '.########.#', '.##########', '..######...', '...........', '##########.'].flatMap((r, y) => [...r].map((c, x) => (c === '.' ? '' : `<rect x="${x}" y="${y}" width="1.02" height="1.02"${c === '#' ? '' : ` class="s ${c}"`}/>`))).join('')
addEventListener('pointermove', e => { eye.x = e.clientX; eye.y = e.clientY }, { passive: true })
addEventListener('scroll', () => { if (friend) $('friend').classList.toggle('on', scrollY > innerHeight * 0.6) }, { passive: true })
// The button for the visitor's own device comes first
const mine = /Android/i.test(navigator.userAgent) ? 'android' : /Win/.test(navigator.platform) ? 'win' : 'mac', first = document.querySelector(`[data-dl=${mine}]`)!
for (const b of document.querySelectorAll('[data-dl]')) b.classList.toggle('hot', b === first)
first.parentElement!.prepend(first)
if (mine === 'android') document.querySelector('#download .cards')!.prepend($('android'))
follow('ronin'); requestAnimationFrame(frame)
