import { describe, expect, it } from 'vitest';
import { kanaForm, kanaSummary } from '../src/domain/kanaPlan';
import type { Attempt } from '../src/domain/types';

const DAY = 86_400_000, T0 = new Date(2026, 10, 1, 10).getTime();
const at = (id: string, correct: boolean, i: number, firstTry = true): Attempt => ({
  id: `${id}${i}`, wordId: id, sessionId: 's', ts: T0 + i * DAY, exercise: 'recognition-mc', skill: 'recognition', shown: '', expected: '', submitted: '',
  correct, firstTry, boxBefore: 0, responseMs: null, mistakes: [],
} as unknown as Attempt);
const run = (pattern: string) => kanaForm([...pattern].map((c, i) => at('kana:h:あ', c === 'y', i)));

describe('kana form (red / yellow / green)', () => {
  it('no answers: none', () => expect(run('').tone).toBe('none'));
  it('one early miss is not red yet; one right is not green yet', () => {
    expect(run('n').tone).toBe('yellow'); expect(run('y').tone).toBe('yellow'); expect(run('yy').tone).toBe('yellow');
  });
  it('green needs 3+ answers and at least 80% right', () => {
    expect(run('yyy').tone).toBe('green'); expect(run('yyyyy').tone).toBe('green'); expect(run('nyyyyy').tone).toBe('green');
    expect(run('nyny').tone).toBe('yellow'); expect(run('ynyn').tone).toBe('red'); expect(run('nyyyn').tone).toBe('yellow'); expect(run('yyyyn').tone).toBe('green'); // 4 of 5
  });
  it('red: under 60% right, or the last two both wrong', () => {
    expect(run('yn').tone).toBe('red'); // 50% and the latest was wrong
    expect(run('ny').tone).toBe('yellow'); // 50% but the latest was right
    expect(run('nn').tone).toBe('red');
    expect(run('yyyyyynn').tone).toBe('red'); // recent slip beats the old streak
    expect(run('nnnyyy').tone).toBe('yellow'); // recovering: latest right
  });
  it('only the last 6 first-try answers count and retries are ignored', () => {
    expect(run('nnnnnnyyyyyy').tone).toBe('green');
    const f = kanaForm([at('k', true, 0), at('k', false, 1, false), at('k', false, 2, false), at('k', true, 3)]);
    expect(f).toEqual({ tone: 'yellow', right: 2, n: 2 });
  });
  it('kanaSummary exposes a form for every kana and keeps levels unchanged', () => {
    const s = kanaSummary([], [at('kana:h:あ', false, 0), at('kana:h:あ', false, 1)]);
    expect(s.form.size).toBe(s.levels.size);
    expect(s.form.get('kana:h:あ')!.tone).toBe('red');
    expect(s.levels.get('kana:h:あ')).toBe('learning');
    expect(s.form.get('kana:h:い')!.tone).toBe('none');
  });
});
