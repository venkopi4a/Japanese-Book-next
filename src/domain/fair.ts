import { toHiragana } from 'wanakana';
import { politeCandidates } from './conjugate';
import { hasKanji } from './kana';
import { norm } from './lookup';
import type { Skill, Word } from './types';

/**
 * Fair questions: an answer that is also right must never be marked wrong. 家 and うち both mean "house, home"; 着る and 切る
 * sound the same. Such a word is never offered as a wrong option, and typing it gets a hint and another go, not a miss.
 */

/** A meaning cut into comparable pieces: "To eat (a meal); dine" gives eat, dine. */
export function glosses(meaning: string): Set<string> {
  return new Set(meaning.split(/[,;/、]|\bor\b/).map((g) => norm(g) || g.trim().toLowerCase()).filter(Boolean));
}
export function sameMeaning(a: Pick<Word, 'meaning'>, b: Pick<Word, 'meaning'>): boolean {
  const x = glosses(a.meaning);
  return [...glosses(b.meaning)].some((g) => x.has(g));
}
const sound = (w: Pick<Word, 'text' | 'reading'>) => toHiragana((w.reading || w.text).normalize('NFKC'));
export const sameSound = (a: Pick<Word, 'text' | 'reading'>, b: Pick<Word, 'text' | 'reading'>): boolean => sound(a) === sound(b);
const sameText = (a: Pick<Word, 'text'>, b: Pick<Word, 'text'>) => a.text.normalize('NFKC') === b.text.normalize('NFKC');

/** True when `other` would also be a right answer to this question about `word`, so it must not be a wrong option. */
export function alsoRight(word: Word, other: Word, skill: Skill): boolean {
  switch (skill) {
    case 'recognition': return sameMeaning(word, other) || sameText(word, other);
    case 'listening': return sameMeaning(word, other) || sameSound(word, other);
    case 'sound': return sameSound(word, other);
    case 'reading': return sameText(word, other);
    default: return sameMeaning(word, other); // recall, gap: the English says which word is meant
  }
}

/**
 * A typed answer that is not this word but not wrong either: another word of the learner's with the same meaning, a word that
 * sounds the same, or the polite form when the dictionary form is asked (and the other way round). Returns what to tell them,
 * or null when it is a plain mistake. The answer is not recorded; they type again.
 */
export function twinNote(word: Word, skill: Skill, typed: string, words: Word[]): string | null {
  if (skill !== 'spelling' && skill !== 'dictation') return null;
  const t = typed.normalize('NFKC').trim();
  if (!t) return null;
  const forms = (w: Word) => [w.text, ...w.accepted, ...(hasKanji(w.text) && w.reading ? [w.reading] : [])].map((f) => f.normalize('NFKC'));
  const others = words.filter((w) => !w.deletedAt && w.id !== word.id && forms(w).includes(t));
  if (skill === 'dictation') {
    const o = others.find((w) => sameSound(w, word));
    return o ? `${t} sounds the same. This one means “${word.meaning}”.` : null;
  }
  if ([word.text, word.reading].some((w) => politeCandidates(w).includes(t))) return 'Close: this one asks for the dictionary form, without ます.'; // never repeats what was typed: 帰ます is not a word
  if ([word.text, word.reading].some((w) => w.endsWith('ます') && politeCandidates(t).includes(w))) return 'Close: this one asks for the polite form, with ます.';
  const o = others.find((w) => sameMeaning(w, word));
  return o ? `${t} is right too. This question wants your other word for “${word.meaning}”.` : null;
}
