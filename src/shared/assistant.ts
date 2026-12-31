import type { Action } from './actions'
import { calculate } from './calc'
import type { AppState, Persisted, Task } from './schema'
import { activeTask, forecast, inOrder, meetingsFor, nextItem, overrun, remaining, tasksFor, timeline, workoutFor } from './schedule'
import { addDays, clock, dayKey, duration, minutesOf, weekday, type DayKey } from './time'
import { pick } from './voice'

export interface Reply { text: string; actions: Action[] }
type View = Persisted & Pick<AppState, 'meetings'>

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const list = (names: string[]): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export interface Parsed { title: string; minutes: number | null; start: number | null; day: DayKey | null; priority: Task['priority'] | null; repeat: Task['repeat'] | null }

/** Reads "gym at 6 for an hour tomorrow !high" into its parts. What is left over is the title. */
export const parseTask = (raw: string, now: number): Parsed => {
  let s = ` ${raw.trim().replace(/[.!?]+$/, '').replace(/\s+/g, ' ')} `
  const today = dayKey(now)
  const take = (re: RegExp): RegExpExecArray | null => {
    const m = re.exec(s)
    if (m) s = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ')
    return m
  }
  let priority: Parsed['priority'] = null
  if (take(/\s(?:!high|!!|!urgent)(?=\s)/i)) priority = 'high'
  else if (take(/\s!low(?=\s)/i)) priority = 'low'

  let repeat: Parsed['repeat'] = null
  if (take(/\s(?:every ?day|daily)(?=\s)/i)) repeat = 'daily'
  else if (take(/\s(?:every weekday|on weekdays|weekdays)(?=\s)/i)) repeat = 'weekdays'
  else if (take(/\s(?:every week|weekly)(?=\s)/i)) repeat = 'weekly'

  let minutes: number | null = null
  const add = (n: number) => { minutes = (minutes ?? 0) + n }
  if (take(/\s(?:for )?half an hour(?=\s)/i)) add(30)
  else if (take(/\s(?:for )?(?:an|one) hour and a half(?=\s)/i)) add(90)
  else if (take(/\s(?:for )(?:an|one) hour(?=\s)/i)) add(60)
  else {
    const h = take(/\s(?:for )?(\d+(?:\.\d+)?) ?(?:hours?|hrs?|h)(?=\s|\d)/i)
    if (h) add(Number(h[1]) * 60)
    const m = take(/\s(?:for |and )?(\d{1,4}) ?(?:minutes?|mins?|m)(?=\s)/i)
    if (m) add(Number(m[1]))
  }
  if (minutes !== null) minutes = Math.min(1440, Math.max(1, Math.round(minutes)))

  let day: DayKey | null = null
  if (take(/\s(?:on )?today(?=\s)/i)) day = today
  else if (take(/\s(?:on )?(?:tomorrow|tmrw)(?=\s)/i)) day = addDays(today, 1)
  else if (take(/\s(?:tonight)(?=\s)/i)) day = today
  else {
    const m = take(/\s(?:on |next |this )(sunday|monday|tuesday|wednesday|thursday|friday|saturday)(?=\s)/i)
    if (m) day = addDays(today, (DAYS.indexOf(m[1]!.toLowerCase()) - weekday(today) + 7) % 7 || 7)
  }

  let start: number | null = null
  const t = take(/\s(?:at|from|@) ?(\d{1,2})(?::(\d{2}))? ?(am|pm|a\.m\.|p\.m\.)?(?=\s)/i) ?? take(/\s(\d{1,2})(?::(\d{2}))? ?(am|pm)(?=\s)/i)
  if (t) {
    let h = Number(t[1])
    const min = Number(t[2] ?? 0)
    const half = t[3]?.toLowerCase().charAt(0)
    if (h < 24 && min < 60 && !(half && (h > 12 || h === 0))) {
      if (half === 'p') h = h === 12 ? 12 : h + 12
      else if (half === 'a') h = h === 12 ? 0 : h
      else if (h >= 1 && h <= 11 && !t[1]!.startsWith('0')) {
        // No am or pm given: today, take the next time it will be that hour. Otherwise assume waking hours.
        const morning = h * 60 + min
        if (day === null || day === today) { if (morning <= minutesOf(now)) h += 12 }
        else if (h < 7) h += 12
      }
      start = h * 60 + min
    }
  } else if (take(/\s(?:at )?noon(?=\s)/i)) start = 720

  const title = s.trim().replace(/^(?:to|a|an|that i|me to)\s+/i, '').replace(/[\s,.;:-]+$/, '').trim()
  return { title: cap(title).slice(0, 200), minutes, start, day, priority, repeat }
}

export const findTask = (tasks: Task[], words: string): Task | null => {
  const q = words.toLowerCase().replace(/^(?:the|my|with|on)\s+/, '').replace(/\s+(?:task|as done|done|please)$/, '').trim()
  if (!q) return null
  const exact = tasks.find(t => t.title.toLowerCase() === q) ?? tasks.find(t => t.title.toLowerCase().includes(q))
  if (exact) return exact
  const parts = q.split(/\W+/).filter(w => w.length > 2)
  let best: Task | null = null
  let score = 0
  for (const t of tasks) {
    const hay = t.title.toLowerCase()
    const n = parts.filter(p => hay.includes(p)).length
    if (n > score) { best = t; score = n }
  }
  return best && score >= Math.max(1, Math.ceil(parts.length / 2)) ? best : null
}

/** Understands a fixed set of requests, entirely on this computer. It changes nothing itself; it returns the actions to run. */
export const answer = (input: string, s: View, now: number, uid: () => string): Reply => {
  const raw = input.trim().slice(0, 500)
  const q = raw.toLowerCase().replace(/[?!.]+$/, '').replace(/[’]/g, "'")
  const v = s.settings.theme
  const today = dayKey(now)
  const h12 = s.settings.hour12
  const at = (m: number) => clock(m, h12)
  const say = (text: string, ...actions: Action[]): Reply => ({ text, actions })
  const open = inOrder(tasksFor(s, today).filter(t => !t.doneAt))
  const active = activeTask(s)
  const plan = forecast(s, now)
  let m: RegExpExecArray | null

  if (!raw) return say('Type something and I will do my best.')

  // Notes come first, so a note may contain any words at all.
  if ((m = /^(?:add )?(?:a )?note (?:to|for|on) ([^:]{1,120}):\s*(.+)$/is.exec(raw))) {
    const t = findTask(s.tasks.filter(x => !x.doneAt), m[1]!)
    if (!t) return say(`I could not find a task called "${m[1]!.trim()}". Try "note: ..." to save it on its own.`)
    return say(`Saved to "${t.title}".`, { type: 'task.patch', id: t.id, patch: { notes: `${t.notes}${t.notes ? '\n' : ''}${m[2]!.trim()}` } })
  }
  if ((m = /^(?:add )?(?:a )?(?:quick )?note(?: that|:|\s)\s*(.+)$/is.exec(raw))) {
    const text = m[1]!.trim()
    if (active) return say(`Saved to "${active.title}".`, { type: 'task.patch', id: active.id, patch: { notes: `${active.notes}${active.notes ? '\n' : ''}${text}` } })
    return say('Noted.', { type: 'note.save', note: { id: uid(), text, pinned: false, taskId: null, createdAt: now, updatedAt: now } })
  }

  if ((m = /^(?:add|new task:?|plan|schedule|remind me to|remember to|i (?:need|have|want) to)\s+(.+)$/i.exec(raw))) return addTask(m[1]!)

  // Moving and stretching
  if ((m = /^(?:move|push|postpone|bump)\s+(.+?)\s+(?:to|until|till|for)\s+(tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/.exec(q)) || (m = /^(?:postpone|skip)\s+(.+)$/.exec(q))) {
    const word = m[2] ?? 'tomorrow'
    const day = word === 'today' ? today : word === 'tomorrow' ? addDays(today, 1) : addDays(today, (DAYS.indexOf(word) - weekday(today) + 7) % 7 || 7)
    if (/^(?:everything|all|the rest|all of it)$/.test(m[1]!)) {
      if (!open.length) return say('Nothing is open today, so there is nothing to move.')
      return say(`Moved ${open.length === 1 ? 'one task' : `${open.length} tasks`} to ${word === 'tomorrow' ? word : cap(word)}. ${pick(v, 'Tomorrow, you owe them.', 'Tomorrow is a fresh page.')}`, ...open.map(t => ({ type: 'task.patch' as const, id: t.id, patch: { day } })))
    }
    const t = /^(?:it|this|this task|that)$/.test(m[1]!) ? active ?? open[0] ?? null : findTask(s.tasks.filter(x => !x.doneAt), m[1]!)
    if (!t) return say(`I could not find "${m[1]}" in your open tasks.`)
    return say(`"${t.title}" is now on ${word === 'tomorrow' || word === 'today' ? word : cap(word)}.`, { type: 'task.patch', id: t.id, patch: { day } })
  }
  if ((m = /(\d{1,3}) (?:more )?(?:min|mins|minutes)(?: more| longer)?\b/.exec(q)) && /more|longer|extend|extra|another/.test(q) || /^(?:i )?need more time$/.test(q)) {
    const n = Math.min(480, Math.max(1, Number(m?.[1] ?? 15)))
    if (!active) return say('No task is running right now. Start one and I will stretch it.')
    const over = overrun(active, now)
    return say(`${n} more minutes on "${active.title}". Aim for ${at(minutesOf(now) + Math.round((over > 0 ? 0 : remaining(active, now)) + n))}.`, { type: 'task.extend', id: active.id, minutes: n })
  }

  // Care
  if (/^(?:i'?m |i am )?(?:back|done with (?:the |my )?break)$|^end (?:the |my )?break$/.test(q)) return say(pick(v, 'Good. Pick it up where you left it.', 'Welcome back. Ready when you are.'), ...(s.focus?.kind === 'break' ? [{ type: 'focus.stop' as const }] : [{ type: 'care.break' as const }]))
  if (/\b(?:drank|had|drink|drinking) (?:some |a glass of )?water\b|^water$/.test(q)) return say(pick(v, 'Good. Back to it.', 'Lovely. I will remind you again later.'), { type: 'care.water' })
  if (/\bbreak\b|^(?:rest|pause)$/.test(q)) return say(pick(v, `${s.settings.breakMinutes} minutes. Away from the screen. Then we go again.`, `${s.settings.breakMinutes} minutes, away from the screen. I will keep your place.`), { type: 'focus.start', kind: 'break', minutes: s.settings.breakMinutes, taskId: null })

  // The way out of procrastination: make the start tiny.
  if (/\b(?:stuck|procrastinat\w*|can'?t (?:start|focus|begin)|cannot (?:start|focus|begin)|don'?t (?:want|feel like)|lazy|distracted|overwhelmed|no motivation|unmotivated)\b/.test(q)) {
    const t = active ?? open[0]
    if (!t) return say(pick(v, 'Then pick one thing. Type "add" and the smallest version of it.', 'Let us pick one small thing. Type "add" and the tiniest version of it.'))
    const step = t.firstStep ? `Only this: ${t.firstStep}.` : 'Just open it and look at it.'
    return say(pick(v, `Two minutes on "${t.title}". ${step} You can quit after that. You won't.`, `Let us do two minutes of "${t.title}" together. ${step} You can stop right after.`), { type: 'focus.start', kind: 'tiny', minutes: 2, taskId: t.id })
  }
  if (/\b(?:tired|exhausted|sleepy|burn(?:ed|t) out)\b/.test(q)) return say(pick(v, 'Rest is part of the work. Five minutes, stand up, drink water. Then decide.', 'That is allowed. Five minutes away from the screen, some water, then we look again.'), { type: 'focus.start', kind: 'break', minutes: 5, taskId: null })
  if (/\b(?:sad|lonely|alone|anxious|depressed|hopeless|bad day)\b/.test(q)) return say('That sounds heavy. You do not have to be productive right now. Writing a few lines in your journal can help, and so can messaging someone you trust. I will be right here.')

  // Questions
  const thisTask = /\b(?:this|current|it)\b/.test(q)
  if (/\b(?:left|remain\w*|pending|to ?do|still have)\b/.test(q)) {
    if (!open.length) return say(pick(v, 'Nothing. You finished it. Now rest like you mean it.', 'Nothing left. Lovely work today.'))
    return say(`${open.length === 1 ? 'One task' : `${open.length} tasks`}, about ${duration(plan.workLeft)}: ${list(open.slice(0, 5).map(t => t.title))}${open.length > 5 ? `, and ${open.length - 5} more` : ''}.`)
  }
  if (/\bworkout|\bgym\b|\btrain(?:ing)?\b/.test(q)) {
    const w = workoutFor(s, today)
    return say(w ? `${w.name}: ${list(w.exercises.slice(0, 5).map(e => e.name))}.` : pick(v, 'Rest day. Recovery counts.', 'It is a rest day. Those count too.'))
  }
  if (/\bmeeting|\bcalls?\b/.test(q)) {
    const left = meetingsFor(s.meetings, today).filter(x => x.end > now)
    return say(left.length ? `${list(left.map(x => `${x.title} at ${at(minutesOf(x.start))}`))}.` : 'No more meetings today.')
  }
  if (/^(?:when|what time|how long)\b.*\b(?:finish\w*|done|end|free|over)\b|\bfinish time\b/.test(q)) {
    if (thisTask && active) return say(overrun(active, now) > 0 ? `"${active.title}" is already ${duration(overrun(active, now))} over. Finish it, or tell me you need more time.` : `Aim to finish "${active.title}" by ${at(minutesOf(now) + Math.round(remaining(active, now)))}.`)
    if (!open.length) return say('You are free now. Everything for today is done.')
    return say(`Around ${at(plan.finish)}, with ${duration(plan.workLeft)} of work left.${plan.overflow.length ? ' That is past your bedtime, so something should move.' : ''}`)
  }
  if (/\b(?:what|which)\b.*\b(?:doing|working on|now|next|current\w*|up)\b|^(?:now|next|status)$/.test(q)) {
    if (active && !/\bnext\b/.test(q)) {
      const over = overrun(active, now)
      return say(over > 0 ? `"${active.title}", ${duration(over)} over. Done, or more time?` : `"${active.title}". ${duration(remaining(active, now))} to go, so aim for ${at(minutesOf(now) + Math.round(remaining(active, now)))}.`)
    }
    const after = open.find(t => t !== active)
    const event = nextItem(timeline(s, today), minutesOf(now))
    if (after) return say(`Next is "${after.title}", ${duration(after.minutes)}.${event && event.type !== 'task' ? ` ${event.title} is at ${at(event.start)}.` : ''}`)
    return say(event ? `${event.title} at ${at(event.start)}.` : 'Nothing is planned. Enjoy it, or add something.')
  }

  // Starting and finishing
  if (/^(?:(?:start|begin|do|set)\s+)?(?:a |the |my )?(?:[\d.]+ ?(?:h|hours?|hrs?|m|mins?|minutes?)?(?: \d+ ?m(?:in)?s?)? )?(?:of )?(?:focus|timer|pomodoro)\b/.test(q)) {
    const n = Math.min(240, Math.max(1, parseTask(raw, now).minutes ?? Number(/\b(\d{1,3})\b/.exec(q)?.[1] ?? s.settings.focusMinutes)))
    return say(`${cap(duration(n))}${active ?? open[0] ? ` on "${(active ?? open[0])!.title}"` : ''}. ${pick(v, 'Phone away.', 'I will keep it quiet.')}`, { type: 'focus.start', kind: 'focus', minutes: n, taskId: (active ?? open[0])?.id ?? null })
  }
  if ((m = /^(?:start|begin|switch to|work on)\s+(.+)$/.exec(q))) {
    const t = findTask(s.tasks.filter(x => !x.doneAt), m[1]!)
    return t ? say(`"${t.title}" is on. Aim for ${at(minutesOf(now) + t.minutes)}.`, { type: 'task.start', id: t.id }) : say(`I could not find "${m[1]}". Type "add ${m[1]}" to create it.`)
  }
  if ((m = /^(?:i(?:'m| am|'ve| have)? )?(?:done|finished|complete[d]?|finish|mark)(?:\s+(?:with\s+)?(.+))?$/.exec(q))) {
    const t = m[1] && !/^(?:it|this|that|this task)$/.test(m[1]) ? findTask(s.tasks.filter(x => !x.doneAt), m[1]) : active ?? null
    if (!t) return say(m[1] ? `I could not find "${m[1]}" in your open tasks.` : 'No task is running. Tell me which one you finished.')
    const next = open.find(x => x.id !== t.id)
    return say(next ? pick(v, `Done. Next: "${next.title}".`, `Nice. "${next.title}" is next whenever you are ready.`) : pick(v, 'That was the last one. Respect.', 'That was the last one. Lovely work.'), { type: 'task.done', id: t.id, done: true })
  }
  if (/\b(?:replan|re-plan|restart|reset|start over|fell behind|behind)\b/.test(q)) return say(pick(v, 'The morning is gone. The rest is yours. New plan, from now.', 'Fresh start from now. I have fitted the rest of your tasks into what is left.'), { type: 'day.replan' })

  const sum = calculate(q.replace(/^(?:what'?s|what is|calculate|calc|convert|=)\s*/, ''))
  if (sum !== null && /\d.*[+\-*/^%×÷]|\b(?:to|in|as|of)\b/.test(q)) return say(`${sum.toLocaleString('en-US', { maximumFractionDigits: 6 })}`)

  if (/^(?:hi|hello|hey|yo|good (?:morning|afternoon|evening))\b/.test(q)) return say(pick(v, open.length ? `Up. ${open.length === 1 ? 'One thing' : `${open.length} things`} today. First: "${open[0]!.title}".` : 'Up. What are we doing today?', open.length ? `Hello! ${open.length === 1 ? 'One thing' : `${open.length} things`} today, starting with "${open[0]!.title}".` : 'Hello! What shall we do today?'))
  if (/\bthank/.test(q)) return say(pick(v, 'You did the work.', 'Any time.'))

  const guess = parseTask(raw, now)
  if (guess.title && (guess.start !== null || guess.minutes !== null || guess.day !== null)) return addTask(raw)
  return say('I did not catch that. Try "what\'s left", "gym at 6 for an hour", "note: call Sam", "15 more minutes" or "I\'m stuck".')

  function addTask(words: string): Reply {
    const p = parseTask(words, now)
    if (!p.title) return say('What should I call it?')
    const day = p.day ?? today
    const when = `${day === today ? 'today' : day === addDays(today, 1) ? 'tomorrow' : cap(DAYS[weekday(day)]!)}${p.start !== null ? ` at ${at(p.start)}` : ''}`
    return say(`Added "${p.title}" for ${when}, ${duration(p.minutes ?? 30)}.`, { type: 'task.add', task: { title: p.title, minutes: p.minutes ?? 30, day, start: p.start, ...(p.priority && { priority: p.priority }), ...(p.repeat && { repeat: p.repeat }) } })
  }
}
