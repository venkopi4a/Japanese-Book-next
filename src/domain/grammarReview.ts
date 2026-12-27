import { shuffle, type Rng } from './distractors';
import { GRAMMAR, blankOf, buildQuestion, particleOf, reviewExamples, type BuildQuestion, type GrammarExample, type GrammarLesson } from './grammar';
import { DAY, INTERVAL_DAYS, startOfDay } from './scheduler';

/**
 * Grammar comes back (since v0.30): a finished lesson was never asked again. Each has one schedule with the same gaps and
 * rules as a word, and at most three questions a day are mixed into the word reviews, so the daily pile hardly grows.
 */
/** last: when a review question was answered, not when the lesson was finished. */
interface Reviewed { step?: number; due?: number; last?: number }
export const GRAMMAR_PER_DAY = 3;
const TOP = INTERVAL_DAYS.length - 1;
const addDays = (day: number, n: number) => startOfDay(day + n * DAY + DAY / 2);

/** A lesson was finished: first question tomorrow. A lesson that is already being reviewed keeps its dates. */
export const startReviews = <T extends Reviewed>(s: T, now: number): T => (s.due === undefined ? { ...s, step: 0, due: addDays(startOfDay(now), 1) } : s);
/** No date yet means the lesson was finished before reviews existed: due. */
export const isGrammarDue = (s: Reviewed | undefined, now: number): boolean => !!s && (s.due ?? 0) <= startOfDay(now);

export function afterReview<T extends Reviewed>(s: T, correct: boolean, now: number): T {
  const day = startOfDay(now), step = s.step ?? 0;
  if (!correct) return { ...s, step: Math.floor(step / 2), due: addDays(day, 1), last: now };
  if (!isGrammarDue(s, now)) return s;
  const next = Math.min(TOP, step + 1);
  return { ...s, step: next, due: addDays(day, INTERVAL_DAYS[next]!), last: now };
}

/** The lessons to ask about today: longest overdue first, then the shakiest, then course order. Never more than three a day. */
export function dueGrammar(scores: Record<string, Reviewed>, now: number, limit = GRAMMAR_PER_DAY): GrammarLesson[] {
  const day = startOfDay(now);
  const asked = GRAMMAR.filter((l) => (scores[l.id]?.last ?? 0) >= day).length;
  return GRAMMAR.filter((l) => isGrammarDue(scores[l.id], now))
    .sort((a, b) => (scores[a.id]!.due ?? 0) - (scores[b.id]!.due ?? 0) || (scores[a.id]!.step ?? 0) - (scores[b.id]!.step ?? 0))
    .slice(0, Math.max(0, limit - asked));
}

/** gap: pick the missing part. build: put the sentence together from its meaning. listen: put together what you hear. */
export type GrammarQuiz = { lesson: GrammarLesson; example: GrammarExample } & ({ kind: 'gap'; blank: string; options: string[]; answer: string } | { kind: 'build' | 'listen'; build: BuildQuestion });

/** The way of asking gets harder with every step, then goes round: pick it, build it, build it by ear. */
export function grammarQuiz(lesson: GrammarLesson, step: number, rng: Rng, audio = true): GrammarQuiz {
  const kind = (['gap', 'build', 'listen'] as const)[step % 3]!, list = reviewExamples(lesson);
  // building one with two tiles is no question
  const fits = kind === 'gap' ? list : list.filter((e) => e.build.split('|').length >= 3), example = fits[Math.floor(rng() * fits.length)]!;
  if (kind === 'gap') return { lesson, example, kind, blank: blankOf(example), options: shuffle([particleOf(example), ...example.wrong], rng), answer: particleOf(example) };
  return { lesson, example, kind: audio ? kind : 'build', build: buildQuestion(example, rng) };
}

/** Spreads the grammar questions through the first round of word reviews: after the 3rd, the 8th and the 13th. */
export function mixGrammar<T>(reviews: T[], grammar: T[]): T[] {
  const out = [...reviews];
  grammar.forEach((g, i) => out.splice(Math.min(out.length, 3 + i * 6), 0, g));
  return out;
}
