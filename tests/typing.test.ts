import { describe, expect, it } from 'vitest';
import { keyboardFit } from '../src/app/keyboard';
import { typedLast } from '../src/domain/session';
import type { Skill } from '../src/domain/types';

describe('typed questions come last in a round, so the keyboard opens once', () => {
  const items = (['spelling', 'recognition', 'dictation', 'reading', 'recall'] as Skill[]).map((skill, i) => ({ skill, wordId: `w${i}` }));
  it('keeps every item and the order inside both halves', () => {
    expect(typedLast(items).map((i) => i.wordId)).toEqual(['w1', 'w3', 'w4', 'w0', 'w2']);
    expect(typedLast([])).toEqual([]);
  });
  it('reading counts as typed only when the setting says it is typed', () => {
    expect(typedLast(items, true).map((i) => i.wordId)).toEqual(['w1', 'w4', 'w0', 'w2', 'w3']);
  });
});

describe('fitting the screen above the keyboard', () => {
  const vv = (height: number, offsetTop = 0, scale = 1) => ({ height, offsetTop, scale });
  it('only while a field is in use and the visible part is much smaller than the page', () => {
    expect(keyboardFit(vv(460, 12.4), 844, true)).toEqual({ height: 460, top: 12 });
    expect(keyboardFit(vv(460), 844, false)).toBeNull();
    expect(keyboardFit(vv(844), 844, true)).toBeNull();
    expect(keyboardFit(vv(760), 844, true)).toBeNull();        // a browser bar, not a keyboard
    expect(keyboardFit(vv(400, 0, 2), 844, true)).toBeNull();  // zoomed in with two fingers
  });
});
