import { describe, expect, it } from 'vitest';
import { CONTRASTS, ROUND, contrastRound } from '../src/domain/contrasts';
import { mulberry32 } from '../src/domain/distractors';
import { audioKey } from '../src/app/audioKey';
import library from '../src/data/library.json';

describe('long or short?', () => {
  it('every pair differs only by length: the long word is the short one plus one beat', () => {
    for (const c of CONTRASTS) {
      const s = audioKey(c.short.text), l = audioKey(c.long.text);
      const inserted = [...l].filter((_, i) => l.slice(0, i) + l.slice(i + 1) === s).map((_, __, ) => 1).length > 0
        && [...l].some((ch, i) => l.slice(0, i) + l.slice(i + 1) === s && 'っーあいうえお'.includes(ch));
      expect(inserted, `${s} -> ${l}`).toBe(true);
      expect(s).not.toBe(l);
    }
  });
  it('none of the words is a starter word (those use another voice and would give the answer away)', () => {
    const lib = new Set((library as { reading: string }[]).map((w) => audioKey(w.reading)));
    for (const c of CONTRASTS) { expect(lib.has(audioKey(c.short.text))).toBe(false); expect(lib.has(audioKey(c.long.text))).toBe(false); }
  });
  it('a round has distinct pairs, two options, and the answer is the word that was played', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = contrastRound(mulberry32(seed));
      expect(r).toHaveLength(Math.min(ROUND, CONTRASTS.length));
      expect(new Set(r.map((q) => q.contrast.short.text)).size).toBe(r.length);
      for (const q of r) { expect(q.options).toHaveLength(2); expect(q.answer).toBe(q.contrast[q.heard].text); expect(q.options).toContain(q.answer); }
    }
    const sides = new Set(Array.from({ length: 30 }, (_, i) => contrastRound(mulberry32(i + 1)).map((q) => q.heard)).flat());
    expect(sides.size).toBe(2);
  });
});
