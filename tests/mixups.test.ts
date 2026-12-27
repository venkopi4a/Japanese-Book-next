import { describe, expect, it } from 'vitest';
import { buildExercise, KNOW_NOTHING } from '../src/app/exercise';
import { DEFAULTS } from '../src/app/settings';
import kanjiTable from '../src/data/kanji.json';
import { mulberry32 } from '../src/domain/distractors';
import type { KanjiTable } from '../src/domain/kanji';
import { canAskKanji, kanjiSwaps, lookalikesOf, swapped, wrongKanji } from '../src/domain/kanjiLook';
import { kanjiItems, kanjiRound } from '../src/domain/kanjiPractice';
import { mixedWith, mixUps, pairRound, stubbornWords } from '../src/domain/mixups';
import { DAY } from '../src/domain/scheduler';
import { nextSkill, skillsOf, unlockedSkills } from '../src/domain/session';
import type { Attempt, Skill, SkillState, Word } from '../src/domain/types';

const NOW = new Date(2026, 5, 20, 10).getTime(), T = kanjiTable as unknown as KanjiTable;
const word = (id: string, text: string, reading: string, meaning: string) => ({ id, text, reading, meaning, kind: 'word', accepted: [], examples: [], source: 'user', topic: null, unit: null, note: null, createdAt: 1, updatedAt: 1, deletedAt: null, favourite: false, libraryId: null, photoId: null }) as unknown as Word;
const W = [word('wait', '待つ', 'まつ', 'to wait'), word('hold', '持つ', 'もつ', 'to hold'), word('eat', '食べる', 'たべる', 'to eat'), word('drink', '飲む', 'のむ', 'to drink'), word('school', '学校', 'がっこう', 'school'), word('kana', 'ねこ', 'ねこ', 'cat'), word('buy', '買う', 'かう', 'to buy')];
let n = 0;
const at = (wordId: string, daysAgo: number, correct: boolean, submitted = '', skill: Skill = 'recognition', firstTry = true) => ({ id: `a${++n}`, wordId, ts: NOW - daysAgo * DAY, skill, correct, submitted, firstTry }) as unknown as Attempt;

describe('words taken for each other', () => {
  const twice = [at('wait', 5, false, 'to hold'), at('hold', 3, false, '待つ', 'recall')];
  it('counts both directions, and once is not enough', () => {
    expect(mixUps(W, twice.slice(0, 1), NOW)).toEqual([]);
    const [p] = mixUps(W, twice, NOW);
    expect([p!.a.id, p!.b.id].sort()).toEqual(['hold', 'wait']); expect(p!.times).toBe(2);
  });
  it('typing the other word counts too; second tries, old ones and other people’s answers do not', () => {
    expect(mixUps(W, [at('wait', 5, false, 'もつ', 'spelling'), at('wait', 2, false, '持つ', 'kanji')], NOW)).toHaveLength(1);
    expect(mixUps(W, [at('wait', 5, false, 'to hold', 'recognition', false), at('wait', 3, false, 'to hold')], NOW)).toEqual([]);
    expect(mixUps(W, [at('wait', 90, false, 'to hold'), at('wait', 3, false, 'to hold')], NOW)).toEqual([]);
    expect(mixUps(W, [at('wait', 5, false, 'to fly'), at('wait', 3, false, 'to fly')], NOW)).toEqual([]);
  });
  it('is solved once both words were right twice since', () => {
    const right = (id: string, d: number) => at(id, d, true);
    expect(mixUps(W, [...twice, right('wait', 2), right('wait', 1), right('hold', 1)], NOW)).toHaveLength(1);
    expect(mixUps(W, [...twice, right('wait', 2), right('wait', 1), right('hold', 2), right('hold', 1)], NOW)).toEqual([]);
  });
  it('an answer that could belong to two words names neither, and a word with the same meaning is no mix-up', () => {
    const more = [...W, word('hold2', '抱える', 'かかえる', 'to hold')];
    expect(mixUps(more, [at('wait', 5, false, 'to hold'), at('wait', 3, false, 'to hold')], NOW)).toEqual([]);
    const same = [...W, word('eat2', '召し上がる', 'めしあがる', 'to eat')];
    expect(mixUps(same, [at('eat', 5, false, '召し上がる', 'recall'), at('eat', 3, false, '召し上がる', 'recall')], NOW)).toEqual([]);
  });
  it('from then on each is offered as a wrong option for the other', () => {
    const mixed = mixedWith(mixUps(W, twice, NOW)), met = new Set(W.map((w) => w.id));
    for (const skill of ['recognition', 'recall', 'listening', 'sound'] as Skill[]) for (let r = 0; r < 15; r++) {
      const ex = buildExercise(W[0]!, skill, W, DEFAULTS, mulberry32(r), { ...KNOW_NOTHING, met, mixed });
      expect(ex.options, skill).toContain(ex.optionsJa ? '持つ' : 'to hold'); expect(ex.options).toContain(ex.answer); expect(new Set(ex.options).size).toBe(4);
    }
  });
  it('the drill asks both words from every side', () => {
    const r = pairRound({ a: W[0]!, b: W[1]! }, 7);
    expect(r).toHaveLength(6); for (const w of [W[0], W[1]]) expect(new Set(r.filter((q) => q.word === w).map((q) => q.kind))).toEqual(new Set(['meaning', 'word', 'sound']));
    expect(pairRound({ a: W[0]!, b: W[1]! }, 7, false).some((q) => q.kind === 'sound')).toBe(false);
  });
});

describe('words that keep being missed', () => {
  it('three different days in a month, until it is right twice in a row', () => {
    expect(stubbornWords([at('eat', 9, false), at('eat', 9, false), at('eat', 5, false)], NOW).has('eat')).toBe(false);
    const three = [at('eat', 9, false), at('eat', 5, false), at('eat', 2, false)];
    expect(stubbornWords(three, NOW).has('eat')).toBe(true); expect(stubbornWords([...three, at('eat', 1, true)], NOW).has('eat')).toBe(true);
    expect(stubbornWords([...three, at('eat', 1, true), at('eat', 0, true)], NOW).has('eat')).toBe(false);
    expect(stubbornWords([at('eat', 9, false, '', 'forms'), at('eat', 5, false, '', 'kanji'), at('eat', 2, false)], NOW).size).toBe(0);
  });
});

describe('look-alike kanji', () => {
  it('knows the classic traps', () => {
    for (const [a, b] of ['待持', '買貸', '間問', '大犬', '人入', '土士', '未末', '右石', '牛午', '鳥島', '雪雲', '学字', '読続'].map((p) => [p[0]!, p[1]!])) { expect(lookalikesOf(a), a).toContain(b); }
  });
  it('swaps one kanji, never kana, and never makes another word that sounds the same', () => {
    expect(kanjiSwaps('待つ')[0]).toBe('持つ'); expect(kanjiSwaps('ねこ')).toEqual([]); expect(canAskKanji({ text: 'ねこ' })).toBe(false);
    for (const t of kanjiSwaps('学校')) { expect(t).toHaveLength(2); expect(Array.from(t).filter((c, i) => c !== '学校'[i])).toHaveLength(1); }
    const twin = word('x', kanjiSwaps('食べる')[0]!, 'たべる', 'x');
    for (let r = 0; r < 10; r++) { const w = wrongKanji(W[2]!, [...W, twin], mulberry32(r)); expect(w).toHaveLength(3); expect(w).not.toContain(twin.text); expect(w).not.toContain('食べる'); }
    expect(swapped('持つ', '待つ')).toEqual(['持', '待']); expect(swapped('待つ', '待つ')).toBeNull();
  });
  it('the question shows the sound and the meaning, never the kanji', () => {
    const ex = buildExercise(W[0]!, 'kanji', W, DEFAULTS, mulberry32(2));
    expect([ex.type, ex.prompt, ex.gloss, ex.answer, ex.help]).toEqual(['kanji-mc', 'まつ', 'to wait', '待つ', '']); expect(ex.options).toHaveLength(4); expect(ex.optionHelp).toEqual({});
  });
  it('opens after the reading was right, only for words with kanji, and comes after the forms', () => {
    const s = (o: Partial<Record<Skill, number>>) => new Map(Object.entries(o).map(([k, box]) => [k as Skill, { skill: k, box, lastAt: 1 } as unknown as SkillState]));
    expect(unlockedSkills(W[4]!, s({ recognition: 2, recall: 1 }))).not.toContain('kanji');
    expect(unlockedSkills(W[4]!, s({ recognition: 2, recall: 1, reading: 1 }))).toContain('kanji');
    expect(skillsOf(W[5]!)).not.toContain('kanji'); expect(skillsOf(W[4]!)).toContain('kanji');
    expect(nextSkill(W[4]!, s({ recognition: 2, recall: 2, reading: 2, spelling: 1, listening: 1 }))).toBe('kanji');
  });
});

describe('kanji in your words', () => {
  const met = new Set(W.map((w) => w.id));
  it('only kanji of words that were met', () => {
    expect(kanjiItems(W, new Set(['eat']), T).map((x) => x.char)).toEqual(['食']);
    expect(kanjiItems(W, met, T).map((x) => x.char)).toHaveLength(7);
  });
  it('every question has one right answer, and wrong options that mean something else', () => {
    const kinds = new Set<string>();
    for (let r = 0; r < 40; r++) for (const q of kanjiRound(W, met, T, mulberry32(r))) {
      kinds.add(q.kind); const keys = q.options.map((o) => o.key);
      expect(new Set(keys).size).toBe(keys.length); expect(keys.length).toBeGreaterThanOrEqual(3); expect(keys.filter((k) => k === q.answer)).toHaveLength(1);
      if (q.kind === 'word') expect(q.item.words.some((w) => w.reading === q.answer)).toBe(true);
    }
    expect(kinds).toEqual(new Set(['meaning', 'look', 'word'])); expect(kanjiRound([], met, T, mulberry32(1))).toEqual([]);
  });
});
