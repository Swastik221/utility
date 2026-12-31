import { useEffect, useRef, useState } from 'react'
import { drawFigure, figureOf } from '../art/figure'
import { useReduced } from './bridge'

let shown = -1
/** The day's figure on graph paper. It draws itself once, then stays still. */
export const FigureCover = ({ seed, height }: { seed: number; height: number }) => {
  const ref = useRef<HTMLCanvasElement>(null), [w, setW] = useState(0), still = useReduced()
  useEffect(() => { const ro = new ResizeObserver(([e]) => setW(Math.round(e!.contentRect.width))); ro.observe(ref.current!.parentElement!); return () => ro.disconnect() }, [])
  useEffect(() => {
    if (!w) return
    const c = ref.current!, k = Math.min(2, devicePixelRatio || 1), g = c.getContext('2d')!
    c.width = w * k; c.height = height * k; g.setTransform(k, 0, 0, k, 0, 0)
    if (still || shown === seed) { drawFigure(g, seed, w, height, 1); return }
    shown = seed
    let raf = 0; const t0 = performance.now()
    const go = (t: number) => { const q = Math.min(1, (t - t0) / 2600); drawFigure(g, seed, w, height, 1 - (1 - q) ** 2); if (q < 1) raf = requestAnimationFrame(go) }
    raf = requestAnimationFrame(go)
    return () => cancelAnimationFrame(raf)
  }, [seed, w, height, still])
  const f = figureOf(seed)
  return <canvas ref={ref} role="img" aria-label={`${f.name}, ${f.formula}`} style={{ width: '100%', height, display: 'block' }} />
}
