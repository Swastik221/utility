/** The NERDS companions: soft vector characters, moved by a few numbers per frame. */
export type CritterId = 'inky' | 'cat' | 'bunny' | 'hamster'
export interface CritterState { t: number; blink: boolean; asleep: boolean; yaw: number; pitch: number; walk: number; hop: number; mouth: number; glass: boolean; still: boolean }

const face = (y: number, d: string, gap = 11, r = 8) => `<g data-p="open"><circle cx="${-gap}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${gap}" cy="${y}" r="${r}" fill="#fff"/><circle data-p="pupil" data-x="${-gap}" data-y="${y}" r="${r * 0.54}" fill="${d}"/><circle data-p="pupil" data-x="${gap}" data-y="${y}" r="${r * 0.54}" fill="${d}"/></g><path data-p="shut" d="M${-gap - 6} ${y}q6 5 12 0M${gap - 6} ${y}q6 5 12 0" fill="none" stroke="${d}" stroke-width="2.6" stroke-linecap="round"/>`
const specs = (y: number, gap: number, r: number, c: string) => `<g fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"><circle cx="${-gap}" cy="${y}" r="${r}"/><circle cx="${gap}" cy="${y}" r="${r}"/><path d="M${-gap + r} ${y - 1}q${gap - r} -3 ${2 * (gap - r)} 0"/></g>`
const glass = '<g data-p="glass"><path d="M-54-26h18l-2.500 24h-13z" fill="#E6F1FB" stroke="#378ADD" stroke-width="1.6"/><path d="M-52.700-16h15.400l-1.500 13h-12.400z" fill="#85B7EB"/></g>'

/** Drawn with the feet on y = 0, inside a box from -60 to 60 across and -112 to 8 down. */
export const CRITTERS: Record<CritterId, string> = {
  inky: `${[-27, -10, 10, 27].map(x => `<path data-p="arm" data-x="${x}" fill="none" stroke="#6E66D1" stroke-width="12" stroke-linecap="round"/>`).join('')}<path d="M-38-46C-38-74-20-88 0-88S38-74 38-46C38-26 24-18 0-18S-38-26-38-46Z" fill="#7F77DD"/><path d="M-26-66C-20-79-8-83 0-83" fill="none" stroke="#A9A3EC" stroke-width="5" stroke-linecap="round"/>${face(-48, '#26215C', 13, 9.5)}${specs(-48, 13, 12, '#26215C')}<circle cx="-27" cy="-35" r="4" fill="#ED93B1" opacity=".7"/><circle cx="27" cy="-35" r="4" fill="#ED93B1" opacity=".7"/><ellipse data-p="mouth" cx="0" cy="-31" rx="5" ry="2" fill="#26215C"/>${glass}`,
  cat: `<path data-p="tail" fill="none" stroke="#C9552C" stroke-width="9" stroke-linecap="round"/><path d="M-25-20C-25-40-14-46 0-46S25-40 25-20 14 0 0 0-25-2-25-20Z" fill="#F0997B"/><ellipse cx="0" cy="-16" rx="13" ry="13" fill="#F9D9CC"/><ellipse data-p="foot" data-x="-12" rx="9.5" ry="6" fill="#F9D9CC"/><ellipse data-p="foot" data-x="12" rx="9.500" ry="6" fill="#F9D9CC"/><path d="M-27-62L-25-89Q-24-92-21-90L-5-76ZM27-62L25-89Q24-92 21-90L5-76Z" fill="#F0997B"/><path d="M-22-70L-21-83L-12-75ZM22-70L21-83L12-75Z" fill="#C9552C"/><ellipse cy="-58" rx="29" ry="24" fill="#F0997B"/><path d="M-5-80v8M0-81v10M5-80v8" stroke="#C9552C" stroke-width="3" stroke-linecap="round"/>${face(-59, '#4A1B0C', 12, 8)}<path d="M-3.500-50h7l-3.500 4z" fill="#4A1B0C"/><path d="M-6-43.500q3 3.500 6 0q3 3.500 6 0M-36-55l11 2M-36-47l11-1M36-55l-11 2M36-47l-11-1" fill="none" stroke="#4A1B0C" stroke-width="1.8" stroke-linecap="round"/><ellipse data-p="mouth" cx="0" cy="-40" rx="4" ry="0" fill="#4A1B0C"/>${glass}`,
  bunny: `<g data-p="ears"><path d="M-17-66C-24-96-19-110-12-110S-3-92-5-68ZM17-66C24-96 19-110 12-110S3-92 5-68Z" fill="#F4C0D1"/><path d="M-13-72C-17-92-15-102-12-102S-7-90-8-73ZM13-72C17-92 15-102 12-102S7-90 8-73Z" fill="#D9749A"/></g><circle cx="24" cy="-12" r="8" fill="#FDF1F5"/><path d="M-23-18C-23-36-13-42 0-42S23-36 23-18 13 0 0 0-23-2-23-18Z" fill="#F4C0D1"/><ellipse cx="0" cy="-15" rx="12" ry="12" fill="#FDF1F5"/><ellipse data-p="foot" data-x="-12" rx="11" ry="6" fill="#FDF1F5"/><ellipse data-p="foot" data-x="12" rx="11" ry="6" fill="#FDF1F5"/><ellipse cy="-54" rx="27" ry="23" fill="#F4C0D1"/>${face(-56, '#4B1528', 12, 8)}<path d="M-3.500-47h7l-3.500 3.500z" fill="#993556"/><path d="M0-43.500v3.500q-4 3-7 0M0-40q4 3 7 0" fill="none" stroke="#993556" stroke-width="1.8" stroke-linecap="round"/><circle cx="-19" cy="-46" r="4" fill="#ED93B1"/><circle cx="19" cy="-46" r="4" fill="#ED93B1"/><ellipse data-p="mouth" cx="0" cy="-36" rx="4" ry="0" fill="#993556"/>${glass}`,
  hamster: `<circle cx="-22" cy="-70" r="9" fill="#B96F2E"/><circle cx="22" cy="-70" r="9" fill="#B96F2E"/><circle cx="-22" cy="-70" r="4.500" fill="#F2B8A0"/><circle cx="22" cy="-70" r="4.500" fill="#F2B8A0"/><path d="M-36-34C-36-64-22-76 0-76S36-64 36-34 22 0 0 0-36-4-36-34Z" fill="#DB9A55"/><path d="M-24-24C-24-42-13-48 0-48S24-42 24-24 14-2 0-2-24-6-24-24Z" fill="#FFF3E2"/><g data-p="cheeks"><ellipse cx="-22" cy="-42" rx="12" ry="10" fill="#FFF3E2"/><ellipse cx="22" cy="-42" rx="12" ry="10" fill="#FFF3E2"/><circle cx="-25" cy="-41" r="4" fill="#F2A58C"/><circle cx="25" cy="-41" r="4" fill="#F2A58C"/></g>${face(-54, '#3D2A14', 12, 7.5)}<path d="M-3-46h6l-3 3z" fill="#8A4B22"/><path d="M-5-40.500q2.500 3 5 0q2.500 3 5 0" fill="none" stroke="#3D2A14" stroke-width="1.8" stroke-linecap="round"/><ellipse data-p="mouth" cx="0" cy="-37" rx="4" ry="0" fill="#3D2A14"/><circle data-p="paw" data-x="-11" r="5.500" fill="#F2B8A0"/><circle data-p="paw" data-x="11" r="5.500" fill="#F2B8A0"/><ellipse data-p="foot" data-x="-13" rx="9" ry="5" fill="#F2B8A0"/><ellipse data-p="foot" data-x="13" rx="9" ry="5" fill="#F2B8A0"/>${glass}`
}

export const poseCritter = (g: SVGGElement, id: CritterId, s: CritterState): void => {
  const all = (p: string) => g.querySelectorAll<SVGElement>(`[data-p="${p}"]`)
  const num = (e: SVGElement, k: string) => Number(e.dataset[k])
  const wave = (f: number, a: number, o = 0) => (s.still ? 0 : Math.sin(s.t / f + o) * a)
  const stride = s.walk ? s.t / 110 : 0
  const jump = Math.abs(Math.sin(s.t / 120)) * 16 * s.hop + (s.walk ? (id === 'bunny' ? Math.abs(Math.sin(stride * 0.62)) * 16 : Math.abs(Math.sin(stride)) * 2.5) : 0)
  const breathe = s.still ? 0 : Math.sin(s.t / (s.asleep ? 1300 : 850)) * 0.016
  g.setAttribute('transform', `translate(0 ${(-jump).toFixed(1)}) rotate(${(s.walk * 4).toFixed(1)}) scale(${(1 - breathe).toFixed(3)} ${(1 + breathe).toFixed(3)})`)
  const shut = s.blink || s.asleep
  for (const e of all('open')) e.style.display = shut ? 'none' : ''
  for (const e of all('shut')) e.style.display = shut ? '' : 'none'
  for (const e of all('pupil')) { e.setAttribute('cx', (num(e, 'x') + s.yaw * 3.6).toFixed(1)); e.setAttribute('cy', (num(e, 'y') + s.pitch * 3).toFixed(1)) }
  for (const e of all('mouth')) e.setAttribute('ry', (Math.max(id === 'inky' ? 1.8 : 0, s.mouth * 6.5)).toFixed(1))
  for (const e of all('glass')) e.style.display = s.glass ? '' : 'none'
  all('arm').forEach((e, i) => {
    const x = num(e, 'x'), w = s.walk ? Math.sin(stride + i * 1.6) * 8 : wave(720, 3.4, i)
    e.setAttribute('d', s.glass && i === 0 ? 'M-20-26Q-34-14-43-14' : `M${x * 0.75}-28Q${(x * 1.12 + w).toFixed(1)}-14 ${(x * 1.32 + w).toFixed(1)}-4`)
  })
  all('foot').forEach((e, i) => {
    const step = s.walk && id !== 'bunny' ? stride + i * Math.PI : 0
    e.setAttribute('cx', (num(e, 'x') + (step ? Math.sin(step) * 6 : 0)).toFixed(1)); e.setAttribute('cy', (-5 - (step ? Math.max(0, Math.cos(step)) * 5 : 0)).toFixed(1))
  })
  all('paw').forEach((e, i) => { e.setAttribute('cx', num(e, 'x').toFixed(1)); e.setAttribute('cy', (-27 + (s.walk ? Math.sin(stride * 1.6 + i * Math.PI) * 5 : wave(500, 1.6, i * 2))).toFixed(1)) })
  for (const e of all('tail')) { const w = wave(620, 10); e.setAttribute('d', `M18-12Q46-8 ${(41 + w * 0.5).toFixed(1)} ${(-34 + w * 0.3).toFixed(1)}T${(47 + w).toFixed(1)}-60`) }
  for (const e of all('ears')) e.setAttribute('transform', `rotate(${(s.walk ? Math.sin(stride) * 7 : s.asleep ? 12 : wave(1200, 3)).toFixed(1)} 0 -64)`)
  for (const e of all('cheeks')) e.setAttribute('transform', `translate(0 -42) scale(${(1 + s.mouth * 0.16 + wave(260, 0.012)).toFixed(3)}) translate(0 42)`)
}
