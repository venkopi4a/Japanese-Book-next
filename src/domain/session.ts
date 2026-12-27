import { sentencesFor } from './sentences';
import { canInflect } from './formDrill';
import { canAskKanji } from './kanjiLook';
import { hasKanji } from './kana';
import { isKanaId } from './kanaCourse';
import { mulberry32, shuffle } from './distractors';
import { startOfDay } from './scheduler';
import { isAudioSkill, isOwn, isTypedSkill, SKILLS, type Attempt, type ExerciseType, type Skill, type SkillState, type Word } from './types';
import { isWordDue, wordOverdueDays, type WordDue } from './wordSchedule';

export interface PlanItem { wordId: string; skill: Skill; kind: 'new' | 'review'; reason: string }
/** audio: false when this device cannot play sound, so no word waits for a question that cannot be asked. */
export interface PlanOptions { now: number; newLimit?: number; introducedToday?: number; romaji?: boolean; audio?: boolean }
export interface Plan { reviews: PlanItem[]; news: PlanItem[]; overdue: number }

export const DEFAULT_NEW_LIMIT = 10;
/** Reviews come in rounds: short enough to finish, and stopping after one is fine. A handful left over joins the round. */
export const ROUND = 20;
export const roundOf = <T>(items: T[]): [T[], T[]] => (items.length <= ROUND + 5 ? [items, []] : [items.slice(0, ROUND), items.slice(ROUND)]);
/**
 * Typed questions go last inside a round. On an iPhone the keyboard only opens from a tap on the field, so scattered between
 * tapped questions each one costs an extra tap; in a row it opens once and stays. Which words are in the round, and the
 * order within both halves, do not change.
 */
export const typedLast = <T extends { skill: Skill }>(items: T[], readingTyped = false): T[] => {
  const typed = (i: T) => isTypedSkill(i.skill) || (readingTyped && i.skill === 'reading');
  return [...items.filter((i) => !typed(i)), ...items.filter(typed)];
};
/** With more reviews waiting than this, Today says to do them before new words. */
export const BUSY = 40;

export const EXERCISE_FOR: Record<Skill, ExerciseType> = {
  recognition: 'meaning-mc', recall: 'recall-mc', reading: 'reading-mc', listening: 'listening-mc', sound: 'sound-mc', gap: 'gap-mc', spelling: 'spelling-type', dictation: 'dictation-type', forms: 'form-type', kanji: 'kanji-mc',
};

/** A fair guess of the time a set of questions takes: about 8 seconds to tap, 20 to type. */
export const minutesFor = (items: { skill: Skill }[]) => Math.max(1, Math.round(items.reduce((s, i) => s + (isTypedSkill(i.skill) ? 20 : 8), 0) / 60));

const key = (wordId: string, skill: Skill) => `${wordId}|${skill}`;

/**
 * Skills a word offers once its earlier skills are in place. A word is asked once per visit and visits are days apart, so
 * one right answer opens the next rung (recognition needs two: the check right after the card proves little).
 */
export function unlockedSkills(word: Word, states: Map<Skill, SkillState>, romaji = false): Skill[] {
  const out: Skill[] = ['recognition'];
  const box = (s: Skill) => states.get(s)?.box ?? 0;
  if (box('recognition') < 2) return out;
  out.push('recall', 'listening');
  if (hasKanji(word.text) || romaji) out.push('reading'); // kana-only words only get a reading skill in beginner romaji mode
  // Two ladders from here. Writing: recognition > recall > spelling. Hearing: recognition > listening > sound > dictation.
  if (box('listening') >= 1) out.push('sound');
  if (box('recall') >= 1) {
    if (sentencesFor(word).length > 0) out.push('gap'); // in a sentence: needs a sentence to put it in
    out.push('spelling');
  }
  if (box('sound') >= 1) out.push('dictation');
  if (box('spelling') >= 1 && canInflect(word)) out.push('forms'); // verbs and adjectives: 飲む → 飲みません
  if (box('reading') >= 1 && box('recall') >= 1 && canAskKanji(word)) out.push('kanji'); // 待つ among 持つ and 特つ
  return out;
}
/** The skills a word can ever have: no reading for a kana word, no forms for a noun. */
export const skillsOf = (word: Word): Skill[] =>
  SKILLS.filter((s) => (s === 'reading' ? hasKanji(word.text) : s === 'gap' ? sentencesFor(word).length > 0 : s === 'forms' ? canInflect(word) : s === 'kanji' ? canAskKanji(word) : true));

/** The order in which a word meets its skills. Kanji words learn their reading before they are typed. */
const ORDER: Skill[] = ['recognition', 'recall', 'reading', 'spelling', 'forms', 'listening', 'gap', 'kanji', 'sound', 'dictation'];
const KANA_ORDER: Skill[] = ['recognition', 'recall', 'listening', 'spelling', 'forms', 'gap', 'sound', 'dictation'];
/** Getting the harder one right shows the easier ones are still there, so they need no question of their own. */
const COVERS: Partial<Record<Skill, Skill[]>> = {
  recall: ['recognition'], sound: ['listening', 'recognition'], spelling: ['recall', 'recognition'], dictation: ['sound', 'listening', 'recognition'],
};

/**
 * The one question a due word gets: what was missed last time; else a skill it has never tried, in learning order;
 * else its weakest skill (ties: the one not asked for longest). Skills proven by a harder one are skipped.
 */
export function nextSkill(word: Word, states: Map<Skill, SkillState>, missed: Skill | null = null, romaji = false, audio = true): Skill {
  const open = unlockedSkills(word, states, romaji).filter((s) => audio || !isAudioSkill(s));
  if (missed && open.includes(missed)) return missed;
  const covered = new Set(open.filter((s) => (states.get(s)?.box ?? 0) >= 1).flatMap((s) => COVERS[s] ?? []));
  const order = open.includes('reading') ? ORDER : KANA_ORDER;
  const list = open.filter((s) => !covered.has(s) || states.get(s)?.box === 0).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const fresh = list.find((s) => !states.has(s));
  if (fresh) return fresh;
  // one word has up to ten forms, so this skill comes round about twice as often as the others
  const strength = (s: Skill) => (s === 'forms' ? Math.floor(states.get(s)!.box / 2) : states.get(s)!.box);
  return [...list].sort((a, b) => strength(a) - strength(b) || (states.get(a)!.lastAt ?? 0) - (states.get(b)!.lastAt ?? 0))[0] ?? 'recognition';
}

const FIRST: Partial<Record<Skill, string>> = {
  recall: 'New step: from the meaning', reading: 'New step: its reading', listening: 'New step: by ear', spelling: 'New step: type it',
  gap: 'New step: in a sentence', sound: 'New step: hear it, find it', dictation: 'New step: hear it, type it',
  forms: 'New step: change its ending', kanji: 'New step: look-alike kanji',
};

function indexStates(states: SkillState[]) {
  const byWord = new Map<string, Map<Skill, SkillState>>();
  for (const s of states) {
    if (!byWord.has(s.wordId)) byWord.set(s.wordId, new Map());
    byWord.get(s.wordId)!.set(s.skill, s);
  }
  return byWord;
}

/** Words whose first skill started today (kana excluded), for the daily new-word limit. */
export const wordsIntroducedToday = (states: SkillState[], dayStart: number) =>
  states.filter((s) => s.skill === 'recognition' && !isKanaId(s.wordId) && s.introducedAt >= dayStart).length;

/**
 * Today's plan. Reviews: every word that is due, one question each. The longest overdue and the shakiest words come
 * first; inside each round they are mixed, so the order gives nothing away (the same order all day). New words: the
 * learner's own before the starter library.
 */
export function planToday(words: Word[], states: SkillState[], schedule: Map<string, WordDue>, opts: PlanOptions): Plan {
  const { now } = opts;
  const byWord = indexStates(states);
  const due: { item: PlanItem; late: number; step: number }[] = [];
  const newWords: Word[] = [];
  for (const w of words) {
    if (w.deletedAt) continue;
    const plan = schedule.get(w.id);
    if (!plan) { newWords.push(w); continue; }
    if (!isWordDue(plan, now)) continue;
    const ws = byWord.get(w.id)!, late = wordOverdueDays(plan, now);
    const skill = nextSkill(w, ws, plan.missed, opts.romaji, opts.audio);
    const reason = plan.missed ? 'You missed it last time' : late > 0 ? `Overdue by ${late} ${late === 1 ? 'day' : 'days'}` : (!ws.has(skill) && FIRST[skill]) || 'Due today';
    due.push({ item: { wordId: w.id, skill, kind: 'review', reason }, late, step: plan.step });
  }
  due.sort((a, b) => b.late - a.late || a.step - b.step);
  const rng = mulberry32(startOfDay(now) / 60000);
  const reviews: PlanItem[] = [];
  for (let i = 0; i < due.length; i += ROUND) reviews.push(...shuffle(due.slice(i, i + ROUND).map((d) => d.item), rng));
  const room = Math.max(0, (opts.newLimit ?? DEFAULT_NEW_LIMIT) - (opts.introducedToday ?? 0));
  newWords.sort((a, b) => Number(isOwn(b)) - Number(isOwn(a)) || a.createdAt - b.createdAt);
  return {
    reviews, overdue: due.filter((d) => d.late > 0).length,
    news: newWords.slice(0, room).map((w) => ({ wordId: w.id, skill: 'recognition' as Skill, kind: 'new' as const, reason: 'New word' })),
  };
}

/** Mistakes since a time: skills whose latest attempt in that window was not a clean first-try answer. */
export function planMistakes(attempts: Attempt[], since: number): PlanItem[] {
  const latest = new Map<string, Attempt>();
  for (const a of attempts.filter((x) => x.ts >= since && !isKanaId(x.wordId)).sort((x, y) => x.ts - y.ts)) latest.set(key(a.wordId, a.skill), a);
  return [...latest.values()].filter((a) => !(a.correct && a.firstTry))
    .map((a) => ({ wordId: a.wordId, skill: a.skill, kind: 'review' as const, reason: 'You missed it in an earlier session' }));
}
