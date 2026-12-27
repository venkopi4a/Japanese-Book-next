import type { Example, Word } from './types';

/**
 * Example sentences for the learner's own words, from a small Tatoeba subset (src/data/tatoeba.json, CC BY 2.0 FR,
 * built by scripts/make-sentence-pack.py). The pack is sorted polite-first (です/ます), then shortest, so the first
 * matches are the most beginner-friendly. Nothing is invented: a word without a match simply gets no example.
 */
export type PackEntry = [string, string];

const KANJI = /[一-鿿㐀-䶿]/;
const hasKanji = (s: string) => KANJI.test(s);
const GODAN_I: Record<string, string> = { う: 'い', く: 'き', ぐ: 'ぎ', す: 'し', つ: 'ち', ぬ: 'に', ぶ: 'び', む: 'み', る: 'り' };

/** What to look for in a sentence: the word itself, and for a verb in dictionary form its ます-stem (食べる → 食べ, 飲む → 飲み, 勉強する → 勉強). */
export function searchForms(w: Pick<Word, 'text' | 'kind'>): string[] {
  const t = w.text.trim();
  if (!t) return [];
  const out = [t];
  const verbish = w.kind === 'verb' || (hasKanji(t) && /[うくぐすつぬぶむる]$/.test(t) && w.kind !== 'noun' && w.kind !== 'adjective');
  if (verbish) {
    if (t.endsWith('する') && t.length > 2) out.push(t.slice(0, -2));
    else if (t.endsWith('ます')) out.push(t.slice(0, -2));
    else {
      const last = t.slice(-1), body = t.slice(0, -1);
      if (last === 'る') out.push(body);               // ichidan: 食べる → 食べ
      if (GODAN_I[last]) out.push(body + GODAN_I[last]); // godan: 飲む → 飲み, 帰る → 帰り
    }
  }
  // a stem must still be a real word piece: with a kanji, and at least two characters
  return [...new Set(out)].filter((f, i) => i === 0 || (hasKanji(f) && f.length >= 2));
}

/** True when `form` appears in `ja` and, if it has kanji, is not part of a longer kanji word (雨 is not in 梅雨). */
export function containsWord(ja: string, form: string): boolean {
  for (let i = ja.indexOf(form); i >= 0; i = ja.indexOf(form, i + 1)) {
    if (!hasKanji(form)) return form.length >= 2 || ja.length <= 6;
    const before = ja[i - 1], after = ja[i + form.length];
    if (!(before && KANJI.test(before)) && !(after && KANJI.test(after))) return true;
  }
  return false;
}

/** Up to `n` examples for a word, most beginner-friendly first. Kana-only words need at least two characters. */
export function examplesFor(w: Pick<Word, 'text' | 'kind'>, pack: PackEntry[], n = 2): Example[] {
  const forms = searchForms(w);
  if (!forms.length || (!hasKanji(forms[0]!) && forms[0]!.length < 2)) return [];
  const out: Example[] = [];
  for (const [ja, en] of pack) {
    if (forms.some((f) => containsWord(ja, f))) out.push({ ja, en });
    if (out.length >= n) break;
  }
  return out;
}

/**
 * Sentences that were checked and recorded with the voice pack (src/data/word-sentences.json): [word, reading, numbers in the pack].
 * They were found by reading each sentence word by word, so 橋 never gets a sentence about chopsticks.
 */
export type Checked = [string, string, number[]];
const hira = (s: string) => s.normalize('NFKC').replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const lists = new WeakMap<Checked[], Map<string, number[]>>();
export function checkedExamples(w: { text: string; reading: string }, checked: Checked[], pack: PackEntry[]): Example[] {
  let by = lists.get(checked);
  if (!by) { by = new Map(checked.map(([t, r, i]) => [`${t}|${hira(r)}`, i])); lists.set(checked, by); }
  return (by.get(`${w.text.trim()}|${hira(w.reading || w.text).trim()}`) ?? []).flatMap((i) => (pack[i] ? [{ ja: pack[i]![0], en: pack[i]![1] }] : []));
}

/** Only sentences this app put there: nothing the learner wrote or changed. */
export const untouched = (w: Pick<Word, 'examples'>, pack: PackEntry[]) => { const all = new Map(pack); return (w.examples ?? []).every((e) => all.get(e.ja) === e.en); };

/** The learner's words that could get an example: added by them, none yet, not tried before. */
export const needsExample = (words: Word[], tried: Set<string>) =>
  words.filter((w) => !w.deletedAt && w.source !== 'library' && (w.examples ?? []).length === 0 && !tried.has(w.id));
