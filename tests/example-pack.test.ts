import { describe, expect, it } from 'vitest';
import pack from '../src/data/tatoeba.json';
import { containsWord, examplesFor, needsExample, searchForms, type PackEntry } from '../src/domain/examplePack';
import type { Word } from '../src/domain/types';

const P = pack as PackEntry[];
const w = (text: string, kind: Word['kind'] = 'word') => ({ text, kind });

describe('example sentence pack', () => {
  it('is a list of short Japanese sentences with English, polite ones first', () => {
    expect(P.length).toBeGreaterThan(5000);
    for (const [ja, en] of P) { expect(ja).toMatch(/[。？]$/); expect(en.length).toBeGreaterThan(1); expect(ja.replace(/[。？、！]/g, '').length).toBeLessThanOrEqual(16); }
    const firstPlain = P.findIndex(([ja]) => !/(です|ます|ました|ません|でした|ましょう|ください)か?[。？]$/.test(ja));
    expect(P.slice(firstPlain).some(([ja]) => /です。$/.test(ja))).toBe(false);
  });
  it('a verb in dictionary form is also searched by its ます-stem', () => {
    expect(searchForms(w('食べる', 'verb'))).toEqual(['食べる', '食べ', '食べり']);
    expect(searchForms(w('飲む', 'verb'))).toEqual(['飲む', '飲み']);
    expect(searchForms(w('勉強する', 'verb'))).toEqual(['勉強する', '勉強']);
    expect(searchForms(w('猫', 'noun'))).toEqual(['猫']);
  });
  it('a kanji word is not matched inside a longer kanji word', () => {
    expect(containsWord('明日は雨です。', '雨')).toBe(true);
    expect(containsWord('梅雨です。', '雨')).toBe(false);
  });
  it('finds real, polite examples for words people add', () => {
    for (const t of ['猫', '水', '駅', '傘', '財布', '電車']) {
      const ex = examplesFor(w(t, 'noun'), P);
      expect(ex.length, t).toBeGreaterThan(0);
      expect(ex[0]!.ja, t).toContain(t);
    }
    expect(examplesFor(w('食べる', 'verb'), P)[0]!.ja).toMatch(/食べ/);
    expect(examplesFor(w('xyz'), P)).toEqual([]);
  });
  it('only the learner’s own words without examples, each tried once', () => {
    const base = { reading: '', meaning: '', topic: null, unit: null, note: null, favourite: false, createdAt: 0, updatedAt: 0, deletedAt: null } as unknown as Word;
    const words = [
      { ...base, id: 'a', text: '猫', source: 'user', examples: [] },
      { ...base, id: 'b', text: '犬', source: 'library', examples: [] },
      { ...base, id: 'c', text: '机', source: 'user', examples: [{ ja: 'x', en: 'y' }] },
      { ...base, id: 'd', text: '傘', source: 'photo', examples: [] },
    ] as Word[];
    expect(needsExample(words, new Set()).map((x) => x.id)).toEqual(['a', 'd']);
    expect(needsExample(words, new Set(['a'])).map((x) => x.id)).toEqual(['d']);
  });
});
