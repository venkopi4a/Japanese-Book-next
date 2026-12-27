import table from '../data/kanji-lookalikes.json';
import type { Word } from './types';
import { shuffle, type Rng } from './distractors';
import { sameSound } from './fair';

/** Look-alike kanji, closest first (src/data/kanji-lookalikes.json, made by scripts/make-lookalikes.py). */
const LOOK = table as Record<string, string>;
export const lookalikesOf = (kanji: string): string[] => Array.from(LOOK[kanji] ?? '');

/**
 * A word with one kanji swapped for a look-alike: 待つ gives 持つ, 特つ. Closest first, every kanji of the word gets a turn.
 * Choosing between these means looking at the kanji itself; among other words, the outline is enough to guess.
 */
export function kanjiSwaps(text: string): string[] {
  const chars = Array.from(text), out: string[] = [];
  for (let rank = 0; rank < 4; rank++) chars.forEach((c, i) => { const r = lookalikesOf(c)[rank]; if (r && !chars.includes(r)) out.push([...chars.slice(0, i), r, ...chars.slice(i + 1)].join('')); });
  return [...new Set(out)];
}
/** Asked only for words where at least three wrong ways of writing it exist. */
export const canAskKanji = (w: Pick<Word, 'text'>): boolean => kanjiSwaps(w.text).length >= 3;

/** Three wrong ways to write a word. Never another word of the learner's that sounds the same: 着る and 切る need more than a look. */
export function wrongKanji(word: Word, words: Word[], rng: Rng, n = 3): string[] {
  const twin = (t: string) => words.some((w) => !w.deletedAt && w.text === t && sameSound(w, word));
  const list = kanjiSwaps(word.text).filter((t) => !twin(t) && !word.accepted.includes(t));
  return shuffle(list.slice(0, n + 1), rng).slice(0, n);
}
/** The kanji that differ between what was picked and the right word: ["持", "待"]. */
export function swapped(picked: string, right: string): [string, string] | null {
  const a = Array.from(picked), b = Array.from(right), i = a.findIndex((c, k) => c !== b[k]);
  return a.length === b.length && i >= 0 ? [a[i]!, b[i]!] : null;
}
