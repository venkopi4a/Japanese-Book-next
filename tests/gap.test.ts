import { describe, expect, it } from 'vitest';
import { buildExercise, type Known } from '../src/app/exercise';
import { DEFAULTS } from '../src/app/settings';
import { LIBRARY } from '../src/data/library';
import { blankWord } from '../src/data/repo';
import { mulberry32 } from '../src/domain/distractors';
import { newState } from '../src/domain/scheduler';
import { GAP, SENTENCES, gapped, sentencesFor, slotOf } from '../src/domain/sentences';
import { EXERCISE_FOR, unlockedSkills } from '../src/domain/session';
import { SKILLS, type Skill, type SkillState, type Word } from '../src/domain/types';

const NOW = new Date(2026, 10, 11, 10).getTime();
const WORDS: Word[] = LIBRARY.map((l, i) => ({ ...blankWord({ ...l }, NOW), id: `w${i}` }));
const all: Known = { met: new Set(WORDS.map((x) => x.id)), readingKnown: new Set(), katakanaDone: false };
const st = (id: string, skill: Skill, box: number): SkillState => ({ ...newState(id, skill, NOW), box });
const magazine = WORDS.find((x) => x.text === '雑誌')!;

describe('fill the gap', () => {
  it('is a skill with its own exercise type', () => {
    expect(SKILLS).toContain('gap'); expect(EXERCISE_FOR.gap).toBe('gap-mc');
  });
  it('every written sentence has each target exactly once and every target is a library word', () => {
    const texts = new Set(LIBRARY.map((l) => l.text));
    for (const s of SENTENCES) {
      expect(s.gap.length).toBeGreaterThan(0);
      for (const g of s.gap) { expect(texts.has(g)).toBe(true); expect(s.ja.split(g).length - 1).toBe(1); }
    }
  });
  it('gapped() blanks the target and fills it back', () => {
    const s = SENTENCES.find((x) => x.gap.includes('雑誌'))!;
    const { blank, filled } = gapped(s, '雑誌');
    expect(blank).toContain(GAP); expect(blank).not.toContain('雑誌'); expect(filled).toBe(s.ja);
  });
  it('sentencesFor adds the learner\'s own example when the word appears exactly once', () => {
    const mine = { ja: '雑誌が好きです。', en: 'I like magazines.' };
    const w2 = { ...magazine, examples: [mine, { ja: '雑誌雑誌', en: 'twice' }] };
    const got = sentencesFor(w2).map((s) => s.ja);
    expect(got).toContain(mine.ja); expect(got).not.toContain('雑誌雑誌');
    expect(new Set(got).size).toBe(got.length);
  });
  it('unlocks once recall was right, and only if a sentence exists', () => {
    const s = new Map<Skill, SkillState>([['recognition', st(magazine.id, 'recognition', 2)], ['recall', st(magazine.id, 'recall', 0)]]);
    expect(unlockedSkills(magazine, s)).not.toContain('gap');
    s.set('recall', st(magazine.id, 'recall', 1));
    expect(unlockedSkills(magazine, s)).toContain('gap');
    const none = { ...magazine, text: 'ほげ', examples: [] };
    expect(unlockedSkills(none, s)).not.toContain('gap');
  });
  it('question: sentence with a gap, four different options of the same kind, the answer among them', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const ex = buildExercise(magazine, 'gap', WORDS, DEFAULTS, mulberry32(seed), all);
      expect(ex.type).toBe('gap-mc'); expect(ex.promptKind).toBe('sentence');
      expect(ex.prompt).toContain(GAP); expect(ex.gloss).toBeTruthy(); expect(ex.filled).toContain('雑誌');
      expect(ex.options).toHaveLength(4); expect(new Set(ex.options).size).toBe(4);
      expect(ex.options).toContain('雑誌'); expect(ex.answer).toBe('雑誌'); expect(ex.optionsJa).toBe(true);
      for (const o of ex.options) expect(slotOf(WORDS.find((x) => x.text === o)!)).toBe('noun');
      // no wrong option may also fit by already being in the sentence
      for (const o of ex.options.filter((x) => x !== '雑誌')) expect(ex.filled!.includes(o)).toBe(false);
    }
  });
});
