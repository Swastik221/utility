import { readCalendar } from './calendar'
// Runs alone in its own process. If a hostile calendar hangs or exhausts it, only this process is lost.
process.parentPort.once('message', e => {
  const { text, from, to } = e.data as { text: string; from: number; to: number }
  let out: unknown
  try { out = { ok: true, meetings: readCalendar(text, from, to) } } catch { out = { ok: false } }
  process.parentPort.postMessage(out)
})
