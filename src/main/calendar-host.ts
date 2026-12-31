import { utilityProcess } from 'electron'
import { join } from 'node:path'
import { z } from 'zod'
import { Meeting } from '@shared/schema'

const Answer = z.object({ ok: z.literal(true), meetings: z.array(Meeting).max(500) })

/** Reads calendar text in a throwaway process with its own memory limit, and gives up after six seconds. */
export const readSafely = (text: string, from: number, to: number): Promise<Meeting[]> => new Promise((done, fail) => {
  const child = utilityProcess.fork(join(import.meta.dirname, 'calendar-worker.js'), [], { serviceName: 'Stokewick calendar reader', execArgv: ['--max-old-space-size=192'], stdio: 'ignore', env: {} })
  const stop = (f: () => void) => { clearTimeout(timer); child.removeAllListeners(); child.kill(); f() }
  const bad = () => fail(new Error('That calendar could not be read. It may be damaged or too large.'))
  const timer = setTimeout(() => stop(bad), 6000)
  child.once('message', m => { const r = Answer.safeParse(m); stop(r.success ? () => done(r.data.meetings) : bad) })
  child.once('exit', () => stop(bad))
  child.postMessage({ text, from, to })
})
