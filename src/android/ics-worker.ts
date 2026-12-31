import { readCalendar } from '@shared/ics'
// Runs on its own, so a broken or hostile calendar can be stopped without touching the app.
self.onmessage = (e: MessageEvent<{ text: string; from: number; to: number }>) => {
  try { postMessage({ ok: true, meetings: readCalendar(e.data.text, e.data.from, e.data.to) }) } catch { postMessage({ ok: false }) }
}
