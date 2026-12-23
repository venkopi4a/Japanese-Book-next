import { describe, expect, it } from 'vitest';
import { LOOKALIKE_GROUPS, lookalikeIds, lookalikesOf } from '../src/domain/lookalikes';
import { KANA, KANA_BY_ID } from '../src/domain/kanaCourse';
import { kanaQuestion, type KanaForm } from '../src/domain/kanaPlan';
import { mulberry32 } from '../src/domain/distractors';

const byChar = new Map(KANA.map((k) => [k.char, k]));
const f = (tone: KanaForm['tone']): KanaForm => ({ tone, right: 0, n: tone === 'none' ? 0 : 3 });

describe('look-alike kana', () => {
  it('every character in a group is a real kana, a group never mixes scripts, and no two look-alikes sound the same', () => {
    for (const g of LOOKALIKE_GROUPS) {
      const ks = g.map((c) => byChar.get(c));
      expect(ks.every(Boolean), g.join()).toBe(true);
      expect(new Set(ks.map((k) => k!.script)).size).toBe(1);
      expect(new Set(ks.map((k) => k!.romaji)).size).toBe(ks.length);
    }
  });
  it('lookalikesOf merges overlapping groups and excludes the kana itself', () => {
    expect(lookalikesOf('ぬ').sort()).toEqual(['ね', 'め', 'れ', 'わ'].sort());
    expect(lookalikesOf('メ').sort()).toEqual(['ナ', 'ヌ', 'ノ'].sort());
    expect(lookalikesOf('か')).toEqual([]);
  });
  it('a hear-and-choose question for ぬ offers its look-alikes when they have been met', () => {
    const met = new Set(['ぬ', 'め', 'ね', 'れ', 'わ', 'か', 'さ', 'た'].map((c) => byChar.get(c)!.id));
    for (let seed = 1; seed <= 20; seed++) {
      const q = kanaQuestion(byChar.get('ぬ')!, 'listening', met, mulberry32(seed));
      expect(q.options).toHaveLength(4); expect(q.options).toContain('ぬ');
      expect(q.options.filter((o) => lookalikesOf('ぬ').includes(o))).toHaveLength(3);
    }
  });
  it('the drill needs two met look-alikes, lists weak kana first and is limited', () => {
    const id = (c: string) => byChar.get(c)!.id;
    expect(lookalikeIds(new Map([[id('ぬ'), f('red')]]))).toEqual([]);
    const form = new Map([[id('ぬ'), f('green')], [id('め'), f('red')], [id('か'), f('red')]]);
    const ids = lookalikeIds(form);
    expect(ids).toEqual([id('め'), id('ぬ')]); // か has no look-alike; red before green
    expect(lookalikeIds(form, 1)).toEqual([id('め')]);
    expect(lookalikeIds(form, 10, 'katakana')).toEqual([]);
    expect(ids.every((i) => KANA_BY_ID.has(i))).toBe(true);
  });
});

import { TELL_APART, tellApart } from '../src/domain/lookalikes';

describe('telling look-alikes apart', () => {
  it('every kana in a look-alike group has a one-line tip', () => {
    for (const g of LOOKALIKE_GROUPS) for (const c of g) expect(TELL_APART[c], c).toBeTruthy();
  });
  it('gives both tips only when the two are look-alikes', () => {
    expect(tellApart('ぬ', 'め')).toEqual({ answer: TELL_APART['ぬ'], picked: TELL_APART['め'] });
    expect(tellApart('シ', 'ツ')?.picked).toMatch(/side by side/);
    expect(tellApart('あ', 'ぬ')).toBeNull();
    expect(tellApart('あ', 'あ')).toBeNull();
  });
});
