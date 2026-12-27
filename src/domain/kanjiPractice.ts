import { shuffle, type Rng } from './distractors';
import { kanjiIn, type KanjiTable } from './kanji';
import { lookalikesOf } from './kanjiLook';
import type { Word } from './types';

/** Kanji practice: only kanji from words the learner has met, so every kanji hangs on a word that is already known. */
export interface KanjiItem { char: string; meaning: string; words: Word[] }
export interface KanjiQuestion { item: KanjiItem; kind: 'meaning' | 'look' | 'word'; options: { key: string; ja: boolean; small?: string }[]; answer: string }

const glossOf = (table: KanjiTable, c: string) => (table[c]?.[3] ?? []).slice(0, 2).join(', ');
const overlap = (a: string, b: string) => { const x = new Set(a.toLowerCase().split(/, | /)); return b.toLowerCase().split(/, | /).some((w) => x.has(w)); };

/** The kanji of the words met so far, those in most words first (they pay off most), then the newest. */
export function kanjiItems(words: Word[], met: Set<string>, table: KanjiTable): KanjiItem[] {
  const by = new Map<string, Word[]>();
  for (const w of words) if (!w.deletedAt && met.has(w.id)) for (const c of kanjiIn(w.text)) if (table[c]?.[3].length) (by.get(c) ?? by.set(c, []).get(c)!).push(w);
  const newest = (l: Word[]) => Math.max(...l.map((w) => w.createdAt));
  return [...by.entries()].map(([char, l]) => ({ char, meaning: glossOf(table, char), words: l })).sort((a, b) => b.words.length - a.words.length || newest(b.words) - newest(a.words));
}

const wordOption = (w: Word) => ({ key: w.reading || w.text, ja: true, small: w.meaning });

function question(item: KanjiItem, kind: KanjiQuestion['kind'], all: KanjiItem[], words: Word[], table: KanjiTable, rng: Rng): KanjiQuestion | null {
  if (kind === 'meaning') {
    // one look-alike (what this kanji could be taken for), then kanji the learner knows
    const wrong: string[] = [], [near, ...far] = lookalikesOf(item.char);
    for (const c of [...(near ? [near] : []), ...shuffle(all, rng).map((x) => x.char), ...far]) { const m = glossOf(table, c); if (m && wrong.length < 3 && c !== item.char && !overlap(m, item.meaning) && !wrong.some((x) => overlap(x, m))) wrong.push(m); }
    return wrong.length < 2 ? null : { item, kind, options: shuffle([item.meaning, ...wrong], rng).map((key) => ({ key, ja: false })), answer: item.meaning };
  }
  if (kind === 'look') {
    const wrong = lookalikesOf(item.char).filter((c) => { const m = glossOf(table, c); return m && !overlap(m, item.meaning); }).slice(0, 3);
    return wrong.length < 2 ? null : { item, kind, options: shuffle([item.char, ...wrong], rng).map((key) => ({ key, ja: true })), answer: item.char };
  }
  // which of your words is written with it? Shown in kana with the meaning, or the kanji itself would give it away
  const right = shuffle(item.words.filter((w) => w.reading && w.reading !== w.text), rng)[0];
  if (!right) return null;
  const seen = new Set([right.reading]), wrong = shuffle(words.filter((w) => !w.deletedAt && w.reading && w.reading !== w.text && kanjiIn(w.text).length > 0 && !w.text.includes(item.char)), rng)
    .filter((w) => !seen.has(w.reading) && (seen.add(w.reading), true)).slice(0, 3);
  return wrong.length < 2 ? null : { item, kind, options: shuffle([right, ...wrong], rng).map(wordOption), answer: right.reading };
}

/** A round of ten: from the thirty most useful kanji, all three ways of asking in turn. */
export function kanjiRound(words: Word[], met: Set<string>, table: KanjiTable, rng: Rng, n = 10): KanjiQuestion[] {
  const all = kanjiItems(words, met, table), known = words.filter((w) => met.has(w.id)), kinds = ['meaning', 'word', 'look'] as const;
  const picked = shuffle(all.slice(0, 30), rng).slice(0, n);
  return picked.flatMap((item, i) => {
    for (let k = 0; k < 3; k++) { const q = question(item, kinds[(i + k) % 3]!, all, known, table, rng); if (q) return [q]; }
    return [];
  });
}
export const MIN_KANJI = 4;
