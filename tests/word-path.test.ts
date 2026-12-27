import { describe, expect, it } from 'vitest';
import { blankWord } from '../src/data/repo';
import { DAY, newState } from '../src/domain/scheduler';
import type { Attempt, Word } from '../src/domain/types';
import { inSelection, topicCounts } from '../src/app/topics';
import { MY_WORDS, learnNowLabel, lessonSizes, newWordsLesson, wordLessonInfo, wordLessonSteps, wordSummary, wordUnits } from '../src/domain/wordPath';

const NOW = new Date(2026, 10, 25, 10).getTime();
let n = 0;
const w = (topic: string | null, text = `w${n}`): Word => ({ ...blankWord({ text, reading: 'よみ', meaning: `m${n}`, topic }, NOW + n), id: `id${n++}` });
const att = (wordId: string, correct: boolean, ts: number, firstTry = true): Attempt => ({ id: wordId + ts + Math.random(), wordId, sessionId: 's', ts, exercise: 'meaning-mc', skill: 'recognition', shown: '', expected: '', submitted: '', correct, firstTry, boxBefore: 0, responseMs: 1, mistakes: [], options: null, appVersion: 't', deviceId: 'd' });

describe('word course', () => {
  it('splits a topic into the fewest lessons of at most 5, evenly', () => {
    expect(lessonSizes(11)).toEqual([4, 4, 3]);
    expect(lessonSizes(5)).toEqual([5]);
    expect(lessonSizes(6)).toEqual([3, 3]);
    expect(lessonSizes(13)).toEqual([5, 4, 4]);
    expect(lessonSizes(0)).toEqual([]);
  });
  it('the learner’s own words come first: My words, then their own topics, then the starter units in beginner order', () => {
    const lib = (t: string) => ({ ...w(t), source: 'library' as const });
    const words = [lib('Grammar'), lib('Greetings'), lib('Zoo'), lib('People'), w('Train trip'), w(null), w('Bakery'), w('People')];
    expect(wordUnits(words).map((u) => u.name)).toEqual([MY_WORDS, 'Bakery', 'Train trip', 'Greetings', 'People', 'Grammar', 'Zoo']);
    const mine = wordUnits(words)[0]!.lessons[0]!.words;
    expect(mine.map((x) => x.topic)).toEqual([null, 'People']); // an own word in a starter topic is not buried in that unit
    expect(wordLessonInfo(wordUnits(words), new Map()).find((x) => x.status === 'current')!.lesson.unit).toBe(MY_WORDS);
  });
  it('"Learn these now" makes one lesson of the words just added, five at most', () => {
    const ws = Array.from({ length: 7 }, () => w(null));
    expect(newWordsLesson(ws).words).toEqual(ws.slice(0, 5));
    expect([1, 3, 5, 6].map(learnNowLabel)).toEqual(['Learn it now', 'Learn these 3 now', 'Learn these 5 now', 'Learn the first 5 now']);
  });
  it('topic filters: My words means every own word, whatever its topic', () => {
    const own = w('Food'), starter = { ...w('Food'), source: 'library' as const }, loose = w(null);
    expect(topicCounts([starter, own, loose])).toEqual([[MY_WORDS, 2], ['Food', 2]]);
    expect(topicCounts([starter])).toEqual([['Food', 1]]);
    expect([starter, own, loose].map((x) => inSelection(x, [MY_WORDS], []))).toEqual([false, true, true]);
  });
  it('lessons keep the order words were added and skip deleted words', () => {
    const ws = Array.from({ length: 6 }, () => w('Food'));
    ws[2] = { ...ws[2]!, deletedAt: NOW };
    const u = wordUnits(ws)[0]!;
    expect(u.lessons.map((l) => l.words.length)).toEqual([5]);
    expect(u.lessons[0]!.words.map((x) => x.id)).not.toContain(ws[2]!.id);
    expect(u.lessons[0]).toMatchObject({ unit: 'Food', n: 1, of: 1 });
  });
  it('word levels follow the kana rule: learned stays after a miss, mastered = 3 right first tries on 2+ days', () => {
    const [a, b, c, d] = [w('Food'), w('Food'), w('Food'), w('Food')];
    const s = wordSummary([a!, b!, c!, d!], [{ ...newState(b!.id, 'recognition', NOW), lastAt: NOW }], [
      att(b!.id, false, NOW),
      att(c!.id, true, NOW - DAY), att(c!.id, false, NOW),
      att(d!.id, true, NOW - 2 * DAY), att(d!.id, true, NOW - DAY), att(d!.id, true, NOW),
    ]);
    expect([a, b, c, d].map((x) => s.levels.get(x!.id))).toEqual(['new', 'learning', 'learned', 'mastered']);
    expect([s.learned, s.mastered, s.total]).toEqual([2, 1, 4]);
  });
  it('lesson info: nothing locked; the first unfinished lesson is current, finished ones show strength', () => {
    const ws = Array.from({ length: 8 }, () => w('Food')); // lessons of 4 + 4
    const levels = new Map(ws.slice(0, 4).map((x) => [x.id, 'mastered' as const]));
    const info = wordLessonInfo(wordUnits(ws), levels);
    expect(info.map((x) => x.status)).toEqual(['done', 'current']);
    expect(info[0]!.strength).toBe(3);
    const later = wordLessonInfo(wordUnits([...ws, ...Array.from({ length: 5 }, () => w('Grammar'))]), levels);
    expect(later.map((x) => x.status)).toEqual(['done', 'current', 'open']);
  });
  it('a lesson teaches then checks each new word, ends with matching, and resumes without repeating', () => {
    const ws = Array.from({ length: 4 }, () => w('Food'));
    const lesson = wordUnits(ws)[0]!.lessons[0]!;
    expect(wordLessonSteps(lesson, new Map()).map((s) => s.kind)).toEqual(['learn', 'quiz', 'learn', 'quiz', 'learn', 'quiz', 'learn', 'quiz', 'match']);
    const resumed = wordLessonSteps(lesson, new Map([[ws[0]!.id, 'learned' as const], [ws[1]!.id, 'learning' as const]]));
    expect(resumed.filter((s) => s.kind === 'learn').map((s) => (s as { word: Word }).word.id)).toEqual([ws[2]!.id, ws[3]!.id]);
    const done = wordLessonSteps(lesson, new Map(ws.map((x) => [x.id, 'learned' as const])));
    expect(done.map((s) => s.kind)).toEqual(['quiz', 'quiz', 'quiz', 'quiz', 'match']); // practice round
    expect(wordLessonSteps(wordUnits([w('Colors'), w('Colors')])[0]!.lessons[0]!, new Map()).some((s) => s.kind === 'match')).toBe(false);
  });
});

import 'fake-indexeddb/auto';
import { romajiOf } from '../src/app/exercise';
import { dbName, openUserDb } from '../src/data/db';
import { LIBRARY_MEANING_FIXES, Repo } from '../src/data/repo';
import { LIBRARY } from '../src/data/library';

describe('content fixes', () => {
  it('romaji follows pronunciation: particle は is wa, を is o', () => {
    expect(romajiOf('おなまえは')).toBe('onamaewa');
    expect(romajiOf('これは')).toBe('korewa');
    expect(romajiOf('こんにちは')).toBe('konnichiwa');
    expect(romajiOf('は', LIBRARY.find((l) => l.text === 'は')!.meaning)).toBe('wa');
    expect(romajiOf('は')).toBe('ha'); // a lone は that is not the particle (e.g. tooth)
    expect(romajiOf('ほんをよむ')).toBe("hon'oyomu"); // the apostrophe keeps ん and お apart (Hepburn)
    expect(romajiOf('はし')).toBe('hashi');
  });
  it('the starter word お名前は is spelled おなまえは, and an old saved copy is repaired unless it was edited', async () => {
    expect(LIBRARY.find((l) => l.id === 't6mo0by')?.text).toBe('おなまえは');
    const repo = new Repo(await openUserDb(dbName('fix-test', 'u')));
    await repo.seedLibrary(LIBRARY);
    const w = (await repo.listWords()).find((x) => x.libraryId === 't6mo0by')!;
    await repo.updateWord(w.id, { text: 'おはまえは' }); // as saved by the old version
    await repo.seedLibrary(LIBRARY);
    expect((await repo.listWords()).find((x) => x.libraryId === 't6mo0by')?.text).toBe('おなまえは');
    await repo.updateWord(w.id, { text: 'お名前は' }); // learner's own edit stays
    await repo.seedLibrary(LIBRARY);
    expect((await repo.listWords()).find((x) => x.libraryId === 't6mo0by')?.text).toBe('お名前は');
  });
  it('wrong starter meanings are repaired in saved copies, but a meaning the learner wrote stays', async () => {
    const repo = new Repo(await openUserDb(dbName('fix-meaning', 'u')));
    await repo.seedLibrary(LIBRARY);
    const get = async (id: string) => (await repo.listWords()).find((x) => x.libraryId === id)!;
    for (const [id, [wrong, right]] of Object.entries(LIBRARY_MEANING_FIXES)) {
      expect(LIBRARY.find((l) => l.id === id)?.meaning, id).toBe(right);
      await repo.updateWord((await get(id)).id, { meaning: wrong }); // as saved by the old version
    }
    await repo.updateWord((await get('3rdqelo')).id, { meaning: 'beautiful' });
    await repo.seedLibrary(LIBRARY);
    expect((await get('bqkwcvn')).meaning).toBe('me too');
    expect((await get('n0yot3d')).meaning).toBe('Canadian');
    expect((await get('3rdqelo')).meaning).toBe('beautiful');
  });
});
