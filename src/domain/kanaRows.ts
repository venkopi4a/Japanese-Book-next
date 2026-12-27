import { toHiragana } from './kana';
import type { Word } from './types';

/** The rows of the kana table, with every kana that belongs to one: が counts as か, ぱ as は, ゃ as や, っ as た. */
const ROWS: [row: string, kana: string][] = [
  ['あ', 'あいうえおぁぃぅぇぉゔ'], ['か', 'かきくけこがぎぐげごゕゖ'], ['さ', 'さしすせそざじずぜぞ'], ['た', 'たちつてとだぢづでどっ'], ['な', 'なにぬねの'],
  ['は', 'はひふへほばびぶべぼぱぴぷぺぽ'], ['ま', 'まみむめも'], ['や', 'やゆよゃゅょ'], ['ら', 'らりるれろ'], ['わ', 'わをんゎゐゑ'],
];
export const kanaRowOf = (reading: string): string => { const c = toHiragana(reading.normalize('NFC')).charAt(0); return c ? ROWS.find(([, k]) => k.includes(c))?.[0] ?? '他' : '他'; };

/** Words in the order of a Japanese dictionary, one group per row of the kana table. Rows without words are left out. */
export function byKanaRow<T extends Pick<Word, 'reading' | 'text'>>(words: T[]): [string, T[]][] {
  const m = new Map<string, T[]>();
  for (const w of words) { const r = kanaRowOf(w.reading || w.text); (m.get(r) ?? m.set(r, []).get(r)!).push(w); }
  return [...ROWS.map(([r]) => r), '他'].filter((r) => m.has(r)).map((r) => [r, m.get(r)!]);
}
