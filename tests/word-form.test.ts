import { describe, expect, it } from 'vitest';
import { weakWordItems, wordForms } from '../src/domain/wordForm';
import { blankWord } from '../src/data/repo';
import type { Attempt, Skill, Word } from '../src/domain/types';

const T0 = new Date(2026, 10, 1, 10).getTime();
const w = (id: string): Word => ({ ...blankWord({ text: id, reading: id, meaning: id }, T0), id });
const WORDS = ['a', 'b', 'c', 'd'].map(w);
let n = 0;
const at = (wordId: string, c: string, skill: Skill = 'recognition'): Attempt[] => [...c].map((ch) => ({
  id: `x${n++}`, wordId, sessionId: 's', ts: T0 + n * 60_000, exercise: 'meaning-mc', skill, shown: '', expected: '', submitted: '', correct: ch === 'y', firstTry: true, boxBefore: 0, responseMs: null, mistakes: [],
} as unknown as Attempt));

describe('word form', () => {
  const attempts = [...at('a', 'nn'), ...at('b', 'yyy'), ...at('c', 'y'), ...at('kana:h:あ', 'nn')];
  const forms = wordForms(WORDS, attempts);
  it('colours words by recent answers, skips unanswered words and kana', () => {
    expect(forms.get('a')!.tone).toBe('red'); expect(forms.get('b')!.tone).toBe('green'); expect(forms.get('c')!.tone).toBe('yellow');
    expect(forms.has('d')).toBe(false); expect(forms.has('kana:h:あ')).toBe(false);
  });
  it('mixes skills together', () => {
    const f = wordForms(WORDS, [...at('a', 'yy', 'recognition'), ...at('a', 'yy', 'recall')]);
    expect(f.get('a')).toEqual({ tone: 'green', right: 4, n: 4 });
  });
  it('practice list: red before yellow, never green, uses the skill that was missed', () => {
    const more = [...attempts, ...at('c', 'n', 'listening')]; // c: y then n -> red? 1 of 2 and latest wrong
    const f = wordForms(WORDS, more);
    const items = weakWordItems(f, more);
    expect(items.map((i) => i.wordId).sort()).toEqual(['a', 'c']);
    expect(items.find((i) => i.wordId === 'c')!.skill).toBe('listening');
    expect(items.find((i) => i.wordId === 'a')!.skill).toBe('recognition');
    const y = weakWordItems(wordForms(WORDS, [...at('b', 'yyy'), ...at('c', 'y')]), []);
    expect(y.map((i) => i.wordId)).toEqual(['c']);
    expect(weakWordItems(wordForms(WORDS, [...at('a', 'nn'), ...at('c', 'y')]), [], 15, true).map((i) => i.wordId)).toEqual(['a']); // red only
  });
});
