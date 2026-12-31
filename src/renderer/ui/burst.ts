/** A small reward at the spot where something was finished: embers in the dark world, symbols in the light one. */
export const burst = (x: number, y: number, big = false): void => {
  const root = document.documentElement
  if (root.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches || !x) return
  const dark = root.dataset.theme === 'larpers', n = big ? 26 : 13, signs = ['+', '×', '○', '△', 'π', '∑', '√', '∞'], inks = ['#5346c0', '#e8590c', '#0ca678', '#d6336c', '#f2b705']
  for (let i = 0; i < n; i++) {
    const e = document.createElement('i'), a = dark ? -Math.PI / 2 + (Math.random() - 0.5) * 2 : Math.random() * Math.PI * 2, d = (big ? 70 : 34) + Math.random() * (big ? 90 : 44), s = dark ? 4 + Math.floor(Math.random() * 3) * 2 : 0
    e.setAttribute('aria-hidden', 'true')
    e.style.cssText = `position:fixed;left:${x}px;top:${y}px;z-index:90;pointer-events:none;${dark ? `width:${s}px;height:${s}px;background:${['#f05a3c', '#ff9a5c', '#ece6da'][i % 3]}` : `font:800 ${15 + Math.random() * 9}px 'Recursive Variable',sans-serif;color:${inks[i % inks.length]};translate:-50% -50%;font-style:normal`}`
    if (!dark) e.textContent = signs[i % signs.length]!
    document.body.append(e)
    const dx = Math.cos(a) * d, dy = Math.sin(a) * d
    e.animate(dark ? [{ transform: 'none', opacity: 1 }, { transform: `translate(${dx * 0.5}px, ${dy * 0.8}px)`, opacity: 1, offset: 0.5 }, { transform: `translate(${dx * 0.7}px, ${dy * 1.25}px)`, opacity: 0 }] : [{ transform: 'scale(.3)', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) rotate(${(Math.random() - 0.5) * 200}deg)`, opacity: 1, offset: 0.55 }, { transform: `translate(${dx * 1.1}px, ${dy * 1.1 + 34}px) rotate(${(Math.random() - 0.5) * 300}deg)`, opacity: 0 }], { duration: 750 + Math.random() * 450, easing: 'cubic-bezier(.15,.8,.35,1)' }).onfinish = () => e.remove()
  }
}
