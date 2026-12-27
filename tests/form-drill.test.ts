import { describe, expect, it } from 'vitest';
import dictionary from '../src/data/dictionary.json';
import { KNOW_NOTHING, buildExercise } from '../src/app/exercise';
import { DEFAULTS as DEFAULT_SETTINGS } from '../src/app/settings';
import { verbForms, type Form } from '../src/domain/conjugate';
import { mulberry32 } from '../src/domain/distractors';
import { drillWords, formAnswers, formCue, formExample, formNote, formRule, formSeen, formStats, inflect, nextForm, NO_FORMS } from '../src/domain/formDrill';
import { classOf, type DictEntry } from '../src/domain/lookup';
import { nextSkill, planMistakes, skillsOf, unlockedSkills } from '../src/domain/session';
import { DAY } from '../src/domain/scheduler';
import { wordForms } from '../src/domain/wordForm';
import { wordSchedules } from '../src/domain/wordSchedule';
import { wordSummary } from '../src/domain/wordPath';
import type { Attempt, Skill, SkillState, Word, WordKind } from '../src/domain/types';

const mk = (text: string, reading: string, meaning: string, kind: WordKind = 'verb', topic: string | null = null): Word => ({ id: text, kind, text, reading, meaning, topic, unit: null, note: null, examples: [], accepted: [], source: 'user', libraryId: null, photoId: null, favourite: false, createdAt: 0, updatedAt: 0, deletedAt: null });
const f = (w: Word, form: Form) => inflect(w)?.forms[form]?.text;
const nomu = mk('飲む', 'のむ', 'to drink'), taberu = mk('食べる', 'たべる', 'to eat'), takai = mk('高い', 'たかい', 'expensive', 'adjective'), shizuka = mk('静か', 'しずか', 'quiet', 'adjective');
let n = 0;
const att = (wordId: string, expected: string, correct: boolean, day: number, skill: Skill = 'forms'): Attempt => ({ id: `a${++n}`, wordId, sessionId: 's', ts: new Date(2026, 5, 1, 10).getTime() + day * DAY, exercise: 'form-type', skill, shown: wordId, expected, submitted: '', correct, firstTry: true, boxBefore: 0, responseMs: 1, mistakes: [], options: null, appVersion: '', deviceId: '' });
const st = (wordId: string, skill: Skill, box: number): SkillState => ({ wordId, skill, box, dueAt: 0, correct: box, lapses: 0, introducedAt: new Date(2026, 5, 1, 9).getTime(), lastAt: 1, lastCorrect: true });

describe('how a word changes', () => {
  it('verbs, adjectives, and the ones that look alike', () => {
    expect([f(nomu, 'masen'), f(nomu, 'te'), f(nomu, 'nakatta')]).toEqual(['飲みません', '飲んで', '飲まなかった']);
    expect(f(mk('帰る', 'かえる', 'to go home'), 'masu')).toBe('帰ります');
    expect(f(mk('変える', 'かえる', 'to change'), 'masu')).toBe('変えます');
    expect([f(takai, 'masen'), f(takai, 'mashita'), f(takai, 'masendeshita')]).toEqual(['高くないです', '高かったです', '高くなかったです']);
    expect([f(shizuka, 'masen'), f(shizuka, 'mashita')]).toEqual(['静かじゃないです', '静かでした']);
    expect(f(mk('きれい', 'きれい', 'pretty', 'adjective'), 'masen')).toBe('きれいじゃないです');
    expect(f(mk('かっこいい', 'かっこいい', 'cool', 'adjective'), 'mashita')).toBe('かっこよかったです');
  });
  it('words saved in the polite form find their dictionary form', () => {
    for (const [t, r, base, te] of [['飲みます', 'のみます', '飲む', '飲んで'], ['見ます', 'みます', '見る', '見て'], ['起きます', 'おきます', '起きる', '起きて'], ['行きます', 'いきます', '行く', '行って'], ['来ます', 'きます', '来る', '来て'], ['勉強します', 'べんきょうします', '勉強する', '勉強して'], ['話します', 'はなします', '話す', '話して'], ['降ります', 'ふります', '降る', '降って'], ['降ります', 'おります', '降りる', '降りて'], ['愛します', 'あいします', '愛する', '愛して']] as const) {
      const x = inflect(mk(t, r, 'to do'))!;
      expect([t, x.base, x.forms.te!.text]).toEqual([t, base, te]);
      expect(x.ask).not.toContain('masu');
    }
  });
  it('a word that could be two verbs is only asked what is the same for both, or not at all', () => {
    expect(inflect(mk('きます', 'きます', 'come'))!.ask).toEqual(['masen', 'mashita', 'masendeshita']);
    expect(inflect(mk('きる', 'きる', 'something'))).toBeNull();
    expect(f(mk('きる', 'きる', 'to cut'), 'te')).toBe('きって');
    expect(f(mk('きる', 'きる', 'to wear'), 'te')).toBe('きて');
  });
  it('nouns, greetings and phrases are left alone', () => {
    for (const w of [mk('猫', 'ねこ', 'cat', 'noun'), mk('ありがとうございます', 'ありがとうございます', 'thank you', 'expression'), mk('いただきます', 'いただきます', 'let’s eat', 'word'), mk('おはよう', 'おはよう', 'good morning', 'expression', 'Greetings')]) expect(inflect(w), w.text).toBeNull();
  });
  it('agrees with the dictionary on every one of its verbs, in both spellings of the word', () => {
    const truth = new Map<string, Set<string>>(), all = (dictionary as unknown as DictEntry[]).filter((e) => e[2] === 'verb' && classOf(e));
    for (const e of all) { const t = verbForms(e[0], classOf(e)!); if (t) (truth.get(`${e[0]}|${e[1]}`) ?? truth.set(`${e[0]}|${e[1]}`, new Set()).get(`${e[0]}|${e[1]}`)!).add(t.te + t.nai); }
    const wrong: string[] = []; let asked = 0;
    for (const e of all) {
      const x = inflect(mk(e[0], e[1], e[4][0]![0]!)), t = truth.get(`${e[0]}|${e[1]}`);
      if (!x || !t) continue;
      asked++; if (!t.has(x.forms.te!.text + x.forms.nai!.text)) wrong.push(e[0]);
    }
    expect(wrong).toEqual([]); expect(asked).toBeGreaterThan(1900);
  });
});

describe('the question', () => {
  it('says in English what to say, also for irregular pasts and for "to be"', () => {
    const cue = (w: Word, form: Form) => formCue(w, inflect(w)!, form);
    expect([cue(taberu, 'masen'), cue(taberu, 'mashita'), cue(taberu, 'mashou'), cue(taberu, 'tai')]).toEqual(['don’t eat', 'ate', 'let’s eat', 'want to eat']);
    expect(cue(mk('起きる', 'おきる', 'to get up, to wake up'), 'mashita')).toBe('got up');
    expect(cue(mk('できる', 'できる', 'to be able to do'), 'masen')).toBe('isn’t able to do');
    expect(cue(takai, 'masendeshita')).toBe('was not expensive');
    expect(cue(mk('好き', 'すき', 'like', 'adjective'), 'masen')).toBe('don’t like');
  });
  it('nobody is asked to say "let’s rain"', () => { expect(inflect(mk('降る', 'ふる', 'to fall (rain)'))!.ask).not.toContain('mashou'); });
  it('accepts kana and the other correct ways, never romaji', () => {
    const a = formAnswers(inflect(shizuka)!, 'masen');
    for (const t of ['静かじゃないです', 'しずかじゃないです', '静かではありません', 'しずかじゃありません']) expect(a).toContain(t);
    expect(formAnswers(inflect(takai)!, 'masen')).toContain('高くありません');
    expect(formAnswers(inflect(nomu)!, 'masen')).toEqual(['飲みません', 'のみません', '飲まないです', 'のまないです']);
  });
  it('right but casual gets a hint; another form is named', () => {
    const x = inflect(nomu)!;
    expect(formNote(x, 'masen', '飲まない')).toMatch(/casual/); expect(formNote(x, 'nai', 'のみません')).toMatch(/polite/);
    expect(formNote(inflect(takai)!, 'masen', '高くない')).toMatch(/polite/); expect(formNote(inflect(shizuka)!, 'mashita', '静かだった')).toMatch(/polite/);
    expect(formNote(x, 'masen', '飲みました')).toBeNull(); expect(formSeen(x, '飲みました')).toBe('飲みました is the polite past.');
  });
  it('explains the change, and shows it on another word first', () => {
    const rule = (w: Word, form: Form) => formRule(w, inflect(w)!, form);
    expect(rule(nomu, 'masen')).toBe('む becomes み, then ません.');
    expect(rule(nomu, 'te')).toBe('む becomes んで.');
    expect(rule(nomu, 'nai')).toBe('む becomes ま, then ない.');
    expect(rule(taberu, 'mashita')).toBe('Drop る, add ました.');
    expect(rule(mk('勉強する', 'べんきょうする', 'to study'), 'masen')).toBe('する becomes しません.');
    expect(rule(mk('飲みます', 'のみます', 'drink'), 'mashita')).toBe('ます becomes ました.');
    expect(rule(mk('飲みます', 'のみます', 'drink'), 'te')).toBe('飲みます comes from 飲む. む becomes んで.');
    expect(rule(mk('行く', 'いく', 'to go'), 'te')).toContain('く becomes って');
    expect(rule(mk('ある', 'ある', 'to exist'), 'nai')).toContain('ない');
    expect(rule(takai, 'mashita')).toBe('い becomes かったです.');
    expect(formExample(nomu, inflect(nomu)!, 'masen')).toEqual({ from: '読む', to: '読みません' });
    expect(formExample(taberu, inflect(taberu)!, 'te')).toEqual({ from: '見る', to: '見て' });
    const polite = mk('飲みます', 'のみます', 'drink');
    expect(formExample(polite, inflect(polite)!, 'masen')).toEqual({ from: '読みます', to: '読みません' });
  });
  it('never shows the answer in the example', () => {
    for (const e of (dictionary as unknown as DictEntry[]).filter((e) => classOf(e) && e[5]?.includes('c'))) {
      const w = mk(e[0], e[1], e[4][0]![0]!, e[2] === 'verb' ? 'verb' : 'adjective'), x = inflect(w);
      for (const form of x?.ask ?? []) { const ex = formExample(w, x!, form); if (ex) expect(formAnswers(x!, form), `${w.text} ${form}`).not.toContain(ex.to); }
    }
  });
  it('is built for a due word', () => {
    const ex = buildExercise(nomu, 'forms', [nomu], DEFAULT_SETTINGS, mulberry32(1), KNOW_NOTHING);
    expect([ex.type, ex.prompt, ex.answer, ex.form!.cue, ex.form!.name]).toEqual(['form-type', '飲む', '飲みます', 'drink', 'Polite']);
  });
});

describe('which form comes next', () => {
  it('goes from easy to hard, repeats a miss, and moves on when a pattern is known from other words', () => {
    const x = inflect(nomu)!, yomu = mk('読む', 'よむ', 'to read'), words = [nomu, yomu];
    expect(nextForm(nomu.id, x, NO_FORMS)).toBe('masu');
    expect(nextForm(nomu.id, x, formStats(words, [att('飲む', '飲みます', true, 1)]))).toBe('masen');
    expect(nextForm(nomu.id, x, formStats(words, [att('飲む', '飲みます', true, 1), att('飲む', '飲みません', false, 2)]))).toBe('masen');
    // む → みます was right on two words: 飲む skips to the next form
    const known = formStats([...words, mk('住む', 'すむ', 'to live')], [att('読む', '読みます', true, 1), att('住む', '住みます', true, 2)]);
    expect(nextForm(nomu.id, x, known)).toBe('masen');
  });
  it('a round mixes patterns and starts with the ones missed', () => {
    const mus = ['飲む', '読む', '住む', '休む', '頼む'].map((t, i) => mk(t, ['のむ', 'よむ', 'すむ', 'やすむ', 'たのむ'][i]!, 'to x'));
    const words = [...mus, taberu, takai, shizuka];
    const round = drillWords(words, formStats(words, [att('高い', '高くないです', false, 1)]), 6);
    expect(round[0]!.text).toBe('高い');
    expect(round.filter((w) => w.text.endsWith('む'))).toHaveLength(3);
  });
});

describe('the place of the drill in the reviews', () => {
  it('opens after the word was typed right once, only for words that change', () => {
    const states = new Map<Skill, SkillState>([['recognition', st('x', 'recognition', 2)], ['recall', st('x', 'recall', 1)], ['reading', st('x', 'reading', 1)], ['spelling', st('x', 'spelling', 1)]]);
    expect(unlockedSkills(nomu, states)).toContain('forms'); expect(nextSkill(nomu, states)).toBe('forms');
    expect(unlockedSkills(mk('猫', 'ねこ', 'cat', 'noun'), states)).not.toContain('forms');
    expect(skillsOf(nomu)).toContain('forms'); expect(skillsOf(mk('猫', 'ねこ', 'cat', 'noun'))).not.toContain('forms');
  });
  it('a miss brings the word back tomorrow but does not halve its step, and extra practice changes nothing', () => {
    const base = [0, 1, 3, 7].map((d) => att('飲む', '', true, d, 'recall')), state = [st('飲む', 'recognition', 2)];
    const before = wordSchedules(state, base).get('飲む')!;
    const extra = wordSchedules(state, [...base, att('飲む', '飲みます', false, 9)]).get('飲む')!;
    expect(extra).toEqual(before);
    const dueDay = 7 + 8, due = wordSchedules(state, [...base, att('飲む', '飲みます', false, dueDay)]).get('飲む')!;
    expect(due.step).toBe(before.step); expect(due.missed).toBe('forms');
    expect(Math.round((due.dueDay - before.dueDay) / DAY)).toBe(1);
    const again = wordSchedules(state, [...base, att('飲む', '飲みます', false, dueDay), att('飲む', '飲みます', true, dueDay + 1)]).get('飲む')!;
    expect(again.step).toBe(before.step + 1);
  });
  it('never changes the level or the colour of a word', () => {
    const right = [0, 1, 3].map((d) => att('飲む', '', true, d, 'recall')), missed = [...right, att('飲む', '飲みます', false, 4), att('飲む', '飲みます', false, 5), att('飲む', '飲みます', false, 6)];
    const s = [st('飲む', 'recognition', 2)];
    expect(wordSummary([nomu], s, missed).levels.get('飲む')).toBe(wordSummary([nomu], s, right).levels.get('飲む'));
    expect(wordForms([nomu], missed).get('飲む')!.tone).toBe(wordForms([nomu], right).get('飲む')!.tone);
    expect(planMistakes(missed, 0).map((m) => m.skill)).toEqual(['forms']);
  });
});
