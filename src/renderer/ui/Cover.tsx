import { useEffect, useRef, useState } from 'react'
import { ditherImage, drawCover, SCENE_NAMES, sceneOf } from '../art/cover'

/** A dithered landscape, or your own photo in the same grain. Redrawn only when its size or seed changes. */
export const Cover = ({ seed, photo, height }: { seed: number; photo?: string | null; height: number }) => {
  const ref = useRef<HTMLCanvasElement>(null)
  const [w, setW] = useState(0)
  useEffect(() => { const ro = new ResizeObserver(([e]) => setW(Math.round(e!.contentRect.width / 2))); ro.observe(ref.current!.parentElement!); return () => ro.disconnect() }, [])
  useEffect(() => {
    const c = ref.current!, h = Math.round(height / 2)
    if (!w) return
    let gone = false
    c.width = w; c.height = h
    const g = c.getContext('2d', { willReadFrequently: true })!
    if (!photo) { const d = g.createImageData(w, h); drawCover(seed, w, h, d.data); g.putImageData(d, 0, 0); return }
    const img = new Image()
    img.onload = () => {
      if (gone) return
      const k = Math.max(w / img.width, h / img.height)
      g.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k)
      const d = g.getImageData(0, 0, w, h); ditherImage(d.data, w); g.putImageData(d, 0, 0)
    }
    img.src = photo
    return () => { gone = true }
  }, [seed, photo, w, height])
  return <canvas ref={ref} role="img" aria-label={photo ? 'Your cover picture' : SCENE_NAMES[sceneOf(seed)]} style={{ width: '100%', height, display: 'block', imageRendering: 'pixelated' }} />
}
