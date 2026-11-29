import { describe, expect, it } from 'vitest';
import { buildExercise, type Known } from '../src/app/exercise';
import { DEFAULTS } from '../src/app/settings';
import { blankWord } from '../src/data/repo';
import { mulberry32 } from '../src/domain/distractors';
import { gradeTyped } from '../src/domain/grade';
import { newState } from '../src/domain/scheduler';
import { EXERCISE_FOR, unlockedSkills } from '../src/domain/session';
import { isAudioSkill, SKILLS, type Skill, type SkillState, type Word } from '../src/domain/types';

const NOW = new Date(2026, 10, 11, 10).getTime();
const w = (id: string, text: string, reading: string, meaning: string): Word => ({ ...blankWord({ text, reading, meaning }, NOW), id });
const WORDS = [w('a', '学生', 'がくせい', 'student'), w('b', '先生', 'せんせい', 'teacher'), w('c', '本', 'ほん', 'book'), w('d', 'ニュース', 'ニュース', 'news'),
  w('e', '雑誌', 'ざっし', 'magazine'), w('f', '猫', 'ねこ', 'cat'), w('g', '犬', 'いぬ', 'dog'), w('h', '水', 'みず', 'water')];
const all: Known = { met: new Set(WORDS.map((x) => x.id)), readingKnown: new Set(), katakanaDone: false };
const st = (skill: Skill, box: number): SkillState => ({ ...newState('a', skill, NOW), box });

describe('hearing ladder', () => {
  it('lists the new skills and marks the three audio skills', () => {
    expect(SKILLS).toContain('sound'); expect(SKILLS).toContain('dictation');
    expect(SKILLS.filter(isAudioSkill).sort()).toEqual(['dictation', 'listening', 'sound']);
    expect(EXERCISE_FOR.sound).toBe('sound-mc'); expect(EXERCISE_FOR.dictation).toBe('dictation-type');
  });
  it('sound opens after listening reaches box 2, dictation after sound reaches box 2', () => {
    const base = new Map<Skill, SkillState>([['recognition', st('recognition', 2)]]);
    expect(unlockedSkills(WORDS[0]!, base)).not.toContain('sound');
    base.set('listening', st('listening', 1));
    expect(unlockedSkills(WORDS[0]!, base)).not.toContain('sound');
    base.set('listening', st('listening', 2));
    expect(unlockedSkills(WORDS[0]!, base)).toContain('sound');
    expect(unlockedSkills(WORDS[0]!, base)).not.toContain('dictation');
    base.set('sound', st('sound', 2));
    expect(unlockedSkills(WORDS[0]!, base)).toContain('dictation');
  });
  it('sound question: audio prompt, four different written options, the right one among them', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const ex = buildExercise(WORDS[0]!, 'sound', WORDS, DEFAULTS, mulberry32(seed), all);
      expect(ex.type).toBe('sound-mc'); expect(ex.promptKind).toBe('audio'); expect(ex.optionsJa).toBe(true);
      expect(ex.options).toHaveLength(4); expect(new Set(ex.options).size).toBe(4);
      expect(ex.options).toContain('学生'); expect(ex.answer).toBe('学生');
      expect(ex.help).toBe(''); // the reading must not give the answer away
    }
  });
  it('dictation: audio prompt, typed in Japanese, strict (no romaji), kana accepted for a kanji word', () => {
    const ex = buildExercise(WORDS[0]!, 'dictation', WORDS, DEFAULTS, mulberry32(1), all);
    expect(ex.type).toBe('dictation-type'); expect(ex.promptKind).toBe('audio'); expect(ex.typed).toBe('spelling');
    expect(gradeTyped(WORDS[0]!, 'dictation', '学生').correct).toBe(true);
    expect(gradeTyped(WORDS[0]!, 'dictation', 'がくせい').correct).toBe(true);
    expect(gradeTyped(WORDS[0]!, 'dictation', 'gakusei').correct).toBe(false);
    expect(gradeTyped(WORDS[0]!, 'dictation', 'がくぜい').correct).toBe(false);
  });
});
