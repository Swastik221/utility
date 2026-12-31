/** A mathematical figure a day, for the NERDS world. Each is a real curve with its real formula, chosen by a number. */
export type Pt = readonly [number, number]
export interface Stroke { pts: Pt[]; tone: 0 | 1; w: number; close?: boolean }
export interface Figure { name: string; formula: string; strokes: Stroke[]; dots: Array<{ x: number; y: number; r: number; tone: 0 | 1 }> }

const TAU = Math.PI * 2
const h1 = (n: number, s: number) => { const q = Math.sin(n * 91.7 + s * 47.3) * 43758.5453; return q - Math.floor(q) }
const line = (n: number, f: (t: number) => Pt): Pt[] => Array.from({ length: n + 1 }, (_, i) => f(i / n))
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
const pick = <T,>(l: readonly T[], r: number): T => l[Math.min(l.length - 1, Math.floor(r * l.length))]!

const MAKE: Array<(r: (n: number) => number) => Figure> = [
  r => { // Rose curve
    const [n, d] = pick([[5, 7], [7, 4], [8, 5], [6, 5], [7, 8], [9, 7], [5, 3]] as const, r(1))
    const turns = d * (n * d % 2 ? 1 : 2)
    return { name: 'Rose curve', formula: `r = cos(${n}θ/${d})`, dots: [], strokes: [{ tone: 0, w: 1.5, pts: line(1800, t => { const a = t * turns * Math.PI, q = Math.cos((n / d) * a); return [q * Math.cos(a), q * Math.sin(a)] }) }] }
  },
  r => { // Spirograph
    const [R, k] = pick([[96, 52], [105, 39], [105, 51], [96, 44], [105, 27], [96, 28]] as const, r(1)), d = 0.62 + r(2) * 0.5
    const g = gcd(R, k), turns = k / g, m = R - k + k * d, at = (q: number) => (t: number): Pt => { const a = t * turns * TAU; return [((R - k) * Math.cos(a) + k * q * Math.cos(((R - k) / k) * a)) / m, ((R - k) * Math.sin(a) - k * q * Math.sin(((R - k) / k) * a)) / m] }
    return { name: 'Hypotrochoid', formula: `R = ${R}, r = ${k}, d = ${d.toFixed(2)}`, dots: [], strokes: [{ tone: 0, w: 1.4, pts: line(turns * 140, at(d)) }, { tone: 1, w: 1.4, pts: line(turns * 140, at(d * 0.55)) }] }
  },
  r => { // Harmonograph
    const a = pick([2, 3, 3, 4], r(1)), b = pick([3, 2, 4, 5], r(1)), p = r(2) * Math.PI, det = 0.004 + r(3) * 0.012
    return { name: 'Harmonograph', formula: `x = sin(${a}t)·e^(−t/60), y = sin(${b}t + φ)·e^(−t/60)`, dots: [], strokes: [{ tone: 0, w: 1.1, pts: line(5200, t => { const q = t * 150, e = Math.exp(-q / 60); return [Math.sin((a + det) * q) * e, Math.sin(b * q + p) * e] }) }] }
  },
  r => { // Phyllotaxis
    const n = 420 + Math.floor(r(1) * 260), ang = Math.PI * (3 - Math.sqrt(5))
    return { name: 'Phyllotaxis', formula: 'θ = n · 137.508°, r = c√n', strokes: [], dots: Array.from({ length: n }, (_, i) => { const q = Math.sqrt(i / n); return { x: q * Math.cos(i * ang), y: q * Math.sin(i * ang), r: 0.008 + q * 0.021, tone: (i % 8 < 3 ? 1 : 0) as 0 | 1 } }) }
  },
  r => { // Maurer rose
    const n = pick([6, 4, 7, 5, 2], r(1)), d = pick([71, 97, 29, 47, 39], r(2)), at = (q: number): Pt => { const k = (q * d * Math.PI) / 180, m = Math.sin(n * k); return [m * Math.cos(k), m * Math.sin(k)] }
    return { name: 'Maurer rose', formula: `r = sin(${n}θ), step ${d}°`, dots: [], strokes: [{ tone: 1, w: 0.9, pts: line(360, t => at(Math.round(t * 360))) }, { tone: 0, w: 1.9, pts: line(900, t => { const k = t * TAU, m = Math.sin(n * k); return [m * Math.cos(k), m * Math.sin(k)] }) }] }
  },
  r => { // Superformula, nested
    const m = pick([5, 6, 7, 8, 3], r(1)), n1 = 0.35 + r(2) * 0.6, n2 = 0.8 + r(3) * 1.1
    const at = (s: number) => (t: number): Pt => { const a = t * TAU, q = (Math.abs(Math.cos((m * a) / 4)) ** n2 + Math.abs(Math.sin((m * a) / 4)) ** n2) ** (-1 / n1); return [q * s * Math.cos(a + s * 0.9), q * s * Math.sin(a + s * 0.9)] }
    return { name: 'Superformula', formula: `m = ${m}, n₁ = ${n1.toFixed(2)}, n₂ = ${n2.toFixed(2)}`, dots: [], strokes: Array.from({ length: 17 }, (_, i) => ({ tone: (i % 4 === 0 ? 1 : 0) as 0 | 1, w: 1.3, close: true, pts: line(260, at((i + 1) / 17)) })) }
  },
  r => { // Lissajous family
    const a = pick([3, 5, 4, 5], r(1)), b = pick([4, 4, 5, 6], r(1))
    return { name: 'Lissajous family', formula: `x = sin(${a}t + δ), y = sin(${b}t)`, dots: [], strokes: Array.from({ length: 9 }, (_, i) => ({ tone: (i === 4 ? 1 : 0) as 0 | 1, w: i === 4 ? 2.4 : 0.9, close: true, pts: line(500, t => [Math.sin(a * t * TAU + (i / 9) * 0.55 + r(2) * 2) * 0.92, Math.sin(b * t * TAU) * 0.92]) })) }
  },
  r => { // Dragon curve
    let s = [1]; for (let i = 0; i < 10; i++) s = [...s, 1, ...s.slice().reverse().map(x => -x)]
    let x = 0, y = 0, a = Math.floor(r(1) * 4) * (Math.PI / 2); const p: Pt[] = [[0, 0]]
    const go = () => { x += Math.cos(a); y += Math.sin(a); p.push([x, y]) }
    go(); for (const t of s) { a += (t * Math.PI) / 2; go() }
    const xs = p.map(q => q[0]), ys = p.map(q => q[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, k = Math.max(Math.max(...xs) - cx, Math.max(...ys) - cy)
    return { name: 'Heighway dragon', formula: 'L → L+R, R → L−R, 11 folds', dots: [], strokes: [{ tone: 0, w: 1.5, pts: p.map(q => [(q[0] - cx) / k, (q[1] - cy) / k] as const) }] }
  }
]
export const figureOf = (seed: number): Figure => MAKE[seed % MAKE.length]!(n => h1(n, (seed * 13.37) % 997))

/** Flat, confident papers. Ink is always dark enough to read on all of them. */
export const PAPERS = [{ bg: '#ffd84f', grid: '#eec12c', alt: '#d9480f' }, { bg: '#b9a9f7', grid: '#a793f0', alt: '#ffffff' }, { bg: '#8fdcc0', grid: '#74cbab', alt: '#5346c0' }, { bg: '#ffab91', grid: '#f7947a', alt: '#ffffff' }, { bg: '#a5cdfa', grid: '#8bbbf0', alt: '#d6336c' }] as const
export const INK = '#171b34'
export const paperOf = (seed: number) => PAPERS[Math.floor(seed / 3) % PAPERS.length]!

/** Draws graph paper and as much of the figure as `done` (0 to 1) allows. Sizes are in CSS pixels. */
export const drawFigure = (g: CanvasRenderingContext2D, seed: number, w: number, h: number, done: number, at = { x: w - Math.min(h * 0.78, w * 0.3), y: h * 0.52, r: h * 0.66 }): void => {
  const p = paperOf(seed), f = figureOf(seed), step = 22
  g.fillStyle = p.bg; g.fillRect(0, 0, w, h)
  g.lineWidth = 1
  for (let x = 0, i = 0; x <= w; x += step, i++) { g.strokeStyle = p.grid; g.globalAlpha = i % 5 ? 0.55 : 1; g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h); g.stroke() }
  for (let y = 0, i = 0; y <= h; y += step, i++) { g.globalAlpha = i % 5 ? 0.55 : 1; g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); g.stroke() }
  g.globalAlpha = 1; g.lineJoin = 'round'; g.lineCap = 'round'
  const X = (v: number) => at.x + v * at.r, Y = (v: number) => at.y + v * at.r, all = f.strokes.length
  f.strokes.forEach((s, i) => {
    const part = Math.min(1, Math.max(0, done * (1 + (all - 1) * 0.15) - (i / Math.max(1, all)) * (all > 1 ? 0.15 * (all - 1) : 0)))
    const n = Math.floor(s.pts.length * part)
    if (n < 2) return
    g.strokeStyle = s.tone ? p.alt : INK; g.lineWidth = s.w; g.beginPath()
    for (let k = 0; k < n; k++) { const q = s.pts[k]!; if (k) g.lineTo(X(q[0]), Y(q[1])); else g.moveTo(X(q[0]), Y(q[1])) }
    if (s.close && part === 1) g.closePath()
    g.stroke()
  })
  f.dots.slice(0, Math.floor(f.dots.length * done)).forEach(d => { g.fillStyle = d.tone ? p.alt : INK; g.beginPath(); g.arc(X(d.x), Y(d.y), d.r * at.r, 0, TAU); g.fill() })
}
