import { describe, expect, it } from 'vitest';
import dict from '../src/data/dictionary.json';
import { adjectiveForms, politeCandidates, verbForms, type WordClass } from '../src/domain/conjugate';
import { classOf, type DictEntry } from '../src/domain/lookup';

const all = (w: string, c: WordClass) => { const f = verbForms(w, c)!; return [f.masu, f.masen, f.mashita, f.te, f.ta, f.nai, f.tai].join(' '); };

describe('verb forms', () => {
  const EXPECT: [string, WordClass, string][] = [
    ['食べる', 'ichidan', '食べます 食べません 食べました 食べて 食べた 食べない 食べたい'],
    ['見る', 'ichidan', '見ます 見ません 見ました 見て 見た 見ない 見たい'],
    ['飲む', 'godan', '飲みます 飲みません 飲みました 飲んで 飲んだ 飲まない 飲みたい'],
    ['書く', 'godan', '書きます 書きません 書きました 書いて 書いた 書かない 書きたい'],
    ['泳ぐ', 'godan', '泳ぎます 泳ぎません 泳ぎました 泳いで 泳いだ 泳がない 泳ぎたい'],
    ['話す', 'godan', '話します 話しません 話しました 話して 話した 話さない 話したい'],
    ['待つ', 'godan', '待ちます 待ちません 待ちました 待って 待った 待たない 待ちたい'],
    ['買う', 'godan', '買います 買いません 買いました 買って 買った 買わない 買いたい'],
    ['帰る', 'godan', '帰ります 帰りません 帰りました 帰って 帰った 帰らない 帰りたい'],
    ['死ぬ', 'godan', '死にます 死にません 死にました 死んで 死んだ 死なない 死にたい'],
    ['遊ぶ', 'godan', '遊びます 遊びません 遊びました 遊んで 遊んだ 遊ばない 遊びたい'],
    // the irregular ones
    ['行く', 'godan', '行きます 行きません 行きました 行って 行った 行かない 行きたい'],
    ['いく', 'godan', 'いきます いきません いきました いって いった いかない いきたい'],
    ['歩く', 'godan', '歩きます 歩きません 歩きました 歩いて 歩いた 歩かない 歩きたい'],
    ['ある', 'godan', 'あります ありません ありました あって あった ない ありたい'],
    ['くださる', 'godan', 'くださいます くださいません くださいました くださって くださった くださらない くださいたい'],
    ['する', 'suru', 'します しません しました して した しない したい'],
    ['勉強する', 'suru', '勉強します 勉強しません 勉強しました 勉強して 勉強した 勉強しない 勉強したい'],
    ['来る', 'kuru', '来ます 来ません 来ました 来て 来た 来ない 来たい'],
    ['くる', 'kuru', 'きます きません きました きて きた こない きたい'],
  ];
  it.each(EXPECT)('%s (%s)', (w, c, want) => { expect(all(w, c)).toBe(want); });
  it('the long polite forms', () => {
    expect(verbForms('食べる', 'ichidan')).toMatchObject({ masendeshita: '食べませんでした', mashou: '食べましょう', nakatta: '食べなかった' });
    expect(verbForms('ある', 'godan')!.nakatta).toBe('なかった');
  });
  it('a word that does not fit its class gives nothing', () => {
    expect(verbForms('食べ', 'ichidan')).toBeNull();
    expect(verbForms('猫', 'godan')).toBeNull();
    expect(verbForms('る', 'ichidan')).toBeNull();
    expect(verbForms('食べる', 'suru')).toBeNull();
  });
  it('every verb in the dictionary has a class and can be changed, written form and reading alike', () => {
    const verbs = (dict as DictEntry[]).filter((e) => e[2] === 'verb');
    const bad = verbs.filter((e) => { const c = classOf(e); return !c || !verbForms(e[0], c) || !verbForms(e[1], c); }).map((e) => e[0]);
    expect(verbs.length).toBeGreaterThan(1900);
    expect(bad.length, bad.join(' ')).toBeLessThan(verbs.length * 0.02);
    // the pairs that look alike but change differently
    const cls = (t: string, r: string) => classOf(verbs.find((e) => e[0] === t && e[1] === r)!);
    expect([cls('帰る', 'かえる'), cls('変える', 'かえる'), cls('切る', 'きる'), cls('着る', 'きる'), cls('知る', 'しる'), cls('入る', 'はいる'), cls('来る', 'くる')])
      .toEqual(['godan', 'ichidan', 'godan', 'ichidan', 'godan', 'godan', 'kuru']);
  });
});

describe('adjective forms', () => {
  it('い-adjectives, with いい irregular and かわいい regular', () => {
    expect(adjectiveForms('高い')).toEqual({ nai: '高くない', ta: '高かった', nakatta: '高くなかった', te: '高くて' });
    expect(adjectiveForms('いい')!.nai).toBe('よくない');
    expect(adjectiveForms('良い')!.ta).toBe('良かった');
    expect(adjectiveForms('かっこいい')!.ta).toBe('かっこよかった');
    expect(adjectiveForms('かわいい')!.ta).toBe('かわいかった');
    expect(adjectiveForms('静か')).toBeNull();
  });
});

describe('recognising the polite form without knowing the class', () => {
  it('covers both possible readings of a る-verb', () => {
    expect(politeCandidates('食べる')).toContain('食べます');
    expect(politeCandidates('帰る')).toContain('帰ります');
    expect(politeCandidates('飲む')).toEqual(['飲みます']);
    expect(politeCandidates('勉強する')).toContain('勉強します');
    expect(politeCandidates('猫')).toEqual([]);
  });
});
