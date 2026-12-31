import type { MascotId, Settings } from './schema'

/** The same facts in two voices. LARPERS is blunt, NERDS is calm. Neither ever shames. */
export type Voice = Settings['theme']
export const pick = (voice: Voice, larpers: string, nerds: string): string => (voice === 'larpers' ? larpers : nerds)

export interface Character {
  id: MascotId
  name: string
  world: Voice
  line: string
  about: string
  idle: string[]
}

export const CHARACTERS: Character[] = [
  { id: 'ronin', name: 'The Ronin', world: 'larpers', line: 'Do nothing which is of no use.', about: 'After Miyamoto Musashi, swordsman and writer', idle: ['One cut at a time.', 'The path is walked, not discussed.', 'Breathe. Then move.'] },
  { id: 'emperor', name: 'The Emperor', world: 'larpers', line: 'Rise. There is work.', about: 'After Marcus Aurelius, Roman emperor and Stoic', idle: ['You control the next hour.', 'The obstacle is the road.', 'Do it as if it were the last thing.'] },
  { id: 'runner', name: 'The Runner', world: 'larpers', line: 'Hood up. Go.', about: 'An original character for the days you do not feel like it', idle: ['Nobody feels like it. Go anyway.', 'Small steps still cover ground.', 'You only have to start.'] },
  { id: 'inventor', name: 'The Inventor', world: 'larpers', line: 'Alone with the problem.', about: 'After Nikola Tesla, electrical engineer', idle: ['Think it through once. Then build.', 'The current is on.', 'Let the lamp stay lit a while.'] },
  { id: 'countess', name: 'The Countess', world: 'larpers', line: 'Patterns first.', about: 'After Ada Lovelace, the first programmer', idle: ['Write the steps down.', 'There is a pattern here.', 'Precision is a kindness to later you.'] },
  { id: 'orator', name: 'The Orator', world: 'larpers', line: 'No struggle, no progress.', about: 'After Frederick Douglass, writer and abolitionist', idle: ['Say it, then do it.', 'Progress costs effort. Pay it.', 'Read ten pages. Then ten more.'] },
  { id: 'inky', name: 'Inky', world: 'nerds', line: 'Eight arms, one plan.', about: 'A calm octopus who can multitask', idle: ['I am holding your place.', 'You are doing fine.', 'One thing at a time. I will do the other seven.'] },
  { id: 'cat', name: 'Cat', world: 'nerds', line: 'I was here first.', about: 'Rude, secretly loyal', idle: ['That tab has been open since Monday.', 'I am not worried about you. Drink water.', 'Fine. You may pet me.'] },
  { id: 'bunny', name: 'Bunny', world: 'nerds', line: 'Ready when you are!', about: 'Eager, a little nervous', idle: ['Psst. You have got this.', 'I saved your spot!', 'Shall we do the small one first?'] },
  { id: 'hamster', name: 'Hamster', world: 'nerds', line: 'Go go go!', about: 'Hyper and cheerful', idle: ['Snack, then task?', 'I ran four miles while you read that.', 'So close to done!'] },
  { id: 'custom', name: 'My hero', world: 'larpers', line: 'Your hero, your rules.', about: 'Any photo you choose, turned into a living pixel face on your own computer', idle: ['Back to it.', 'Eyes on the work.', 'You said you would.'] }
]
export const character = (id: MascotId): Character => CHARACTERS.find(c => c.id === id) ?? CHARACTERS[0]!
