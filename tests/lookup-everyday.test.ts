import { describe, expect, it } from 'vitest';
import dict from '../src/data/dictionary.json';
import words from './fixtures/everyday-words.json';
import { romajiOf } from '../src/app/exercise';
import { EVERYDAY } from '../src/domain/everyday';
import { buildIndex, classOf, lookup, type DictEntry } from '../src/domain/lookup';
import { verbForms } from '../src/domain/conjugate';

const D = dict as DictEntry[];
const ix = buildIndex(D);
const first = (q: string) => lookup(ix, q, 1)[0];

describe('everyday words: the one a beginner means comes first', () => {
  const list = words as [string, string[]][];
  it(`the first answer is right for at least 97 in 100, and the right one is always among the first three (${list.length} words)`, () => {
    const at = list.map(([q, want]) => [q, lookup(ix, q, 8).findIndex((m) => want.includes(m.text))] as const);
    const notFirst = at.filter(([, i]) => i !== 0).map(([q]) => q);
    expect(notFirst.length, notFirst.join(', ')).toBeLessThanOrEqual(list.length * 0.03);
    expect(at.filter(([, i]) => i < 0 || i > 2).map(([q]) => q)).toEqual([]);
  });
  it('the ones that were wrong before', () => {
    expect([first('apple'), first('to speak'), first('to like'), first('hundred'), first('i'), first('to study')].map((m) => m?.text)).toEqual(['りんご', '話す', '好き', '百', '私', '勉強する']);
  });
});

describe('the hand-written answers', () => {
  const rows = Object.entries(EVERYDAY);
  it('keys are typed the way the lookup reads them, readings are kana, nothing is empty', () => {
    for (const [k, list] of rows) {
      expect(k, k).toBe(k.toLowerCase().trim());
      expect(/^(a|an|the) /.test(k), k).toBe(false);
      expect(lookup(ix, k, 8)[0], k).toMatchObject({ text: list[0]![0], reading: list[0]![1] });
      for (const [text, reading, meaning, pos] of list) { expect(text && meaning && pos, k).toBeTruthy(); expect(reading, text).toMatch(/^[\u3041-\u30ff]+$/); }
    }
  });
  it('agree with the dictionary wherever it has the word', () => {
    for (const [text, reading] of rows.flatMap(([, l]) => l)) {
      const same = D.filter((e) => e[0] === text);
      if (same.length) expect(same.map((e) => e[1]), text).toContain(reading);
    }
  });
  it('are not repeated by the automatic matches below them', () => {
    for (const [k, list] of rows) for (const [text, reading] of list) expect(lookup(ix, k, 8).filter((m) => m.text === text && m.reading === reading), `${k} ${text}`).toHaveLength(1);
  });
});

describe('changed forms lead to the word', () => {
  const FORMS: [string, string, string | undefined][] = [
    ['tabemasu', '食べる', '食べます'], ['ikimasu', '行く', '行きます'], ['nomimashita', '飲む', '飲みました'], ['tabemasen', '食べる', '食べません'],
    ['食べます', '食べる', '食べます'], ['たべました', '食べる', '食べました'], ['yomimasu', '読む', '読みます'], ['kaerimasu', '帰る', '帰ります'],
    ['shimasu', 'する', 'します'], ['kimasu', '来る', '来ます'], ['tabete', '食べる', '食べて'], ['ikitai', '行く', '行きたい'],
    ['takakunai', '高い', '高くない'], ['高かった', '高い', '高かった'], ['benkyou shimasu', '勉強', '勉強します'], ['勉強しました', '勉強', '勉強しました'],
    ['oishii desu', 'おいしい', undefined], ['kirei desu', 'きれい', undefined],
  ];
  it.each(FORMS)('"%s" finds %s first', (q, text, form) => {
    const m = first(q);
    expect(m?.text).toBe(text);
    expect(m?.form?.text).toBe(form);
  });
  it('says what the form is called, and shows the polite form of every verb', () => {
    expect(first('tabemasu')).toMatchObject({ form: { name: 'polite form' }, polite: { text: '食べます', reading: 'たべます' } });
    expect(first('to drink')!.polite).toEqual({ text: '飲みます', reading: 'のみます' });
    expect(first('to study')!.polite).toEqual({ text: '勉強します', reading: 'べんきょうします' });
    expect(first('cat')!.polite).toBeUndefined();
  });
  it('the polite form of nearly every common verb finds it in the first three', () => {
    const verbs = D.filter((e) => e[2] === 'verb' && e[3] < 8000 && classOf(e));
    const miss = verbs.filter((e) => { const f = verbForms(e[1], classOf(e)!); return f && !lookup(ix, romajiOf(f.masu), 3).some((m) => m.reading === e[1]); });
    expect(miss.length, miss.map((e) => e[0]).join(' ')).toBeLessThan(verbs.length * 0.03);
  });
  it('an English word stays an English word', () => {
    expect(first('kite')!.text).toBe('凧');
    expect(first('date')!.text).toBe('デート');
  });
});

describe('romaji shown for a reading', () => {
  it('はは (mother) is haha; the particle は at the end is still wa', () => {
    expect(romajiOf('はは')).toBe('haha');
    expect(romajiOf('これは')).toBe('korewa');
    expect(romajiOf('こんにちは')).toBe('konnichiwa');
  });
});
