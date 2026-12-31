import type { Quote } from './schema'
import { daysBetween, type DayKey } from './time'

/** Real lines with a named source. Anything we could not place in a source was left out. */
const Q: Array<[string, string, string, string]> = [
  ['Talk is cheap. Show me the code.', 'Linus Torvalds', 'Engineering', 'Linux kernel mailing list, 2000'],
  ['Simplicity is prerequisite for reliability.', 'Edsger W. Dijkstra', 'Engineering', 'EWD498, 1975'],
  ['Program testing can be used to show the presence of bugs, but never to show their absence!', 'Edsger W. Dijkstra', 'Engineering', 'Notes on Structured Programming, 1970'],
  ['Controlling complexity is the essence of computer programming.', 'Brian Kernighan', 'Engineering', 'Software Tools, 1976'],
  ['Programs must be written for people to read, and only incidentally for machines to execute.', 'Abelson and Sussman', 'Engineering', 'Structure and Interpretation of Computer Programs, 1985'],
  ['We can only see a short distance ahead, but we can see plenty there that needs to be done.', 'Alan Turing', 'Science', 'Computing Machinery and Intelligence, 1950'],
  ['The Analytical Engine weaves algebraical patterns just as the Jacquard-loom weaves flowers and leaves.', 'Ada Lovelace', 'Engineering', 'Notes on the Analytical Engine, 1843'],
  ['The purpose of computing is insight, not numbers.', 'Richard Hamming', 'Engineering', 'Numerical Methods for Scientists and Engineers, 1962'],
  ['Adding manpower to a late software project makes it later.', 'Fred Brooks', 'Engineering', 'The Mythical Man-Month, 1975'],
  ['What I cannot create, I do not understand.', 'Richard Feynman', 'Science', 'His blackboard at Caltech, 1988'],
  ['The first principle is that you must not fool yourself, and you are the easiest person to fool.', 'Richard Feynman', 'Science', 'Cargo Cult Science, 1974'],
  ['One never notices what has been done; one can only see what remains to be done.', 'Marie Curie', 'Science', 'Letter to her brother, 1894'],
  ['If I have seen further it is by standing on the shoulders of Giants.', 'Isaac Newton', 'Science', 'Letter to Robert Hooke, 1675'],
  ['In the fields of observation chance favors only the prepared mind.', 'Louis Pasteur', 'Science', 'Lecture at the University of Lille, 1854'],
  ['Genius is one per cent inspiration, ninety-nine per cent perspiration.', 'Thomas Edison', 'Invention', "Harper's Monthly, 1932"],
  ['Our virtues and our failings are inseparable, like force and matter.', 'Nikola Tesla', 'Invention', 'The Problem of Increasing Human Energy, 1900'],
  ['Real artists ship.', 'Steve Jobs', 'Design', 'Macintosh team retreat, 1983'],
  ['Only the disciplined ones in life are free.', 'Eliud Kipchoge', 'Sport', 'Oxford Union, 2017'],
  ['No human is limited.', 'Eliud Kipchoge', 'Sport', 'INEOS 1:59 Challenge, 2019'],
  ["I've failed over and over and over again in my life. And that is why I succeed.", 'Michael Jordan', 'Sport', 'Nike, Failure, 1997'],
  ["I can accept failure. Everyone fails at something. But I can't accept not trying.", 'Michael Jordan', 'Sport', "I Can't Accept Not Trying, 1994"],
  ['Pressure is a privilege.', 'Billie Jean King', 'Sport', 'Pressure Is a Privilege, 2008'],
  ["It ain't over till it's over.", 'Yogi Berra', 'Sport', 'National League race, 1973'],
  ['Be water, my friend.', 'Bruce Lee', 'Martial arts', 'The Pierre Berton Show, 1971'],
  ['Do nothing which is of no use.', 'Miyamoto Musashi', 'Martial arts', 'The Book of Five Rings, about 1645'],
  ['Step by step walk the thousand-mile road.', 'Miyamoto Musashi', 'Martial arts', 'The Book of Five Rings, about 1645'],
  ['In the morning when thou risest unwillingly, let this thought be present: I am rising to the work of a human being.', 'Marcus Aurelius', 'Philosophy', 'Meditations, book 5'],
  ['No longer talk at all about the kind of man that a good man ought to be, but be such.', 'Marcus Aurelius', 'Philosophy', 'Meditations, book 10'],
  ['The soul is dyed by the thoughts.', 'Marcus Aurelius', 'Philosophy', 'Meditations, book 5'],
  ['That which is an obstacle on the road helps us on this road.', 'Marcus Aurelius', 'Philosophy', 'Meditations, book 5'],
  ['While we are postponing, life speeds by.', 'Seneca', 'Philosophy', 'Letters to Lucilius, 1'],
  ['We suffer more often in imagination than in reality.', 'Seneca', 'Philosophy', 'Letters to Lucilius, 13'],
  ['It is not that we have a short space of time, but that we waste much of it.', 'Seneca', 'Philosophy', 'On the Shortness of Life'],
  ['Men are disturbed not by the things which happen, but by the opinions about the things.', 'Epictetus', 'Philosophy', 'Enchiridion, 5'],
  ['We are what we repeatedly do. Excellence, then, is not an act but a habit.', 'Will Durant', 'Philosophy', 'The Story of Philosophy, 1926'],
  ['The journey of a thousand li commenced with a single step.', 'Lao Tzu', 'Philosophy', 'Tao Te Ching, 64'],
  ['He who has begun has half done. Dare to be wise; begin!', 'Horace', 'Philosophy', 'Epistles, 1.2'],
  ['The credit belongs to the man who is actually in the arena.', 'Theodore Roosevelt', 'Leadership', 'Citizenship in a Republic, 1910'],
  ['Far and away the best prize that life has to offer is the chance to work hard at work worth doing.', 'Theodore Roosevelt', 'Leadership', 'Labor Day speech, 1903'],
  ['If there is no struggle there is no progress.', 'Frederick Douglass', 'Leadership', 'West India Emancipation, 1857'],
  ['Plans are worthless, but planning is everything.', 'Dwight D. Eisenhower', 'Leadership', 'Speech, 1957'],
  ['We choose to go to the Moon in this decade and do the other things, not because they are easy, but because they are hard.', 'John F. Kennedy', 'Leadership', 'Rice University, 1962'],
  ['Dost thou love life? Then do not squander time, for that is the stuff life is made of.', 'Benjamin Franklin', 'Leadership', 'The Way to Wealth, 1758'],
  ['Well done is better than well said.', 'Benjamin Franklin', 'Leadership', "Poor Richard's Almanack, 1737"],
  ['Little strokes fell great oaks.', 'Benjamin Franklin', 'Leadership', "Poor Richard's Almanack, 1750"],
  ['I never gave or took any excuse.', 'Florence Nightingale', 'Medicine', 'Letter, 1861'],
  ['Nothing great was ever achieved without enthusiasm.', 'Ralph Waldo Emerson', 'Writing', 'Circles, 1841'],
  ['Procrastination is the thief of time.', 'Edward Young', 'Writing', 'Night-Thoughts, 1742'],
  ["Things won are done; joy's soul lies in the doing.", 'William Shakespeare', 'Writing', 'Troilus and Cressida'],
  ['Better three hours too soon than a minute too late.', 'William Shakespeare', 'Writing', 'The Merry Wives of Windsor'],
  ['To strive, to seek, to find, and not to yield.', 'Alfred, Lord Tennyson', 'Writing', 'Ulysses, 1842'],
  ['I am the master of my fate, I am the captain of my soul.', 'William Ernest Henley', 'Writing', 'Invictus, 1888'],
  ['How we spend our days is, of course, how we spend our lives.', 'Annie Dillard', 'Writing', 'The Writing Life, 1989'],
  ['Try again. Fail again. Fail better.', 'Samuel Beckett', 'Writing', 'Worstward Ho, 1983'],
  ['First forget inspiration. Habit is more dependable.', 'Octavia E. Butler', 'Writing', 'Furor Scribendi, 1993'],
  ['Inspiration is for amateurs; the rest of us just show up and get to work.', 'Chuck Close', 'Art', "Inside the Painter's Studio, 2009"]
]

export const QUOTES: Quote[] = Q.map(([text, by, field, source], i) => ({ id: `q${i}`, text, by, field, source }))

/** One quote a day. A stride that shares no factor with the list length visits every quote before repeating. */
export const quoteOfDay = (key: DayKey, own: Quote[] = [], offset = 0): Quote => {
  const all = [...QUOTES, ...own]
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
  let stride = 23
  while (gcd(stride, all.length) !== 1) stride++
  const n = daysBetween('2026-01-01', key) + offset
  return all[(((n * stride) % all.length) + all.length) % all.length]!
}
