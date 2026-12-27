import { formAnswers, formCue, formExample, formName, formRule, inflect, NO_FORMS, nextForm, patternKnown, type FormStats } from '../domain/formDrill';
import type { Form } from '../domain/conjugate';
import { alsoRight, sameMeaning } from '../domain/fair';
import { gapped, sentencesFor, SLOT_FILLERS, slotOf } from '../domain/sentences';
import { pickDistractors, shuffle, type Rng } from '../domain/distractors';
import { hasKanji, isKatakana } from '../domain/kana';
import { canAskKanji, wrongKanji } from '../domain/kanjiLook';
import { toRomaji } from 'wanakana';
import { isOwn, type ExerciseType, type Skill, type SkillState, type Word } from '../domain/types';
import type { Settings } from './settings';

export interface Exercise {
  type: ExerciseType | 'flashcard';
  skill: Skill;
  word: Word;
  prompt: string;
  promptKind: 'ja' | 'en' | 'audio' | 'sentence';
  hint: string;
  options: string[];
  optionsJa: boolean;
  answer: string;       // the correct option (multiple choice) or the shown correct answer (typed)
  audioText: string;
  typed: null | 'kana' | 'romaji' | 'spelling';
  /** Reading help under the prompt (kana and/or romaji), or '' when the learner does not need it. */
  help: string;
  /** Reading help under each Japanese option. */
  optionHelp: Record<string, string>;
  /** The English shown under a sentence (fill the gap) or a reading (kanji), and the sentence with the answer in it. */
  gloss?: string;
  filled?: string;
  /** Verb and adjective forms: which one is asked, what to say in English, the same change on another word, the rule. */
  form?: { form: Form; name: string; cue: string; example: { from: string; to: string } | null; rule: string; accepts: string[]; say: string };
}

/** What the learner already knows, so questions only use words they have met and help only where it is needed. */
export interface Known {
  /** Words that have been taught (they have a recognition state). */
  met: Set<string>;
  /** Words whose reading was right the last time it was asked (see readingsKnown). */
  readingKnown: Set<string>;
  katakanaDone: boolean;
  /** Words that are taken for each other (see domain/mixups.ts): each is offered as a wrong option for the other. */
  mixed?: Map<string, Set<string>>;
  /** What was asked and answered so far in the verb and adjective drill. */
  forms?: FormStats;
}
/** Kanji words that no longer need their kana shown. A word is asked once per visit, so one right reading is days of evidence. */
export const readingsKnown = (states: SkillState[]) => new Set(states.filter((s) => s.skill === 'reading' && s.box >= 1).map((s) => s.wordId));
export const KNOW_NOTHING: Known = { met: new Set(), readingKnown: new Set(), katakanaDone: false };

/**
 * Romaji as it is said, not letter by letter: the particle は is "wa" and を is "o".
 * は at the end of a phrase is the topic particle (こんにちは konnichiwa, これは kore wa, おなまえは onamae wa);
 * a lone は is "wa" when the word is the particle (pass its meaning), and はは (母, mother) is plain "haha". を is pronounced "o" everywhere.
 */
export function romajiOf(kana: string, meaning = ''): string {
  if (/particle/i.test(meaning) && kana === 'は') return 'wa';
  if (/particle/i.test(meaning) && kana === 'へ') return 'e';
  const r = toRomaji(kana.replace(/を/g, 'お'));
  return kana.length > 1 && kana.endsWith('は') && !kana.endsWith('はは') ? r.replace(/ha$/, 'wa') : r;
}

/**
 * Reading help for a Japanese word: the kana reading under kanji until its reading is known,
 * and romaji under katakana until katakana is learned. Hiragana is learned first, so it needs no help.
 */
export function readingHelp(word: Pick<Word, 'id' | 'text' | 'reading'>, k: Known): string {
  const kat = Array.from(word.reading || word.text).some(isKatakana) && !k.katakanaDone;
  const parts: string[] = [];
  if (hasKanji(word.text) && !k.readingKnown.has(word.id)) parts.push(word.reading);
  if (kat) parts.push(romajiOf(word.reading || word.text));
  return parts.join(' · ');
}

/**
 * Wrong options come from words already taught. Unseen words are only used to fill up when fewer than three
 * taught words are available, so a question never shows Japanese the learner has not met if it can be avoided.
 * A word that would also be a right answer (same meaning, same sound; see fair.ts) is never a wrong option.
 * A word this one was mixed up with before always is one: telling those two apart is what has to be learned.
 */
const uniqueOthers = (words: Word[], word: Word, skill: Skill, pick: (w: Word) => string, avoid: string, met: Set<string>, rng: Rng, mixed?: Set<string>) => {
  const seen = new Set([avoid]);
  const take = (list: Word[]) => shuffle(list, rng).map(pick).filter((s) => s && !seen.has(s) && (seen.add(s), true));
  const live = words.filter((w) => !w.deletedAt && w.id !== word.id && !alsoRight(word, w, skill));
  const first = take(live.filter((w) => mixed?.has(w.id))), known = [...first, ...take(live.filter((w) => met.has(w.id)))];
  return known.length >= 3 ? known : [...known, ...take(live.filter((w) => !met.has(w.id)))];
};

export function buildExercise(word: Word, skill: Skill, words: Word[], settings: Settings, rng: Rng, k: Known = KNOW_NOTHING): Exercise {
  const base = { skill, word, audioText: word.reading || word.text, options: [] as string[], optionsJa: false, typed: null as Exercise['typed'], help: readingHelp(word, k), optionHelp: {} as Record<string, string> };
  // the pool is already shuffled, met words first
  const others = (pick: (w: Word) => string, avoid: string, from = words) => uniqueOthers(from, word, skill, pick, avoid, k.met, rng, k.mixed?.get(word.id));
  const choices = (correct: string, pool: string[]) => shuffle([correct, ...pool.slice(0, 3)], rng);
  switch (skill) {
    case 'recognition': {
      const options = choices(word.meaning, others((w) => w.meaning, word.meaning));
      if (options.length < 2) return { ...base, type: 'flashcard', prompt: word.text, promptKind: 'ja', hint: 'Do you know it?', answer: word.meaning };
      return { ...base, type: 'meaning-mc', prompt: word.text, promptKind: 'ja', hint: 'What does it mean?', options, answer: word.meaning };
    }
    case 'recall': {
      const same = others((w) => w.text, word.text);
      const near = same.filter((t) => Math.abs(Array.from(t).length - Array.from(word.text).length) <= 1);
      const metNear = near.filter((t) => words.some((w) => w.text === t && k.met.has(w.id)));
      const mix = same.filter((t) => words.some((w) => w.text === t && k.mixed?.get(word.id)?.has(w.id)));
      const options = choices(word.text, [...new Set([...mix, ...(metNear.length >= 3 ? metNear : same)])]);
      if (options.length < 2) return { ...base, help: '', type: 'flashcard', prompt: word.meaning, promptKind: 'en', hint: 'Do you remember the Japanese?', answer: word.text };
      const optionHelp: Record<string, string> = {};
      for (const o of options) { const w = o === word.text ? word : words.find((x) => x.text === o && !x.deletedAt); if (w) optionHelp[o] = readingHelp(w, k); }
      return { ...base, help: '', type: 'recall-mc', prompt: word.meaning, promptKind: 'en', hint: 'Choose the Japanese', options, optionsJa: true, answer: word.text, optionHelp };
    }
    case 'reading': {
      base.help = ''; // the reading is the answer here
      if (settings.readingMode === 'kana') return { ...base, type: 'reading-type', prompt: word.text, promptKind: 'ja', hint: 'Type the reading in kana', typed: 'kana', answer: word.reading };
      if (settings.readingMode === 'romaji') return { ...base, type: 'romaji-type', prompt: word.text, promptKind: 'ja', hint: 'Type the reading in romaji (beginner mode)', typed: 'romaji', answer: word.reading };
      const pool = others((w) => w.reading, word.reading);
      const wrong = pickDistractors(word.reading, pool, 3, rng);
      return { ...base, type: 'reading-mc', prompt: word.text, promptKind: 'ja', hint: 'How is it read?', options: shuffle([word.reading, ...wrong], rng), optionsJa: true, answer: word.reading };
    }
    case 'listening': {
      const options = choices(word.meaning, others((w) => w.meaning, word.meaning));
      return { ...base, help: '', type: 'listening-mc', prompt: '', promptKind: 'audio', hint: 'Listen, then choose the meaning', options, answer: word.meaning };
    }
    case 'gap': {
      const list = sentencesFor(word);
      if (list.length === 0) return buildExercise(word, 'recall', words, settings, rng, k);
      const sentence = list[Math.floor(rng() * list.length)]!;
      const { blank, filled } = gapped(sentence, word.text);
      const slot = slotOf(word);
      // wrong options fit the same grammatical slot, so only the meaning decides
      const fits = words.filter((w) => slotOf(w) === slot && (isOwn(w) || sentencesFor(w).length > 0));
      const wrong = others((w) => w.text, word.text, fits).filter((t) => !sentence.ja.includes(t));
      const extra = shuffle(SLOT_FILLERS[slot] ?? [], rng).filter(([t, , meaning]) => t !== word.text && !wrong.includes(t) && !sentence.ja.includes(t) && !sameMeaning(word, { meaning }));
      const options = choices(word.text, [...wrong, ...extra.map(([t]) => t)]);
      const optionHelp: Record<string, string> = {};
      for (const o of options) {
        const w = o === word.text ? word : words.find((x) => x.text === o && !x.deletedAt), filler = extra.find(([t]) => t === o);
        if (w) optionHelp[o] = readingHelp(w, k); else if (filler) optionHelp[o] = readingHelp({ id: '', text: filler[0], reading: filler[1] }, k);
      }
      const shared = { ...base, help: '', prompt: blank, promptKind: 'sentence' as const, gloss: sentence.en, filled };
      if (options.length < 2) return { ...shared, type: 'flashcard', hint: 'Which word fits the gap?', answer: word.text };
      return { ...shared, type: 'gap-mc', hint: 'Which word fits the gap?', options, optionsJa: true, answer: word.text, optionHelp };
    }
    case 'sound': {
      // hear the word, pick how it is written. Wrong options sound alike where possible, so the ear has to do the work.
      const pool = others((w) => w.reading, word.reading);
      const sounds = pickDistractors(word.reading, pool, 3, rng);
      const textFor = (r: string) => words.find((w) => !w.deletedAt && w.id !== word.id && w.reading === r && w.text !== word.text && !alsoRight(word, w, 'sound'))?.text;
      const mix = words.filter((w) => !w.deletedAt && k.mixed?.get(word.id)?.has(w.id) && w.text !== word.text && !alsoRight(word, w, 'sound')).map((w) => w.text);
      const wrong = [...new Set([...mix, ...sounds.map(textFor).filter((t): t is string => !!t)])];
      for (const t of others((w) => w.text, word.text)) if (wrong.length < 3 && !wrong.includes(t)) wrong.push(t);
      const options = shuffle([word.text, ...wrong.slice(0, 3)], rng);
      if (options.length < 2) return { ...base, help: '', type: 'flashcard', prompt: '', promptKind: 'audio', hint: 'Do you know what you hear?', answer: word.meaning };
      return { ...base, help: '', type: 'sound-mc', prompt: '', promptKind: 'audio', hint: 'Listen, then choose the Japanese', options, optionsJa: true, answer: word.text };
    }
    case 'forms': {
      const x = inflect(word);
      if (!x) return buildExercise(word, 'spelling', words, settings, rng, k);
      const stats = k.forms ?? NO_FORMS, form = nextForm(word.id, x, stats), accepts = formAnswers(x, form);
      return {
        ...base, type: 'form-type', prompt: word.text, promptKind: 'ja', hint: 'Type it in Japanese', typed: 'spelling', answer: accepts[0]!,
        form: { form, name: formName(form), cue: formCue(word, x, form), example: patternKnown(x, form, stats) ? null : formExample(word, x, form), rule: formRule(word, x, form), accepts, say: x.forms[form]!.reading },
      };
    }
    case 'kanji': {
      if (!canAskKanji(word)) return buildExercise(word, 'recall', words, settings, rng, k);
      return { ...base, help: '', type: 'kanji-mc', prompt: word.reading, promptKind: 'ja', gloss: word.meaning, hint: 'Which one is written right?', options: shuffle([word.text, ...wrongKanji(word, words, rng)], rng), optionsJa: true, answer: word.text };
    }
    case 'dictation':
      return { ...base, help: '', type: 'dictation-type', prompt: '', promptKind: 'audio', hint: 'Listen, then type it in Japanese', typed: 'spelling', answer: word.text };
    default:
      return { ...base, help: '', type: 'spelling-type', prompt: word.meaning, promptKind: 'en', hint: 'Type it in Japanese', typed: 'spelling', answer: word.text };
  }
}

export const isKanjiWord = (w: Word) => hasKanji(w.text);

const NAMES: Record<string, string> = {
  dakuten: 'Check the dakuten (゛)', handakuten: 'Check the handakuten (゜)', 'small-kana': 'Check the small kana',
  'long-vowel': 'Check the long vowel', script: 'Wrong script', confusable: 'Look-alike characters',
  substitution: 'A different character', missing: 'A character is missing', extra: 'An extra character',
};
/** Plain-language lines for the first mistakes in an answer. */
export function explainMistakes(m: { kind: string; expected: string | null; got: string | null }[]): string[] {
  return m.slice(0, 2).map((x) => `${NAMES[x.kind] ?? 'Mistake'}${x.expected && x.got ? `: ${x.expected} not ${x.got}` : x.expected ? `: ${x.expected}` : ''}`);
}
