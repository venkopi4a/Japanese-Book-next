import { describe, expect, it } from 'vitest';
import { DAY, applyAnswer, isDue, newState, reasonFor } from '../src/domain/scheduler';
import { ROUND, minutesFor, nextSkill, planMistakes, planToday, roundOf, unlockedSkills } from '../src/domain/session';
import { wordSchedules, type WordDue } from '../src/domain/wordSchedule';
import { blankWord } from '../src/data/repo';
import type { Attempt, Skill, SkillState } from '../src/domain/types';

const NOW = new Date(2026, 10, 6, 10, 0, 0).getTime();
const word = (text: string, reading: string, at = 0) => blankWord({ text, reading, meaning: 'x' }, at);
const st = (wordId: string, skill: Skill, over: Partial<SkillState> = {}): SkillState => ({ ...newState(wordId, skill, NOW - 5 * DAY), ...over });
const att = (over: Partial<Attempt>): Attempt => ({
  id: Math.random().toString(), wordId: 'w', sessionId: 's', ts: NOW, exercise: 'meaning-mc', skill: 'recognition', shown: '', expected: '', submitted: '',
  correct: true, firstTry: true, boxBefore: 0, responseMs: null, mistakes: [], options: null, appVersion: 't', deviceId: 'd', ...over,
});

describe('scheduler', () => {
  it('moves up on a correct first try and schedules by interval', () => {
    const s = applyAnswer(newState('w', 'recognition', NOW), true, true, NOW);
    expect(s.box).toBe(1); expect(s.correct).toBe(1); expect(s.dueAt).toBe(NOW + DAY);
  });
  it('sends a wrong answer to box 0, due now, and counts the lapse', () => {
    const s = applyAnswer({ ...newState('w', 'recognition', NOW), box: 4, correct: 3 }, false, true, NOW);
    expect(s).toMatchObject({ box: 0, dueAt: NOW, lapses: 1, lastCorrect: false });
  });
  it('a correct retry moves the box but does not count as knowing it', () => {
    const missed = applyAnswer(newState('w', 'recognition', NOW), false, true, NOW);
    const retry = applyAnswer(missed, true, false, NOW);
    expect(retry.box).toBe(1); expect(retry.correct).toBe(0);
  });
  it('caps at the top box', () => {
    expect(applyAnswer({ ...newState('w', 'recognition', NOW), box: 6 }, true, true, NOW).box).toBe(6);
  });
  it('treats anything due by the end of today as due', () => {
    expect(isDue(st('w', 'recognition', { dueAt: new Date(2026, 10, 6, 20).getTime() }), NOW)).toBe(true);
    expect(isDue(st('w', 'recognition', { dueAt: new Date(2026, 10, 7, 1).getTime() }), NOW)).toBe(false);
  });
  it('gives a plain reason', () => {
    expect(reasonFor(st('w', 'recognition', { lastCorrect: false }), NOW)).toMatch(/missed/);
    expect(reasonFor(st('w', 'recognition', { dueAt: NOW - 3 * DAY }), NOW)).toBe('Overdue by 3 days');
  });
});

describe('skills unlock gradually', () => {
  const kanji = word('学生', 'がくせい'), kana = word('ちず', 'ちず');
  it('offers only recognition to a new word', () => {
    expect(unlockedSkills(kanji, new Map())).toEqual(['recognition']);
  });
  it('unlocks recall, listening and reading once recognition is at box 2', () => {
    const m = new Map<Skill, SkillState>([['recognition', st(kanji.id, 'recognition', { box: 2 })]]);
    expect(unlockedSkills(kanji, m)).toEqual(['recognition', 'recall', 'listening', 'reading']);
  });
  it('skips reading for kana-only words and unlocks spelling after recall', () => {
    const m = new Map<Skill, SkillState>([['recognition', st(kana.id, 'recognition', { box: 2 })], ['recall', st(kana.id, 'recall', { box: 1 })]]);
    expect(unlockedSkills(kana, m)).toEqual(['recognition', 'recall', 'listening', 'spelling']);
  });
});

describe('which skill a word is asked', () => {
  const kanji = word('学生', 'がくせい'), kana = word('ちず', 'ちず');
  const states = (o: Partial<Record<Skill, number>>, id = kanji.id) => new Map(Object.entries(o).map(([s, box]) => [s as Skill, st(id, s as Skill, { box, lastAt: NOW - box * DAY })]));
  it('goes up the ladder, one new skill at a time, reading before typing for kanji', () => {
    expect(nextSkill(kanji, states({ recognition: 1 }))).toBe('recognition');
    expect(nextSkill(kanji, states({ recognition: 2 }))).toBe('recall');
    expect(nextSkill(kanji, states({ recognition: 2, recall: 1 }))).toBe('reading');
    expect(nextSkill(kanji, states({ recognition: 2, recall: 1, reading: 1 }))).toBe('spelling');
    expect(nextSkill(kana, states({ recognition: 2, recall: 1 }))).toBe('listening');
    expect(nextSkill(kana, states({ recognition: 2, recall: 1, listening: 1 }))).toBe('spelling');
  });
  it('repeats what was missed last time before anything new', () => {
    expect(nextSkill(kanji, states({ recognition: 2, recall: 0 }), 'recall')).toBe('recall');
    expect(nextSkill(kanji, states({ recognition: 2 }), 'spelling')).toBe('recall'); // no longer open: back to the ladder
  });
  it('does not go back to easy questions a harder one already proves', () => {
    const all = states({ recognition: 2, recall: 1, reading: 3, listening: 1, spelling: 1, sound: 1, dictation: 1, gap: 2 }, kana.id);
    expect(['spelling', 'dictation']).toContain(nextSkill(kana, all));
  });
  it('never picks a listening question on a device without sound', () => {
    expect(nextSkill(kana, states({ recognition: 2, recall: 1 }), null, false, false)).toBe('spelling');
    expect(nextSkill(kana, states({ recognition: 2, listening: 0 }), 'listening', false, false)).toBe('recall');
  });
});

describe('planToday', () => {
  const words = Array.from({ length: 30 }, (_, i) => word(`語${i}`, `ご${i}`, i));
  const none = new Map<string, WordDue>();
  const due = (n: number, late: (i: number) => number) => {
    const list = words.slice(0, n);
    return { states: list.map((w) => st(w.id, 'recognition', { box: 1 })), schedule: new Map(list.map((w, i): [string, WordDue] => [w.id, { step: 1, dueDay: new Date(2026, 10, 6 - late(i)).getTime(), missed: null }])) };
  };
  it('introduces at most the daily limit of new words, less those already introduced', () => {
    expect(planToday(words, [], none, { now: NOW }).news).toHaveLength(10);
    expect(planToday(words, [], none, { now: NOW, newLimit: 4 }).news).toHaveLength(4);
    expect(planToday(words, [], none, { now: NOW, introducedToday: 8 }).news).toHaveLength(2);
    expect(planToday(words, [], none, { now: NOW, introducedToday: 12 }).news).toHaveLength(0);
  });
  it('teaches the learner’s own words before the starter library', () => {
    const lib = words.slice(0, 5).map((w) => ({ ...w, source: 'library' as const }));
    expect(planToday([...lib, words[20]!, words[9]!], [], none, { now: NOW, newLimit: 3 }).news.map((n) => n.wordId)).toEqual([words[9]!.id, words[20]!.id, lib[0]!.id]);
  });
  it('asks every due word once, however many skills it has', () => {
    const { schedule } = due(1, () => 0), w = words[0]!;
    const states = (['recognition', 'recall', 'reading', 'listening', 'spelling', 'sound'] as Skill[]).map((s) => st(w.id, s, { box: 2, dueAt: NOW - 3 * DAY }));
    expect(planToday(words, states, schedule, { now: NOW }).reviews).toHaveLength(1);
  });
  it('puts the longest overdue words in the first round, mixed inside the round, and counts all of them', () => {
    const { states, schedule } = due(30, (i) => i);
    const p = planToday(words, states, schedule, { now: NOW });
    expect(p.reviews).toHaveLength(30); expect(p.overdue).toBe(29);
    const first = p.reviews.slice(0, ROUND).map((r) => words.findIndex((w) => w.id === r.wordId));
    expect(Math.min(...first)).toBe(10);               // the 20 longest overdue are words 10 to 29
    expect(first).not.toEqual([...first].sort((a, b) => b - a));
    expect(planToday(words, states, schedule, { now: NOW + 3_600_000 }).reviews).toEqual(p.reviews); // the same order all day
  });
  it('does not offer a future review, and skips deleted words', () => {
    const { states, schedule } = due(1, () => -3);
    expect(planToday(words.slice(0, 1), states, schedule, { now: NOW }).reviews).toEqual([]);
    expect(planToday([{ ...words[0]!, deletedAt: 1 }], [], none, { now: NOW }).news).toEqual([]);
  });
  it('splits a long list into rounds of 20, without a tiny leftover round', () => {
    const list = (n: number) => Array.from({ length: n }, (_, i) => i);
    expect(roundOf(list(25)).map((x) => x.length)).toEqual([25, 0]);
    expect(roundOf(list(26)).map((x) => x.length)).toEqual([20, 6]);
    expect(minutesFor([])).toBe(1);
    expect(minutesFor([...Array(15).fill({ skill: 'recall' }), ...Array(6).fill({ skill: 'spelling' })])).toBe(4);
  });
});

describe('one schedule per word, worked out from the answers', () => {
  const day = (n: number, h = 19) => new Date(2026, 10, 6 + n, h).getTime();
  /** Taught on day 0 with a right quick check; then the given answers. Returns [step, days from day 0 until it is due]. */
  const run = (answers: [number, boolean, Skill?, number?][], check = true): [number, number, Skill | null] => {
    const list = [...(check ? [[0, true] as [number, boolean]] : []), ...answers].map(([d, correct, skill, h]) => att({ wordId: 'a', ts: day(d, h), correct, skill: skill ?? 'recognition' }));
    const s = wordSchedules([st('a', 'recognition', { introducedAt: day(0) })], list).get('a')!;
    return [s.step, Math.round((s.dueDay - day(0, 0)) / DAY), s.missed];
  };
  it('taught but never answered: due the next day', () => {
    const s = wordSchedules([st('a', 'recognition', { introducedAt: day(0) })], []).get('a')!;
    expect(s).toEqual({ step: 0, dueDay: day(1, 0), missed: null });
  });
  it('right answers, whatever the skill, stretch the gap: 1, 2, 4, 8, 16, 32 days, then stay at 32', () => {
    expect(run([])).toEqual([1, 1, null]);
    expect(run([[1, true]])).toEqual([2, 3, null]);
    expect(run([[1, true], [3, true, 'recall']])).toEqual([3, 7, null]);
    expect(run([[1, true], [3, true, 'recall'], [7, true, 'listening'], [15, true, 'spelling'], [31, true, 'sound'], [63, true, 'spelling']])).toEqual([6, 95, null]);
  });
  it('several right answers on one day count once, and extra practice before the date changes nothing', () => {
    expect(run([[1, true], [1, true, 'recall'], [1, true, 'spelling']])).toEqual([2, 3, null]);
    expect(run([[1, true], [2, true, 'recall']])).toEqual([2, 3, null]);
  });
  it('a miss brings the word back tomorrow at half strength and remembers what was missed; a second try does not repair it', () => {
    const miss: [number, boolean, Skill][] = [[1, true, 'recognition'], [3, true, 'recall'], [7, true, 'listening'], [15, false, 'spelling']];
    expect(run(miss)).toEqual([2, 16, 'spelling']);
    expect(run([...miss, [16, true, 'spelling']])).toEqual([3, 20, null]);
    const list = [att({ wordId: 'a', ts: day(1), correct: false, skill: 'recall' }), att({ wordId: 'a', ts: day(1) + 1, correct: true, firstTry: false, skill: 'recall' })];
    expect(wordSchedules([st('a', 'recognition', { introducedAt: day(0) })], list).get('a')!.missed).toBe('recall');
  });
  it('a miss counts even when the word was not due, and several misses on one day count once', () => {
    expect(run([[1, true], [3, true], [7, true], [9, false, 'spelling'], [9, false, 'recall']])).toEqual([2, 10, 'recall']);
  });
  it('remembered after a long break: the next gap is not shorter than the break just survived', () => {
    expect(run([[20, true]])).toEqual([5, 36, null]); // due on day 1, answered on day 20
  });
  it('kana answers and words without a lesson are left out, and answers may arrive in any order', () => {
    expect(wordSchedules([st('kana:h:あ', 'recognition')], [att({ wordId: 'kana:h:あ' }), att({ wordId: 'zz' })]).size).toBe(0);
    const list = [att({ wordId: 'a', ts: day(3) }), att({ wordId: 'a', ts: day(0) }), att({ wordId: 'a', ts: day(1) })];
    expect(wordSchedules([st('a', 'recognition', { introducedAt: day(0) })], list).get('a')).toEqual(wordSchedules([st('a', 'recognition', { introducedAt: day(0) })], [...list].reverse()).get('a'));
  });
  it('counts calendar days across a clock change', () => {
    const at = (m: number, d: number) => new Date(2027, m, d, 20).getTime();
    const s = wordSchedules([st('a', 'recognition', { introducedAt: at(2, 26) })], [att({ wordId: 'a', ts: at(2, 26) }), att({ wordId: 'a', ts: at(2, 27) })]).get('a')!;
    expect(s.dueDay).toBe(new Date(2027, 2, 29).getTime()); // two days later, although one of them has 23 hours in Europe
  });
});

describe('weak and mistakes plans', () => {
  it('lists skills whose latest answer in the window was not a clean first try', () => {
    const a = [att({ wordId: 'a', ts: NOW - 100, correct: false }), att({ wordId: 'a', ts: NOW - 50, correct: true, firstTry: true }), att({ wordId: 'b', ts: NOW, correct: false })];
    expect(planMistakes(a, NOW - 1000).map((i) => i.wordId)).toEqual(['b']);
  });
});
