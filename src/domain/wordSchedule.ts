import { isKanaId } from './kanaCourse';
import { DAY, INTERVAL_DAYS, startOfDay } from './scheduler';
import { isPatternSkill, type Attempt, type Skill, type SkillState } from './types';

/**
 * One review schedule per WORD (since v0.28). Before, each of a word's eight skills had its own dates: about 34 questions
 * per word, a pile nobody can keep up with, and the hard skills (typing) starved behind the easy ones.
 *
 * The schedule is worked out from the saved answers every time, so nothing new is stored, old backups work, and merging
 * two phones merges the schedule too. The rules, going through a word's first-try answers in order:
 * - right on a day it was due: one step up, due again after that step's gap (1, 2, 4, 8, 16, 32 days);
 *   if it was remembered after a longer break than planned, the gap is never shorter than that break;
 * - right on a day it was not due (extra practice): nothing changes;
 * - wrong, whenever it happens: back tomorrow, at about half the strength.
 * - wrong about a pattern (how 飲む changes) rather than the word: back tomorrow with its strength kept, and only on a day it was due.
 * A second try in the same session never counts.
 */
export interface WordDue {
  /** 0 to 6: how long a gap the word has survived. */
  step: number;
  /** Start of the day it is due. */
  dueDay: number;
  /** The skill that was wrong the last time the word was asked, if it was. */
  missed: Skill | null;
}

const TOP = INTERVAL_DAYS.length - 1;
/** Whole days later, also across a clock change. */
const addDays = (day: number, n: number) => startOfDay(day + n * DAY + DAY / 2);
const daysBetween = (from: number, to: number) => Math.round((to - from) / DAY);

/** Every word that has been taught, by id. Kana have their own course and are left out. */
export function wordSchedules(states: SkillState[], attempts: Attempt[]): Map<string, WordDue> {
  const answers = new Map<string, Attempt[]>();
  for (const a of attempts) if (a.firstTry && !isKanaId(a.wordId)) (answers.get(a.wordId) ?? answers.set(a.wordId, []).get(a.wordId)!).push(a);
  const out = new Map<string, WordDue>();
  for (const s of states) {
    if (s.skill !== 'recognition' || isKanaId(s.wordId)) continue;
    const list = (answers.get(s.wordId) ?? []).sort((x, y) => x.ts - y.ts);
    const taught = startOfDay(list.length ? Math.min(s.introducedAt, list[0]!.ts) : s.introducedAt);
    let step = 0, due = taught, last = taught, missed: Skill | null = null;
    for (const a of list) {
      const day = startOfDay(a.ts);
      if (!a.correct && isPatternSkill(a.skill)) {
        if (day >= due) { due = addDays(day, 1); missed = a.skill; }
      } else if (!a.correct) {
        if (!(missed && last === day)) step = Math.floor(step / 2); // several misses on one day count once
        due = addDays(day, 1); missed = a.skill;
      } else if (day >= due) {
        const gap = daysBetween(last, day);
        let survived = 0; while (survived < TOP && INTERVAL_DAYS[survived + 1]! <= gap) survived++;
        step = Math.min(TOP, Math.max(step + 1, survived));
        due = addDays(day, INTERVAL_DAYS[step]!); missed = null;
      }
      last = day;
    }
    out.set(s.wordId, { step, dueDay: list.length ? due : addDays(taught, 1), missed });
  }
  return out;
}

export const isWordDue = (w: WordDue | undefined, now: number): boolean => !!w && w.dueDay <= startOfDay(now);
export const wordOverdueDays = (w: WordDue, now: number): number => Math.max(0, daysBetween(w.dueDay, startOfDay(now)));
