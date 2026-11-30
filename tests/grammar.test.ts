import { describe, expect, it } from 'vitest';
import { GRAMMAR, blankOf, grammarCheck, particleOf } from '../src/domain/grammar';
import { mulberry32 } from '../src/domain/distractors';
import { audioKey } from '../src/app/audioKey';
import recordings from '../src/data/audio.json';

const files = recordings as Record<string, string>;

describe('grammar lessons', () => {
  it('every example has its particle exactly where it says, and the lesson teaches that particle', () => {
    for (const l of GRAMMAR) {
      expect(l.examples).toHaveLength(3);
      for (const e of l.examples) {
        expect(particleOf(e), e.ja).toBe(l.particle);
        expect(e.ja.slice(e.at + 1)).not.toBe('');
      }
    }
  });
  it('the blank replaces exactly the particle', () => {
    const e = GRAMMAR[0]!.examples[0]!;
    expect(blankOf(e)).toBe('わたし＿＿学生です。');
  });
  it('wrong options are two different particles other than the right one', () => {
    for (const l of GRAMMAR) for (const e of l.examples) {
      expect(new Set([particleOf(e), ...e.wrong]).size).toBe(3);
      // は, が and も often fit the same blank, so they are never offered as a wrong answer
      expect(e.wrong.some((w) => 'はがも'.includes(w))).toBe(false);
    }
  });
  it('lessons are unique and every example sentence has a recording', () => {
    expect(new Set(GRAMMAR.map((l) => l.id)).size).toBe(GRAMMAR.length);
    const missing = GRAMMAR.flatMap((l) => l.examples.map((e) => e.ja)).filter((t) => !files[audioKey(t)]);
    expect(missing).toEqual([]);
  });
  it('a check asks every example once with the answer among three options', () => {
    for (const l of GRAMMAR) {
      const q = grammarCheck(l, mulberry32(7));
      expect(q).toHaveLength(3);
      for (const x of q) { expect(x.options).toHaveLength(3); expect(x.options).toContain(x.answer); }
    }
  });
});
