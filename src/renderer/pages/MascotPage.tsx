import { useEffect, useRef, useState } from 'react'
import { CHARACTERS } from '@shared/voice'
import { act, command, useState$ } from '../ui/bridge'
import { Btn, Field, Head, Icon, Modal, Seg, Toggle } from '../ui/kit'
import { Mascot } from '../ui/Mascot'
import { media } from '../ui/media'

const RATIO = 1.125
/** Choose which part of a photo becomes the face. The preview is the real thing, already alive. */
const Cropper = ({ token, close }: { token: string; close: () => void }) => {
  const [img, setImg] = useState<HTMLImageElement | null>(null), [name, setName] = useState('My hero')
  const [c, set] = useState({ x: 0, y: 0, size: 1 }), [preview, setPreview] = useState<string | null>(null)
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null)
  const W = 300, phone = useState$().platform === 'android'
  useEffect(() => { const i = new Image(); i.onload = () => { const max = Math.min(1, i.height / RATIO / i.width), size = max * 0.8; set({ size, x: (1 - size) / 2, y: Math.max(0, Math.min(1 - (size * i.width * RATIO) / i.height, 0.08)) }); setImg(i) }; i.src = media('images', token) }, [token])
  const max = img ? Math.min(1, img.height / RATIO / img.width) : 1, tall = img ? (c.size * img.width * RATIO) / img.height : 0
  const fit = (n: typeof c) => { if (!img) return; const size = Math.min(max, Math.max(0.08, n.size)), th = (size * img.width * RATIO) / img.height; set({ size, x: Math.min(1 - size, Math.max(0, n.x)), y: Math.min(1 - th, Math.max(0, n.y)) }) }
  useEffect(() => {
    if (!img) return
    const t = setTimeout(() => { const k = document.createElement('canvas'); k.width = 128; k.height = 144; k.getContext('2d')!.drawImage(img, c.x * img.width, c.y * img.height, c.size * img.width, c.size * img.width * RATIO, 0, 0, 128, 144); setPreview(k.toDataURL()) }, 80)
    return () => clearTimeout(t)
  }, [img, c])
  if (!img) return null
  const h = (W * img.height) / img.width, k = Math.min(1, 340 / h)
  return <Modal wide title="Frame the face" close={close}><div className="crop">
    <div className="frame" style={{ width: W * k, height: h * k }} tabIndex={0} aria-label="Photo. Use the arrow keys to move the frame" onKeyDown={e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); fit({ ...c, x: c.x + d[0]! * 0.01, y: c.y + d[1]! * 0.01 }) } }}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, cx: c.x, cy: c.y } }} onPointerMove={e => { const d = drag.current; if (d) fit({ ...c, x: d.cx + (e.clientX - d.x) / (W * k), y: d.cy + (e.clientY - d.y) / (h * k) }) }} onPointerUp={() => { drag.current = null }}>
      <img src={img.src} alt="" draggable={false} /><i style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.size * 100}%`, height: `${tall * 100}%` }} /></div>
    <div className="col grow" style={{ alignItems: 'center' }}>{preview && <Mascot id="custom" photo={preview} size={190} follow />}<p className="small soft">{phone ? 'It is already alive.' : 'Move your mouse. It is already watching.'}</p></div></div>
    <Field label="Size of the frame"><input type="range" min={0.08} max={max} step={0.005} value={c.size} onChange={e => { const size = Number(e.target.value), d = (c.size - size) / 2; fit({ size, x: c.x + d, y: c.y + d * (tall / c.size) }) }} /></Field>
    <Field label="Name"><input maxLength={40} value={name} onChange={e => setName(e.target.value)} /></Field>
    <p className="small soft">The photo stays on this device. Use pictures you are allowed to use, and keep other people's faces to yourself.</p>
    <div className="row between"><Btn onClick={close}>Cancel</Btn><Btn k="hot" onClick={() => void command({ type: 'face.save', token, name, x: c.x, y: c.y, size: c.size }).then(r => { if (r.ok) close() })}>Bring them to life</Btn></div>
  </Modal>
}

export const MascotPage = () => {
  const s = useState$(), set = s.settings
  const [token, setToken] = useState<string | null>(null)
  const put = (patch: Partial<typeof set>) => void act({ type: 'settings.patch', patch })
  const face = set.customFace && media('images', set.customFace)
  const chooseFace = () => void command({ type: 'image.pick', use: 'face' }).then(r => { if (r.token) setToken(r.token) })
  const group = (world: 'larpers' | 'nerds') => CHARACTERS.filter(c => c.world === world && c.id !== 'custom').map(c => <button key={c.id} type="button" aria-pressed={set.mascot === c.id} onClick={() => put({ mascot: c.id })}><Mascot id={c.id} size={92} follow /><strong>{c.name}</strong><span className="small soft">{c.about}</span></button>)
  return <div className="page">
    <Head title="Mascot" sub="They float over your other apps, hold your plan, and tell you when to rest."><Btn k="hot" onClick={() => put({ mascotOut: !set.mascotOut })}>{set.mascotOut ? 'Call back' : 'Send out'}</Btn></Head>
    <h2>Faces</h2><div className="cast">{group('larpers')}
      <button type="button" aria-pressed={set.mascot === 'custom'} onClick={() => (face ? put({ mascot: 'custom' }) : chooseFace())}>{face ? <Mascot id="custom" photo={face} size={92} follow /> : <span className="slot"><Icon n="plus" size={26} /></span>}<strong>{face ? set.customFaceName : 'Your own hero'}</strong><span className="small soft">{face ? 'Made from your photo' : 'Turn any photo into a living pixel face'}</span></button></div>
    {face && <div><Btn k="sm" onClick={chooseFace}>Choose a different photo</Btn></div>}
    <h2>Critters</h2><div className="cast">{group('nerds')}</div>
    <h2>Behaviour</h2><div className="stack">
      <div className="row between setting"><span>Size on screen</span><Seg label="Size" value={set.mascotSize} set={mascotSize => put({ mascotSize })} options={[['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']]} /></div>
      <Toggle label="Wander along the edges" hint="Turn this off and they stay where you put them." on={set.wander} set={wander => put({ wander })} />
      <Toggle label="Quiet mode" hint="No messages until you turn it off." on={set.quiet} set={quiet => put({ quiet })} />
      {s.platform !== 'android' && <Toggle label="Hide from screen sharing and recordings" hint="You still see them. Most meeting and recording apps will not." on={set.hideFromCapture} set={hideFromCapture => put({ hideFromCapture })} />}</div>
    {token && <Cropper token={token} close={() => { void command({ type: 'image.drop', token }, true); setToken(null) }} />}
  </div>
}
