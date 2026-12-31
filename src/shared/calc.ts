/** A small arithmetic parser. No eval, so typed text can never run as code. */
const UNITS: Record<string, [string, number]> = {
  mm: ['len', 0.001], cm: ['len', 0.01], m: ['len', 1], km: ['len', 1000], in: ['len', 0.0254], ft: ['len', 0.3048], yd: ['len', 0.9144], mi: ['len', 1609.344],
  g: ['mass', 0.001], kg: ['mass', 1], lb: ['mass', 0.45359237], lbs: ['mass', 0.45359237], oz: ['mass', 0.028349523125],
  ml: ['vol', 0.001], l: ['vol', 1], cup: ['vol', 0.2365882365], cups: ['vol', 0.2365882365],
  min: ['time', 60], h: ['time', 3600], hr: ['time', 3600], hours: ['time', 3600], s: ['time', 1], days: ['time', 86400],
  kb: ['data', 1e3], mb: ['data', 1e6], gb: ['data', 1e9], tb: ['data', 1e12]
}

const round = (n: number): number => Number(n.toPrecision(12))

const convert = (input: string): number | null | undefined => {
  const m = /^(-?[\d.,]+)\s*°?\s*([a-z]+)\s+(?:to|in|as)\s+°?\s*([a-z]+)$/i.exec(input.trim())
  if (!m) return undefined
  const n = Number(m[1]!.replace(/,/g, ''))
  const a = m[2]!.toLowerCase()
  const b = m[3]!.toLowerCase()
  if (!Number.isFinite(n)) return null
  if (a === 'c' && b === 'f') return round(n * 1.8 + 32)
  if (a === 'f' && b === 'c') return round((n - 32) / 1.8)
  const x = UNITS[a]
  const y = UNITS[b]
  return x && y && x[0] === y[0] ? round((n * x[1]) / y[1]) : null
}

export const calculate = (raw: string): number | null => {
  if (raw.length > 200) return null
  const converted = convert(raw)
  if (converted !== undefined) return converted
  const s = raw.toLowerCase().replace(/,/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/(\d+(?:\.\d+)?)\s*%\s*of\b/g, '($1/100)*').replace(/\s+/g, '')
  if (!s || /[^\d.+\-*/^%()]/.test(s)) return null
  let i = 0
  let depth = 0
  const fail = Symbol('fail')
  const factor = (): number => {
    if (++depth > 100) throw fail
    let v: number
    if (s[i] === '-') { i++; v = -power() }
    else if (s[i] === '+') { i++; v = power() }
    else if (s[i] === '(') { i++; v = sum(); if (s[i++] !== ')') throw fail }
    else {
      const m = /^\d+\.?\d*|^\.\d+/.exec(s.slice(i))
      if (!m) throw fail
      i += m[0].length
      v = Number(m[0])
    }
    while (s[i] === '%') { i++; v /= 100 }
    depth--
    return v
  }
  const power = (): number => { const v = factor(); if (s[i] === '^') { i++; return v ** power() } return v }
  const product = (): number => {
    let v = power()
    while (s[i] === '*' || s[i] === '/') { const op = s[i++]; const w = power(); v = op === '*' ? v * w : v / w }
    return v
  }
  const sum = (): number => {
    let v = product()
    while (s[i] === '+' || s[i] === '-') {
      const op = s[i++]
      const at = i
      const w = product()
      const percent = /^[\d.]+%$/.test(s.slice(at, i))
      const x = percent ? v * w : w
      v = op === '+' ? v + x : v - x
    }
    return v
  }
  try {
    const v = sum()
    return i === s.length && Number.isFinite(v) ? round(v) : null
  } catch (e) {
    if (e === fail) return null
    throw e
  }
}
