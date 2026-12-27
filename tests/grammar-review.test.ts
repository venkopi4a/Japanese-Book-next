import { beforeEach, describe, expect, it } from 'vitest';
import { loadGrammar, mergeGrammar, normaliseScores, saveGrammar, saveGrammarReview } from '../src/app/grammarProgress';
import { mulberry32 } from '../src/domain/distractors';
import { GRAMMAR, blankOf, particleOf, plainOf, reviewExamples, tilesOf } from '../src/domain/grammar';
import { afterReview, dueGrammar, grammarQuiz, isGrammarDue, mixGrammar, startReviews } from '../src/domain/grammarReview';
import { listenRound, wrongMeanings } from '../src/domain/listen';
import { DAY, startOfDay } from '../src/domain/scheduler';
import { buildSentences, SENTENCES } from '../src/domain/sentences';

const NOW = new Date(2026, 5, 10, 9).getTime(), day = (n: number) => NOW + n * DAY;
const mem = new Map<string, string>();
beforeEach(() => { mem.clear(); (globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) }; });

describe('grammar comes back', () => {
  it('a finished lesson is asked tomorrow, then after 1, 2, 4 … days; a miss brings it back tomorrow at half', () => {
    let s = startReviews({ score: 5, total: 5 } as { score: number; total: number; step?: number; due?: number; last?: number }, NOW);
    expect(isGrammarDue(s, NOW)).toBe(false); expect(isGrammarDue(s, day(1))).toBe(true);
    s = afterReview(s, true, day(1)); expect(isGrammarDue(s, day(1))).toBe(false); expect(isGrammarDue(s, day(2))).toBe(true);
    s = afterReview(s, true, day(2)); expect(s.due).toBe(startOfDay(day(4)));
    s = afterReview(s, true, day(4)); expect(s.due).toBe(startOfDay(day(8)));
    const kept = afterReview(s, true, day(5)); expect(kept).toEqual(s);                         // not due: nothing changes
    s = afterReview(s, false, day(8)); expect([s.step, s.due]).toEqual([1, startOfDay(day(9))]);
  });
  it('lessons finished before reviews existed are due, but never more than three a day', () => {
    let scores = normaliseScores(Object.fromEntries(GRAMMAR.map((l) => [l.id, { score: 4, total: 5 }])));
    expect(dueGrammar(scores, NOW)).toHaveLength(3);
    const first = dueGrammar(scores, NOW)[0]!;
    scores = { ...scores, [first.id]: afterReview(scores[first.id]!, false, NOW) };
    expect(dueGrammar(scores, NOW)).toHaveLength(2); expect(dueGrammar(scores, NOW).map((l) => l.id)).not.toContain(first.id);
    expect(dueGrammar({}, NOW)).toEqual([]);
  });
  it('saved per person; finishing the lesson again keeps its dates', () => {
    saveGrammar('p', 'wa', 3, 5, NOW); expect(loadGrammar('p').wa).toMatchObject({ score: 3, total: 5, step: 0, due: startOfDay(day(1)) });
    saveGrammarReview('p', 'wa', true, day(1));
    const due = loadGrammar('p').wa!.due;
    expect(saveGrammar('p', 'wa', 5, 5, day(1)).wa).toMatchObject({ score: 5, total: 5, step: 1, due });
    expect(saveGrammarReview('p', 'never-done', true, NOW)['never-done']).toBeUndefined();
  });
  it('old backups still work, and merging keeps the best score and the later review', () => {
    expect(normaliseScores({ wa: 2, o: { score: 4, total: 5 }, no: { score: 1, total: 5, step: 'x', due: 3 } })).toEqual({ wa: { score: 2, total: 3 }, o: { score: 4, total: 5 }, no: { score: 1, total: 5 } });
    saveGrammar('p', 'wa', 5, 5, NOW); saveGrammarReview('p', 'wa', true, day(1));
    const mine = loadGrammar('p').wa!;
    mergeGrammar('p', { wa: 2 }); expect(loadGrammar('p').wa).toEqual(mine);
    mergeGrammar('p', { wa: { score: 1, total: 5, step: 3, due: startOfDay(day(9)), last: day(5) } });
    expect(loadGrammar('p').wa).toEqual({ score: 5, total: 5, step: 3, due: startOfDay(day(9)), last: day(5) });
  });
});

describe('the questions', () => {
  it('every review sentence is cut right and has two wrong options that are explained', () => {
    for (const l of GRAMMAR) {
      const list = reviewExamples(l);
      expect(new Set(list.map((e) => plainOf(e.ja))).size, l.id).toBe(6);
      for (const e of list) {
        expect(particleOf(e), e.ja).toBe(l.particle); expect(tilesOf(e).join('')).toBe(plainOf(e.ja)); expect(blankOf(e)).toContain('＿＿');
        expect(new Set([l.particle, ...e.wrong]).size).toBe(3); for (const w of e.wrong) expect(l.why[w], `${l.id} ${w}`).toBeTruthy();
        expect(e.wrong.some((w) => 'はがも'.includes(w))).toBe(false);
      }
    }
  });
  it('gets harder with every step: pick it, build it, build it by ear', () => {
    const l = GRAMMAR[0]!, kinds = [0, 1, 2, 3].map((s) => grammarQuiz(l, s, mulberry32(3)).kind);
    expect(kinds).toEqual(['gap', 'build', 'listen', 'gap']); expect(grammarQuiz(l, 2, mulberry32(3), false).kind).toBe('build');
    for (const x of GRAMMAR) for (let r = 0; r < 12; r++) { const q = grammarQuiz(x, 1, mulberry32(r)); if (q.kind !== 'gap') expect(q.build.tiles.length).toBeGreaterThan(2); }
  });
  it('is spread through the first round', () => {
    const w = Array.from({ length: 30 }, (_, i) => `w${i}`), mixed = mixGrammar(w, ['a', 'b', 'c']);
    expect(['a', 'b', 'c'].map((g) => mixed.indexOf(g))).toEqual([3, 9, 15]); expect(mixed).toHaveLength(33);
    expect(mixGrammar(['w'], ['a', 'b'])).toEqual(['w', 'a', 'b']);
  });
});

describe('listening to sentences', () => {
  const pool = [...buildSentences([], new Set()), ...GRAMMAR.flatMap(reviewExamples)];
  it('the wrong meanings are close, but never say the same', () => {
    const s = pool.find((x) => x.en === 'I drank water.')!;
    for (let r = 0; r < 20; r++) { const w = wrongMeanings(s, pool, mulberry32(r)); expect(w).toHaveLength(2); expect(w).not.toContain(s.en); expect(w.some((x) => /water|drink/.test(x))).toBe(true); }
    const friend = pool.find((x) => x.ja === 'ベトナム人の友達です。') ?? { ja: 'x', en: 'This is my Vietnamese friend.', build: 'a|b|c' };
    expect(wrongMeanings(friend, [...pool, { ja: 'y', en: 'It is a Vietnamese friend.', build: 'a|b' }], mulberry32(1))).not.toContain('It is a Vietnamese friend.');
  });
  it('a round has eight different sentences, both kinds, recorded ones first', () => {
    const q = listenRound(pool, mulberry32(5));
    expect(new Set(q.map((x) => x.ja)).size).toBe(8); expect(q.some((x) => x.kind === 'meaning')).toBe(true); expect(q.some((x) => x.kind === 'build')).toBe(true);
    for (const x of q) if (x.kind === 'meaning') { expect(x.options).toHaveLength(3); expect(x.options).toContain(x.en); } else expect(x.build.split('|').length).toBeGreaterThan(2);
    const only = new Set(SENTENCES.slice(0, 5).map((s) => s.ja));
    expect(listenRound(pool, mulberry32(5), (ja) => only.has(ja)).slice(0, 4).every((x) => only.has(x.ja))).toBe(true);
    expect(listenRound([], mulberry32(1))).toEqual([]);
  });
});
