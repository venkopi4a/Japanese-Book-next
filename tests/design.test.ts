import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { inkPath, inkWidths, settle, type InkPoint } from '../src/domain/brush';
import { kanaReviewedToday, planProgress, wordsReviewedToday } from '../src/domain/dayPlan';
import { dragCloses, dragIntent } from '../src/domain/drag';
import { KANA } from '../src/domain/kanaCourse';
import { byKanaRow, kanaRowOf } from '../src/domain/kanaRows';
import { daysText, roundMoves } from '../src/domain/moves';
import { DAY, startOfDay } from '../src/domain/scheduler';
import { dist, judgeStroke, type Pt } from '../src/domain/trace';
import type { Attempt, SkillState } from '../src/domain/types';
import { wordSchedules } from '../src/domain/wordSchedule';
import { WRITE_ROUND, writable, writeRound } from '../src/domain/writeKana';
import { FLOWER } from '../src/ui/Hanamaru';

const NOW = new Date(2026, 5, 20, 12).getTime(), day = (n: number) => startOfDay(NOW) - n * DAY + 9 * 3600e3;
const state = (wordId: string, ago: number, skill = 'recognition') => ({ wordId, skill, box: 0, introducedAt: day(ago), dueAt: 0 }) as unknown as SkillState;
const answer = (wordId: string, ago: number, correct = true, firstTry = true) => ({ id: `${wordId}${ago}${correct}`, wordId, ts: day(ago), skill: 'recognition', correct, firstTry, mistakes: [] }) as unknown as Attempt;

describe('dragging a page or a sheet away', () => {
  it('waits until it is clear what the finger is doing', () => { expect(dragIntent('x', 6, 3)).toBe('wait'); expect(dragIntent('y', 2, 9)).toBe('wait'); });
  it('takes the layer along only in its own direction', () => {
    expect(dragIntent('x', 30, 8)).toBe('drag'); expect(dragIntent('x', -30, 2)).toBe('leave'); expect(dragIntent('x', 14, 40)).toBe('leave'); expect(dragIntent('x', 20, 18)).toBe('leave');
    expect(dragIntent('y', 3, 30)).toBe('drag'); expect(dragIntent('y', 3, -30)).toBe('leave'); expect(dragIntent('y', 30, 12)).toBe('leave');
  });
  it('closes past a third of the way or with a flick, and otherwise goes back', () => {
    expect(dragCloses(140, 390, 0.1)).toBe(true); expect(dragCloses(60, 390, 0.9)).toBe(true);
    expect(dragCloses(100, 390, 0.2)).toBe(false); expect(dragCloses(12, 390, 2)).toBe(false);
  });
});

describe("today's plan and the sun", () => {
  it('counts the words that were due this morning and are answered, not extra practice', () => {
    const states = [state('a', 9), state('b', 9), state('c', 1), state('d', 0)];
    const attempts = [answer('b', 8), answer('b', 6), answer('b', 2), answer('a', 0), answer('b', 0), answer('c', 0), answer('d', 0)];
    // a: due since it was taught, b: right again 2 days ago and waits longer than that, c: due today, d: taught today
    expect(wordSchedules(states, attempts.filter((x) => x.ts < startOfDay(NOW))).get('b')!.dueDay).toBeGreaterThan(startOfDay(NOW));
    expect(wordsReviewedToday(states, attempts, NOW)).toBe(2);
    expect(wordsReviewedToday(states, [], NOW)).toBe(0);
  });
  it('counts kana from earlier days once each', () => {
    const states = [state('kana:h:あ', 5), state('kana:h:い', 0)];
    expect(kanaReviewedToday(states, [answer('kana:h:あ', 0), answer('kana:h:あ', 0, false), answer('kana:h:い', 0), answer('a', 0)], NOW)).toBe(1);
  });
  it('a half finished row counts half, and nothing to do is a finished day', () => {
    expect(planProgress([1, 0.5, 0])).toBe(0.5); expect(planProgress([])).toBe(1); expect(planProgress([2, -1])).toBe(0.5);
  });
});

describe('what a round did', () => {
  const states = ['up', 'far', 'miss', 'extra'].map((id) => state(id, 20));
  const old = [answer('up', 19), answer('far', 19), answer('far', 17), answer('far', 10), answer('miss', 19), answer('miss', 5), answer('extra', 1)];
  const now = [answer('up', 0), answer('far', 0), answer('miss', 0, false), answer('extra', 0)];
  const moves = roundMoves(['miss', 'extra', 'up', 'far', 'gone'], wordSchedules(states, old), wordSchedules(states, [...old, ...now]), NOW);
  it('lists what moved, furthest first, and what comes back tomorrow last', () => {
    expect(moves.map((m) => m.wordId)).toEqual(['up', 'far', 'miss'].sort((a, b) => Number(a === 'miss') - Number(b === 'miss') || moves.find((m) => m.wordId === b)!.to - moves.find((m) => m.wordId === a)!.to));
    expect(moves.at(-1)).toMatchObject({ wordId: 'miss', back: true, to: 1 });
    for (const m of moves.filter((x) => !x.back)) expect(m.to).toBeGreaterThan(m.from);
  });
  it('leaves out words whose date did not change', () => expect(moves.some((m) => m.wordId === 'extra')).toBe(false));
  it('says it in days', () => expect([0, 1, 8].map(daysText)).toEqual(['new', '1 day', '8 days']));
});

describe('あかさたな', () => {
  it('puts every kana in its row, voiced, small and katakana ones too', () => {
    expect(['ありがとう', 'がっこう', 'ぱん', 'バス', 'ゃ', 'っ', 'をん', 'ヴ', 'アニメ', 'ン'].map(kanaRowOf)).toEqual(['あ', 'か', 'は', 'は', 'や', 'た', 'わ', 'あ', 'あ', 'わ']);
    for (const k of KANA) expect(kanaRowOf(k.char), k.char).not.toBe('他');
    expect(kanaRowOf('1')).toBe('他'); expect(kanaRowOf('')).toBe('他');
  });
  it('groups in the order of the table and leaves empty rows out', () => {
    const w = (reading: string) => ({ reading, text: reading });
    expect(byKanaRow([w('わたし'), w('かさ'), w('あめ'), w('ごはん')]).map(([r, l]) => [r, l.length])).toEqual([['あ', 1], ['か', 2], ['わ', 1]]);
  });
});

describe('the brush', () => {
  const line = (ms: number): InkPoint[] => Array.from({ length: 20 }, (_, i) => ({ p: [10 + i * 4, 50] as Pt, t: i * ms }));
  it('is thicker when the finger is slow and runs out at the end', () => {
    const mid = (l: { w: number }[]) => l[14]!.w, slow = inkWidths(line(60)), fast = inkWidths(line(8));
    expect(mid(slow)).toBeGreaterThan(mid(fast) * 1.4); expect(slow.at(-1)!.w).toBeLessThan(mid(slow) * 0.6);
  });
  it('makes one closed outline, also for a dot and for nothing', () => {
    const d = inkPath(line(20)); expect(d.startsWith('M')).toBe(true); expect(d.endsWith('Z')).toBe(true); expect(d).not.toMatch(/NaN|Infinity/);
    expect(inkPath([{ p: [20, 20], t: 0 }])).toMatch(/^M.*Z$/); expect(inkPath([{ p: [20, 20], t: 0 }, { p: [20, 20], t: 5 }])).not.toMatch(/NaN/); expect(inkPath([])).toBe('');
  });
  it('settles a stroke towards the model without copying it', () => {
    const model = line(1).map(({ p }) => [p[0], p[1] + 10] as Pt), s = settle(line(20), model);
    expect(dist(s[10]!.p, model[10]!)).toBeGreaterThan(1); expect(s[10]!.p[1]).toBeGreaterThan(53); expect(s[10]!.p[1]).toBeLessThan(60);
  });
  it('writing from memory gives more room than tracing, but not for the wrong direction', () => {
    const model = line(1).map(({ p }) => p), off = model.map(([x, y]) => [x + 3, y + 15] as Pt);
    expect(judgeStroke(off, model).ok).toBe(false); expect(judgeStroke(off, model, 1.6).ok).toBe(true);
    expect(judgeStroke([...model].reverse(), model, 1.6)).toEqual({ ok: false, why: 'direction' });
  });
});

describe('write from memory', () => {
  const levels = new Map(KANA.map((k, i) => [k.id, i < 12 ? 'learned' : 'new'] as const));
  it('asks only kana that were right at least once, one character each, never the two that sound like another', () => {
    expect(writable(new Map(levels)).length).toBe(12);
    const all = writable(new Map(KANA.map((k) => [k.id, 'mastered'] as const)));
    expect(all.every((k) => k.char.length === 1)).toBe(true); expect(all.some((k) => 'ぢづヂヅ'.includes(k.char))).toBe(false);
    const strokes = JSON.parse(fs.readFileSync('src/data/strokes.json', 'utf8')); expect(all.filter((k) => !strokes[k.char])).toEqual([]);
  });
  it('starts with the ones that go wrong', () => {
    const red = KANA[7]!, round = writeRound(new Map(levels), new Map([[red.id, { tone: 'red', right: 0, n: 3 }]]), 5);
    expect(round).toHaveLength(WRITE_ROUND); expect(round[0]!.id).toBe(red.id); expect(new Set(round.map((k) => k.id)).size).toBe(WRITE_ROUND);
  });
});

describe('the design system', () => {
  const css = fs.readFileSync('src/styles.css', 'utf8');
  it('has one set of timings: no loose durations and nothing that moves for ever', () => {
    const loose = css.split('\n').filter((l) => /(?:animation|transition):/.test(l) && !/stk-draw|tr-pulse|\.petal \{|\.scene \.|none/.test(l)).flatMap((l) => l.match(/(?:animation|transition): [^;}]+/g) ?? [])
      .flatMap((d) => d.replace(/cubic-bezier\([^)]*\)/g, '').split(/,(?![^(]*\))/)).filter((p) => !p.includes('var(--t-'));
    expect(loose).toEqual([]); expect(css).not.toMatch(/\binfinite\b/);
  });
  it('uses a name for one thing only', () => { const root = css.slice(css.indexOf(':root {'), css.indexOf('}')); const names = [...root.matchAll(/(--[\w-]+):/g)].map((m) => m[1]); expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]); });
  it('draws the flower inside its box', () => { const n = FLOWER.match(/-?\d+(\.\d+)?/g)!.map(Number); expect(Math.min(...n)).toBeGreaterThan(-4); expect(Math.max(...n)).toBeLessThan(104); });
});
