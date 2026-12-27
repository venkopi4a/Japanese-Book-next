import { describe, expect, it } from 'vitest';
import { KANA, kanaOf } from '../src/domain/kanaCourse';
import { HIRAGANA_ORIGIN, KATAKANA_ORIGIN, originFor } from '../src/domain/kanaOrigins';
import { KANA_PICTURE } from '../src/domain/kanaPictures';

describe('kana pictures and origins', () => {
  const basic = KANA.filter((k) => k.stage === 'basic');
  it('every basic kana has a picture and a story, voiced and combined ones have none', () => {
    expect(basic).toHaveLength(92);
    for (const k of basic) {
      expect(k.emoji, k.char).toBeTruthy();
      expect(k.hint.length, k.char).toBeGreaterThan(20);
      expect(KANA_PICTURE[k.char]).toBeTruthy();
    }
    expect(KANA.filter((k) => k.stage !== 'basic').every((k) => !k.emoji)).toBe(true);
  });
  it('no two kana share the same story', () => {
    const stories = basic.map((k) => k.hint);
    expect(new Set(stories).size).toBe(stories.length);
  });
  it('the picture word starts with the sound of the kana (sail is "say", owl is "ow")', () => {
    const story = (c: string) => KANA_PICTURE[c]![1];
    expect([story('さ'), story('わ'), story('ウ'), story('ナ'), story('ル')].join(' ')).not.toMatch(/\b(sail|whale|owl|nail|run)/i);
    expect(story('ナ')).toContain('ナイフ');
  });
  it('every basic kana, hiragana and katakana, has an origin kanji', () => {
    for (const k of kanaOf('hiragana').filter((x) => x.stage === 'basic')) expect(HIRAGANA_ORIGIN[k.char], k.char).toBeTruthy();
    for (const k of kanaOf('katakana').filter((x) => x.stage === 'basic')) expect(KATAKANA_ORIGIN[k.char], k.char).toBeTruthy();
    expect(originFor('ア')?.[0]).toBe('阿');
    expect(originFor('あ')?.[0]).toBe('安');
  });
});
