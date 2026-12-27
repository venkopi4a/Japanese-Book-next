import { describe, expect, it } from 'vitest';
import { reviewExamples, GRAMMAR, blankOf, grammarCheck, particleOf } from '../src/domain/grammar';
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
        expect(e.ja.slice(e.at + l.particle.length)).not.toBe('');
      }
    }
  });
  it('the blank replaces exactly the particle', () => {
    const e = GRAMMAR[0]!.examples[0]!;
    expect(blankOf(e)).toBe('わたし＿＿学生です。');
  });
  it('wrong options are two different options other than the right one', () => {
    for (const l of GRAMMAR) for (const e of l.examples) {
      expect(new Set([particleOf(e), ...e.wrong]).size).toBe(3);
      // は, が and も often fit the same blank, so they are never offered as a wrong answer
      expect(e.wrong.some((w) => 'はがも'.includes(w))).toBe(false);
    }
  });
  it('lessons are unique and every example sentence has a recording', () => {
    expect(new Set(GRAMMAR.map((l) => l.id)).size).toBe(GRAMMAR.length);
    const missing = GRAMMAR.flatMap((l) => reviewExamples(l).map((e) => e.ja)).filter((t) => !files[audioKey(t)]);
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

import { buildIsRight, buildQuestion, grammarBuild, lessonTotal, plainOf, tilesOf, GRAMMAR_GROUPS } from '../src/domain/grammar';
import { better, normaliseScores } from '../src/app/grammarProgress';
import { sentenceTiles, buildSentences, SENTENCES } from '../src/domain/sentences';
import library from '../src/data/library.json';

describe('sentence endings and build it', () => {
  it('there are particle lessons and sentence-ending lessons, each in a group', () => {
    expect(GRAMMAR.filter((l) => l.kind === 'particle')).toHaveLength(9);
    expect(GRAMMAR.filter((l) => l.kind === 'ending').map((l) => l.particle)).toEqual(['です', 'ません', 'ました', 'じゃないです', 'でした', 'くない']);
    expect(GRAMMAR_GROUPS.map((g) => g.kind)).toEqual(['particle', 'ending']);
  });
  it('the ending blank covers the whole ending', () => {
    const masen = GRAMMAR.find((l) => l.id === 'masen')!;
    expect(masen.examples.map(blankOf)).toEqual(['お茶を飲み＿＿。', '肉を食べ＿＿。', 'テレビを見＿＿。']);
  });
  it('every example’s tiles spell it exactly, and every wrong option has a "why" line', () => {
    for (const l of GRAMMAR) for (const e of l.examples) {
      expect(tilesOf(e).join(''), e.ja).toBe(plainOf(e.ja));
      expect(tilesOf(e).length, e.ja).toBeGreaterThanOrEqual(2);
      for (const w of e.wrong) expect(l.why[w], `${l.id} ${w}`).toBeTruthy();
    }
  });
  it('build tiles never start in the right order, and identical tiles may swap', () => {
    const to = GRAMMAR.find((l) => l.id === 'to')!.examples[0]!; // 手袋 と 帽子 と コート です
    for (let seed = 1; seed < 30; seed++) {
      const q = buildQuestion(to, mulberry32(seed));
      expect(q.tiles.join('|')).not.toBe(q.answer.join('|'));
      expect([...q.tiles].sort()).toEqual([...q.answer].sort());
    }
    const q = buildQuestion(to, mulberry32(1));
    expect(buildIsRight(q, ['手袋', 'と', '帽子', 'と', 'コート', 'です'])).toBe(true);
    expect(buildIsRight(q, ['帽子', 'と', '手袋', 'と', 'コート', 'です'])).toBe(false);
  });
  it('a lesson is 3 checks + 2 builds', () => {
    for (const l of GRAMMAR) { expect(lessonTotal(l)).toBe(5); expect(grammarBuild(l, mulberry32(3))).toHaveLength(2); }
  });
});

describe('grammar scores', () => {
  it('old scores (a plain number) were out of 3; malformed ones are dropped', () => {
    expect(normaliseScores({ wa: 3, o: { score: 4, total: 5 }, bad: 'x', z: { score: 1, total: 0 } })).toEqual({ wa: { score: 3, total: 3 }, o: { score: 4, total: 5 } });
  });
  it('the better score wins: a higher share, then the longer lesson', () => {
    expect(better({ score: 2, total: 3 }, { score: 4, total: 5 })).toEqual({ score: 4, total: 5 });
    expect(better({ score: 3, total: 3 }, { score: 4, total: 5 })).toEqual({ score: 3, total: 3 });
    expect(better({ score: 3, total: 3 }, { score: 5, total: 5 })).toEqual({ score: 5, total: 5 });
  });
});

describe('build sentences practice', () => {
  const known = (library as { text: string }[]).map((w) => w.text);
  it('cuts the built-in sentences into tiles that spell them; pointing words stay whole', () => {
    const cut = SENTENCES.map((s) => sentenceTiles(s.ja, known)).filter(Boolean) as string[][];
    expect(cut.length).toBeGreaterThanOrEqual(50);
    expect(sentenceTiles('あの人は弁護士です。', known)).toEqual(['あの', '人', 'は', '弁護士', 'です']);
    expect(sentenceTiles('ここは静かな町です。', known)).toEqual(['ここ', 'は', '静かな', '町', 'です']);
    expect(sentenceTiles('一時半です。', known)).toBeNull(); // too short to build
  });
  it('prefers sentences whose words have been met, and includes the learner’s own examples', () => {
    const words = (library as { id: string; text: string }[]).map((w) => ({ id: w.id, text: w.text, examples: [], deletedAt: null }));
    const mizu = { id: 'own', text: '水', examples: [{ ja: '水をください。', en: 'Water, please.' }], deletedAt: null };
    const all = buildSentences([...words, mizu], new Set(), 1000);
    expect(all.some((s) => s.ja === '水をください。' && s.build === '水|を|ください')).toBe(true);
    const metIds = new Set(words.filter((w) => ['ニュース', '見ます'].includes(w.text)).map((w) => w.id));
    expect(buildSentences([...words, mizu], metIds, 1).map((s) => s.ja)).toEqual(['ニュースを見ます。']);
  });
});
